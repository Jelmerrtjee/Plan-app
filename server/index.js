import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

import { loadDB, saveDB, getUserData, updateUserData, UPLOADS_DIR } from './db.js';
import { hashPassword, verifyPassword, createToken, authMiddleware } from './auth.js';
import { parseIcsEvents } from './icsParser.js';
import {
  buildSchedule,
  calculateNeededGrade,
  computeAnalytics,
  daysBetween,
  generateEndOfDaySummary,
  generateExamWeekTasks,
  learnFromCompletedSession,
  predictTaskDuration,
  splitTaskIntoSubtasks,
  answerStudyChat,
  todayYMD,
} from './aiEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 10) || '.pdf';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 15 * 1024 * 1024 } });

function enrichExamOrTest(item, userData) {
  const today = todayYMD();
  // Op de dag van de toets zelf kan je NIET meer leren -> leerdagen = dagen tot toetsdatum - 1 (of 0 als toets vandaag/geweest is)
  const rawDays = item.examDate ? daysBetween(today, item.examDate) : 0;
  const studyDaysLeft = Math.max(0, rawDays);
  const neededForPass = calculateNeededGrade(userData, item.subjectId, 5.5, item.weight || 2);
  return {
    ...item,
    studyItems: Array.isArray(item.studyItems) ? item.studyItems : [],
    daysUntilExam: rawDays,
    studyDaysLeft, // bijv. toets over 4 dagen -> 4 dagen incl. vandaag t/m dag ervoor, toets vandaag (0) -> 0 leerdagen!
    neededForPass,
  };
}

function buildFullState(userId, userAccount) {
  const userData = getUserData(userId);
  const schedule = buildSchedule(userData);
  const endOfDay = generateEndOfDaySummary(userData);
  const analytics = computeAnalytics(userData);
  return {
    user: {
      id: userAccount.id,
      email: userAccount.email,
      name: userData.profile?.name || userAccount.name,
      createdAt: userAccount.createdAt || null,
    },
    onboarded: userData.onboarded,
    profile: userData.profile,
    subjects: userData.subjects,
    tasks: userData.tasks.map((t) => {
      const sub = userData.subjects.find((s) => s.id === t.subjectId);
      return {
        ...t,
        subjectName: sub?.name || t.subjectName || 'Algemeen',
        prediction: predictTaskDuration(t, sub, userData.profile),
      };
    }),
    resources: userData.resources,
    calendar: userData.calendar,
    schoolTimetable: userData.schoolTimetable,
    examWeeks: (userData.examWeeks || []).map((w) => ({
      ...w,
      exams: (w.exams || []).map((ex) => enrichExamOrTest(ex, userData)),
    })),
    tests: (userData.tests || []).map((t) => enrichExamOrTest(t, userData)),
    vacations: userData.vacations,
    distractions: userData.distractions,
    distractionLogs: userData.distractionLogs.slice(-60),
    scratchpadNotes: userData.scratchpadNotes.slice(0, 30),
    grades: userData.grades || [],
    lowTimeToday: userData.lowTimeToday || { date: null, active: false, maxMinutes: 45 },
    flashcards: userData.flashcards || [],
    energyToday: userData.energyToday || { date: null, level: 'normal' },
    sessions: userData.sessions.slice(-60),
    aiHistory: userData.aiHistory,
    schedule,
    endOfDay,
    analytics,
  };
}

function getUser(userId) {
  return loadDB().users.find((u) => u.id === userId);
}

// ==================== AUTH ====================

app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  if (!cleanName || !cleanEmail || !password || password.length < 6) {
    return res.status(400).json({ error: 'Vul je naam, geldig e-mailadres en wachtwoord (min. 6 tekens) in.' });
  }
  const db = loadDB();
  if (db.users.some((u) => u.email === cleanEmail)) {
    return res.status(409).json({ error: 'Er bestaat al een account met dit e-mailadres.' });
  }
  const user = {
    id: `usr-${crypto.randomBytes(8).toString('hex')}`,
    name: cleanName,
    email: cleanEmail,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  saveDB(db);
  getUserData(user.id);
  const token = createToken({ userId: user.id, email: user.email });
  res.status(201).json({ token, state: buildFullState(user.id, user) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = loadDB().users.find((u) => u.email === cleanEmail);
  if (!user || !verifyPassword(password || '', user.passwordHash)) {
    return res.status(401).json({ error: 'Onjuist e-mailadres of wachtwoord.' });
  }
  const token = createToken({ userId: user.id, email: user.email });
  res.json({ token, state: buildFullState(user.id, user) });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });
  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt || null,
  });
});

app.put('/api/auth/account', authMiddleware, (req, res) => {
  const { name, email } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Vul een geldige naam en e-mailadres in.' });
  }
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });

  if (cleanEmail !== user.email && db.users.some((u) => u.email === cleanEmail && u.id !== user.id)) {
    return res.status(409).json({ error: 'Dit e-mailadres is al in gebruik.' });
  }

  user.name = cleanName;
  user.email = cleanEmail;
  saveDB(db);
  updateUserData(user.id, (data) => {
    data.profile.name = cleanName;
    return data;
  });

  const token = createToken({ userId: user.id, email: user.email });
  res.json({ token, state: buildFullState(user.id, user) });
});

app.put('/api/auth/password', authMiddleware, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'Nieuw wachtwoord moet minimaal 6 tekens bevatten.' });
  }
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    return res.status(401).json({ error: 'Huidig wachtwoord klopt niet.' });
  }
  user.passwordHash = hashPassword(newPassword);
  saveDB(db);
  res.json({ ok: true });
});

app.delete('/api/auth/account', authMiddleware, (req, res) => {
  const { password } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });
  if (!verifyPassword(password || '', user.passwordHash)) {
    return res.status(401).json({ error: 'Wachtwoord klopt niet. Account niet verwijderd.' });
  }
  db.users = db.users.filter((u) => u.id !== user.id);
  delete db.userData[user.id];
  saveDB(db);
  res.json({ ok: true });
});

// ==================== STATE & PROFILE ====================

app.get('/api/state', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });
  res.json(buildFullState(user.id, user));
});

app.get('/api/export', authMiddleware, (req, res) => {
  const data = getUserData(req.user.userId);
  res.setHeader('Content-Disposition', 'attachment; filename="planwerk-backup.json"');
  res.json(data);
});

app.post('/api/onboarding', authMiddleware, async (req, res) => {
  const { profile, subjects, manualEvents, googleIcsUrl, resources, distractions } = req.body || {};
  const user = getUser(req.user.userId);
  if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });

  let importedEvents = [];
  let syncedAt = null;
  if (googleIcsUrl && googleIcsUrl.trim()) {
    try {
      const resp = await fetch(googleIcsUrl.trim());
      if (resp.ok) {
        importedEvents = parseIcsEvents(await resp.text());
        syncedAt = new Date().toISOString();
      }
    } catch {
      // Negeer netwerkfout tijdens onboarding
    }
  }

  updateUserData(user.id, (data) => {
    data.onboarded = true;
    if (profile) {
      data.profile = {
        ...data.profile,
        ...profile,
        baseConcentrationMinutes: Number(profile.concentrationMinutes || data.profile.concentrationMinutes || 30),
        concentrationMinutes: Number(profile.concentrationMinutes || data.profile.concentrationMinutes || 30),
      };
    }
    if (Array.isArray(subjects) && subjects.length > 0) {
      data.subjects = subjects.map((s) => ({
        id: s.id || `sub-${crypto.randomBytes(4).toString('hex')}`,
        name: String(s.name || 'Vak').trim(),
        defaultDifficulty: Math.max(1, Math.min(5, Number(s.defaultDifficulty || 3))),
        defaultSize: ['small', 'medium', 'large'].includes(s.defaultSize) ? s.defaultSize : 'medium',
        speedMultiplier: Number(s.speedMultiplier || 1.0),
        completedCount: Number(s.completedCount || 0),
        totalActualMinutes: Number(s.totalActualMinutes || 0),
        totalEstimatedMinutes: Number(s.totalEstimatedMinutes || 0),
      }));
    }
    if (Array.isArray(manualEvents)) {
      data.calendar.manualEvents = manualEvents.map((ev) => ({
        id: ev.id || `ev-${crypto.randomBytes(4).toString('hex')}`,
        title: String(ev.title || 'Sport').trim(),
        daysOfWeek: Array.isArray(ev.daysOfWeek) ? ev.daysOfWeek.map(Number) : [],
        startTime: ev.startTime || '18:30',
        endTime: ev.endTime || '20:00',
        isSport: ev.isSport !== false,
      }));
    }
    if (googleIcsUrl !== undefined) {
      data.calendar.googleIcsUrl = String(googleIcsUrl || '').trim();
      if (importedEvents.length > 0) {
        data.calendar.importedEvents = importedEvents;
        data.calendar.lastSyncedAt = syncedAt;
      }
    }
    if (Array.isArray(resources)) {
      const map = new Map(data.resources.map((r) => [r.id, r]));
      for (const r of resources) {
        const id = r.id || `res-${crypto.randomBytes(4).toString('hex')}`;
        map.set(id, {
          id,
          subjectId: r.subjectId || data.subjects[0]?.id || '',
          title: String(r.title || 'Hulpmiddel').trim(),
          type: r.type || 'website',
          url: r.url || '',
          fileName: r.fileName || '',
          tags: r.tags || '',
          description: r.description || '',
          createdAt: r.createdAt || new Date().toISOString(),
        });
      }
      data.resources = Array.from(map.values());
    }
    if (Array.isArray(distractions) && distractions.length > 0) {
      data.distractions = distractions.map((d) => ({
        id: d.id || `dis-${crypto.randomBytes(4).toString('hex')}`,
        name: String(d.name || 'Afleiding').trim(),
        fix: String(d.fix || '').trim(),
        hits: Number(d.hits || 0),
      }));
    }
    return data;
  });

  res.json(buildFullState(user.id, user));
});

app.put('/api/profile', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.profile = { ...data.profile, ...(req.body || {}) };
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== SUBJECTS ====================

app.post('/api/subjects', authMiddleware, (req, res) => {
  const { name, defaultDifficulty, defaultSize } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Geef een vaknaam op.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.subjects.push({
      id: `sub-${crypto.randomBytes(4).toString('hex')}`,
      name: String(name).trim(),
      defaultDifficulty: Math.max(1, Math.min(5, Number(defaultDifficulty || 3))),
      defaultSize: ['small', 'medium', 'large'].includes(defaultSize) ? defaultSize : 'medium',
      speedMultiplier: 1.0,
      completedCount: 0,
      totalActualMinutes: 0,
      totalEstimatedMinutes: 0,
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.put('/api/subjects/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const sub = data.subjects.find((s) => s.id === req.params.id);
    if (sub) {
      if (req.body.name !== undefined) sub.name = String(req.body.name).trim() || sub.name;
      if (req.body.defaultDifficulty !== undefined)
        sub.defaultDifficulty = Math.max(1, Math.min(5, Number(req.body.defaultDifficulty)));
      if (req.body.defaultSize !== undefined && ['small', 'medium', 'large'].includes(req.body.defaultSize))
        sub.defaultSize = req.body.defaultSize;
      if (req.body.resetLearning) {
        sub.speedMultiplier = 1.0;
        sub.completedCount = 0;
        sub.totalActualMinutes = 0;
        sub.totalEstimatedMinutes = 0;
      }
    }
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.delete('/api/subjects/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.subjects = data.subjects.filter((s) => s.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== TASKS ====================

function createTaskObject(input, subjects) {
  const subject = subjects.find((s) => s.id === input.subjectId) || subjects[0];
  const validCategories = ['maakwerk', 'leerwerk', 'presentatie', 'verslag', 'project'];
  const category = validCategories.includes(input.category) ? input.category : 'maakwerk';
  return {
    id: `tsk-${crypto.randomBytes(5).toString('hex')}`,
    category,
    subjectId: subject?.id || input.subjectId || '',
    subjectName: subject?.name || input.subjectName || 'Algemeen',
    title: String(input.title || 'Huiswerk').trim(),
    priority: ['high', 'medium', 'low'].includes(input.priority) ? input.priority : 'medium',
    size: ['small', 'medium', 'large'].includes(input.size) ? input.size : subject?.defaultSize || 'medium',
    difficulty: Math.max(1, Math.min(5, Number(input.difficulty || subject?.defaultDifficulty || 3))),
    manualMinutes: input.manualMinutes ? Number(input.manualMinutes) : null,
    preferredStartTime: input.preferredStartTime || null,
    scheduledDate: input.scheduledDate || null,
    examWeekId: input.examWeekId || null,
    examId: input.examId || null,
    deadline: input.deadline || todayYMD(),
    notes: String(input.notes || '').trim(),
    checklist: Array.isArray(input.checklist) ? input.checklist : [],
    targetWords: input.targetWords ? Number(input.targetWords) : null,
    currentWords: input.currentWords ? Number(input.currentWords) : 0,
    speechMinutes: input.speechMinutes ? Number(input.speechMinutes) : null,
    teammates: String(input.teammates || '').trim(),
    status: 'todo',
    skipReason: null,
    actualMinutes: 0,
    estimatedMinutes: 0,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };
}

app.post('/api/tasks', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.tasks.unshift(createTaskObject(req.body || {}, data.subjects));
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.post('/api/tasks/bulk', authMiddleware, (req, res) => {
  const { items, markAfterSchoolDone } = req.body || {};
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    if (Array.isArray(items)) {
      for (const item of items) {
        if (!item.title || !String(item.title).trim()) continue;
        data.tasks.unshift(createTaskObject(item, data.subjects));
      }
    }
    if (markAfterSchoolDone) data.profile.lastAfterSchoolCheckDate = todayYMD();
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.put('/api/tasks/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const task = data.tasks.find((t) => t.id === req.params.id);
    if (task) {
      const allowed = [
        'category', 'subjectId', 'title', 'priority', 'size', 'difficulty', 'manualMinutes',
        'preferredStartTime', 'scheduledDate', 'deadline', 'notes', 'status', 'skipReason',
        'checklist', 'targetWords', 'currentWords', 'speechMinutes', 'teammates',
      ];
      for (const k of allowed) if (req.body[k] !== undefined) task[k] = req.body[k];
      const sub = data.subjects.find((s) => s.id === task.subjectId);
      if (sub) task.subjectName = sub.name;
      if (task.status === 'completed' && !task.completedAt) task.completedAt = new Date().toISOString();
      else if (task.status !== 'completed') task.completedAt = null;
    }
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.delete('/api/tasks/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.tasks = data.tasks.filter((t) => t.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/tasks/:id/complete-session', authMiddleware, (req, res) => {
  const { actualMinutes, focusSegmentsMinutes, markCompleted = true, breaksTaken = 0 } = req.body || {};
  const user = getUser(req.user.userId);
  let learningLogs = [];

  updateUserData(user.id, (data) => {
    const task = data.tasks.find((t) => t.id === req.params.id);
    if (!task) return data;
    const subject = data.subjects.find((s) => s.id === task.subjectId);
    const pred = predictTaskDuration(task, subject, data.profile);
    const actual = Math.max(1, Math.round(Number(actualMinutes || 1)));

    const session = {
      id: `ses-${crypto.randomBytes(5).toString('hex')}`,
      taskId: task.id,
      subjectId: task.subjectId,
      subjectName: subject?.name || task.subjectName || 'Algemeen',
      date: todayYMD(),
      estimatedMinutes: pred.studyMinutes,
      actualMinutes: actual,
      breaksTaken: Number(breaksTaken || 0),
      focusSegmentsMinutes: Array.isArray(focusSegmentsMinutes) ? focusSegmentsMinutes : [actual],
      completedAt: new Date().toISOString(),
    };
    data.sessions.push(session);
    task.actualMinutes = (task.actualMinutes || 0) + actual;
    task.estimatedMinutes = pred.studyMinutes;
    if (markCompleted) {
      task.status = 'completed';
      task.completedAt = new Date().toISOString();
    }
    learningLogs = learnFromCompletedSession(data, session);
    return data;
  });

  res.json({ learningLogs, state: buildFullState(user.id, user) });
});

// ==================== V2: SCHOOLROOSTER ====================

app.post('/api/timetable', authMiddleware, (req, res) => {
  const { dayOfWeek, startTime, endTime, subjectId, subjectName, room, teacher } = req.body || {};
  if (!startTime || !endTime) return res.status(400).json({ error: 'Vul start- en eindtijd in.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const sub = data.subjects.find((s) => s.id === subjectId);
    data.schoolTimetable.push({
      id: `cls-${crypto.randomBytes(4).toString('hex')}`,
      dayOfWeek: Number(dayOfWeek || 1),
      startTime,
      endTime,
      subjectId: sub?.id || subjectId || '',
      subjectName: sub?.name || String(subjectName || 'Les').trim(),
      room: String(room || '').trim(),
      teacher: String(teacher || '').trim(),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.post('/api/timetable/preset', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const subs = data.subjects;
    const pick = (idx) => subs[idx % Math.max(1, subs.length)] || { id: '', name: 'Les' };
    const sample = [
      { dayOfWeek: 1, startTime: '08:30', endTime: '09:20', idx: 0, room: 'B204' },
      { dayOfWeek: 1, startTime: '09:20', endTime: '10:10', idx: 1, room: 'N102' },
      { dayOfWeek: 1, startTime: '10:30', endTime: '11:20', idx: 2, room: 'A110' },
      { dayOfWeek: 1, startTime: '13:30', endTime: '15:10', idx: 3, room: 'C008' },
      { dayOfWeek: 2, startTime: '08:30', endTime: '10:10', idx: 1, room: 'N102' },
      { dayOfWeek: 2, startTime: '11:20', endTime: '12:10', idx: 4, room: 'A201' },
      { dayOfWeek: 2, startTime: '13:30', endTime: '15:10', idx: 0, room: 'B204' },
      { dayOfWeek: 3, startTime: '09:20', endTime: '11:00', idx: 5, room: 'Lab 2' },
      { dayOfWeek: 3, startTime: '11:20', endTime: '13:00', idx: 2, room: 'A110' },
      { dayOfWeek: 4, startTime: '08:30', endTime: '10:10', idx: 0, room: 'B204' },
      { dayOfWeek: 4, startTime: '13:30', endTime: '15:30', idx: 1, room: 'N102' },
      { dayOfWeek: 5, startTime: '08:30', endTime: '10:10', idx: 3, room: 'C008' },
      { dayOfWeek: 5, startTime: '11:20', endTime: '14:20', idx: 4, room: 'A201' },
    ];
    data.schoolTimetable = sample.map((s) => {
      const sub = pick(s.idx);
      return {
        id: `cls-${crypto.randomBytes(4).toString('hex')}`,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        subjectId: sub.id,
        subjectName: sub.name,
        room: s.room,
        teacher: '',
      };
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/timetable/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.schoolTimetable = data.schoolTimetable.filter((c) => c.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== V2: TOETSWEEK PLANNERS ====================

app.post('/api/exam-weeks', authMiddleware, (req, res) => {
  const { name, startDate, endDate } = req.body || {};
  if (!name || !startDate) return res.status(400).json({ error: 'Geef een naam en startdatum voor de toetsweek op.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.examWeeks.unshift({
      id: `ew-${crypto.randomBytes(4).toString('hex')}`,
      name: String(name).trim(),
      startDate,
      endDate: endDate || startDate,
      exams: [],
      generatedAt: null,
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/exam-weeks/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.examWeeks = data.examWeeks.filter((w) => w.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/exam-weeks/:id/exams', authMiddleware, (req, res) => {
  const { subjectId, topic, examDate, weight, difficulty, targetStudyMinutes } = req.body || {};
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const ew = data.examWeeks.find((w) => w.id === req.params.id);
    if (!ew) return data;
    const sub = data.subjects.find((s) => s.id === subjectId) || data.subjects[0];
    ew.exams.push({
      id: `ex-${crypto.randomBytes(4).toString('hex')}`,
      subjectId: sub?.id || '',
      subjectName: sub?.name || 'Vak',
      topic: String(topic || 'Toetsstof').trim(),
      examDate: examDate || ew.startDate,
      weight: Number(weight || 2),
      difficulty: Math.max(1, Math.min(5, Number(difficulty || sub?.defaultDifficulty || 4))),
      targetStudyMinutes: Math.max(45, Number(targetStudyMinutes || 120)),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/exam-weeks/:id/exams/:examId', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const ew = data.examWeeks.find((w) => w.id === req.params.id);
    if (ew) ew.exams = ew.exams.filter((e) => e.id !== req.params.examId);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/exam-weeks/:id/generate', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  let generatedCount = 0;
  updateUserData(user.id, (data) => {
    const ew = data.examWeeks.find((w) => w.id === req.params.id);
    if (!ew) return data;
    // Verwijder eerdere openstaande gegenereerde taken van deze toetsweek zodat er geen dubbele ontstaan
    data.tasks = data.tasks.filter((t) => !(t.examWeekId === ew.id && t.status !== 'completed'));
    const generated = generateExamWeekTasks(ew, data.subjects);
    for (const item of generated) {
      data.tasks.unshift(createTaskObject(item, data.subjects));
    }
    generatedCount = generated.length;
    ew.generatedAt = new Date().toISOString();
    return data;
  });
  res.json({ generatedCount, state: buildFullState(user.id, user) });
});

// ==================== V2: VAKANTIES ====================

app.post('/api/vacations', authMiddleware, (req, res) => {
  const { name, startDate, endDate, mode = 'full_rest', maxMinutesPerDay = 45 } = req.body || {};
  if (!name || !startDate || !endDate) return res.status(400).json({ error: 'Vul naam, startdatum en einddatum in.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.vacations.unshift({
      id: `vac-${crypto.randomBytes(4).toString('hex')}`,
      name: String(name).trim(),
      startDate,
      endDate,
      mode: mode === 'light_study' ? 'light_study' : 'full_rest',
      maxMinutesPerDay: Number(maxMinutesPerDay || 45),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/vacations/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.vacations = data.vacations.filter((v) => v.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== V2: AFLEIDINGEN & BRAIN DUMP ====================

app.post('/api/distractions', authMiddleware, (req, res) => {
  const { name, fix } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Geef een afleiding op.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.distractions.unshift({
      id: `dis-${crypto.randomBytes(4).toString('hex')}`,
      name: String(name).trim(),
      fix: String(fix || 'Zet meldingen uit en ga direct terug naar je taak').trim(),
      hits: 0,
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/distractions/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.distractions = data.distractions.filter((d) => d.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/distractions/:id/log', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const dis = data.distractions.find((d) => d.id === req.params.id);
    if (dis) {
      dis.hits = (dis.hits || 0) + 1;
      data.distractionLogs.push({
        id: `dlog-${crypto.randomBytes(4).toString('hex')}`,
        distractionId: dis.id,
        name: dis.name,
        date: todayYMD(),
        timestamp: new Date().toISOString(),
        taskId: req.body?.taskId || null,
      });
    }
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/scratchpad', authMiddleware, (req, res) => {
  const { text } = req.body || {};
  if (!text || !String(text).trim()) return res.status(400).json({ error: 'Lege notitie.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.scratchpadNotes.unshift({
      id: `note-${crypto.randomBytes(4).toString('hex')}`,
      text: String(text).trim(),
      createdAt: new Date().toISOString(),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/scratchpad/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.scratchpadNotes = data.scratchpadNotes.filter((n) => n.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== V3: CIJFERS & WEINIG-TIJD MODUS ====================

app.post('/api/grades', authMiddleware, (req, res) => {
  const { subjectId, title, grade, weight, date, whatWentWrong, whatWentWell, whatCanBeBetter } = req.body || {};
  const numGrade = Number(grade);
  if (!Number.isFinite(numGrade) || numGrade < 1 || numGrade > 10) {
    return res.status(400).json({ error: 'Vul een geldig cijfer in tussen 1,0 en 10,0.' });
  }
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const sub = data.subjects.find((s) => s.id === subjectId) || data.subjects[0];
    data.grades.unshift({
      id: `grd-${crypto.randomBytes(4).toString('hex')}`,
      subjectId: sub?.id || subjectId || '',
      subjectName: sub?.name || 'Vak',
      title: String(title || 'Toets').trim(),
      grade: Number(numGrade.toFixed(1)),
      weight: Math.max(0.5, Number(weight || 1)),
      date: date || todayYMD(),
      whatWentWrong: numGrade < 5.5 ? String(whatWentWrong || '').trim() : '',
      whatWentWell: numGrade >= 5.5 ? String(whatWentWell || '').trim() : '',
      whatCanBeBetter: numGrade >= 5.5 ? String(whatCanBeBetter || '').trim() : '',
      createdAt: new Date().toISOString(),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/grades/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.grades = data.grades.filter((g) => g.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/low-time', authMiddleware, (req, res) => {
  const { active, maxMinutes = 45 } = req.body || {};
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.lowTimeToday = {
      date: todayYMD(),
      active: Boolean(active),
      maxMinutes: Math.max(15, Math.min(240, Number(maxMinutes || 45))),
    };
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== V4: AI OPSPLITSEN, ENERGIE & OVERHOOR-COACH ====================

app.post('/api/tasks/:id/split', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const idx = data.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) return data;
    const task = data.tasks[idx];
    const sub = data.subjects.find((s) => s.id === task.subjectId);
    const subtasks = splitTaskIntoSubtasks(task, sub, data.profile).map((st) => createTaskObject(st, data.subjects));
    data.tasks.splice(idx, 1, ...subtasks);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/energy', authMiddleware, (req, res) => {
  const level = ['low', 'normal', 'high'].includes(req.body?.level) ? req.body.level : 'normal';
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.energyToday = { date: todayYMD(), level };
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/flashcards', authMiddleware, (req, res) => {
  const { subjectId, question, answer } = req.body || {};
  if (!question || !answer) return res.status(400).json({ error: 'Vul een vraag en antwoord in.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const sub = data.subjects.find((s) => s.id === subjectId) || data.subjects[0];
    data.flashcards.unshift({
      id: `fc-${crypto.randomBytes(4).toString('hex')}`,
      subjectId: sub?.id || '',
      subjectName: sub?.name || 'Algemeen',
      question: String(question).trim(),
      answer: String(answer).trim(),
      box: 1, // Leitner box 1..5
      reviews: 0,
      lastReviewed: null,
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.post('/api/flashcards/:id/review', authMiddleware, (req, res) => {
  const { rating } = req.body || {}; // 'again' | 'hard' | 'easy'
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const fc = data.flashcards.find((c) => c.id === req.params.id);
    if (fc) {
      fc.reviews = (fc.reviews || 0) + 1;
      fc.lastReviewed = new Date().toISOString();
      if (rating === 'again') fc.box = 1;
      else if (rating === 'hard') fc.box = Math.max(1, fc.box);
      else fc.box = Math.min(5, (fc.box || 1) + 1);
    }
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.delete('/api/flashcards/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.flashcards = data.flashcards.filter((c) => c.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== V5: LOSSE TOETSEN & LEERMIDDELEN MET HERHALINGEN ====================

app.post('/api/tests', authMiddleware, (req, res) => {
  const { subjectId, title, examDate, weight = 2, difficulty = 4 } = req.body || {};
  if (!title || !examDate) return res.status(400).json({ error: 'Vul een toetsnaam en datum in.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const sub = data.subjects.find((s) => s.id === subjectId) || data.subjects[0];
    data.tests.unshift({
      id: `tst-${crypto.randomBytes(4).toString('hex')}`,
      subjectId: sub?.id || '',
      subjectName: sub?.name || 'Vak',
      title: String(title).trim(),
      examDate,
      weight: Number(weight || 2),
      difficulty: Math.max(1, Math.min(5, Number(difficulty || sub?.defaultDifficulty || 4))),
      studyItems: [],
      createdAt: new Date().toISOString(),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/tests/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.tests = data.tests.filter((t) => t.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/tests/:id/items', authMiddleware, (req, res) => {
  const { title, minutes = 15, repetitions = 2 } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Vul een naam in (bijv. Woordenlijst 1).' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const t = data.tests.find((x) => x.id === req.params.id);
    if (t) {
      if (!Array.isArray(t.studyItems)) t.studyItems = [];
      t.studyItems.push({
        id: `si-${crypto.randomBytes(4).toString('hex')}`,
        title: String(title).trim(),
        minutes: Math.max(5, Number(minutes || 15)),
        repetitions: Math.max(1, Number(repetitions || 1)),
        completedReps: 0,
      });
    }
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.post('/api/tests/:id/items/:itemId/toggle', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const t = data.tests.find((x) => x.id === req.params.id);
    const it = t?.studyItems?.find((i) => i.id === req.params.itemId);
    if (it) {
      it.completedReps = it.completedReps >= it.repetitions ? 0 : it.completedReps + 1;
    }
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.delete('/api/tests/:id/items/:itemId', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const t = data.tests.find((x) => x.id === req.params.id);
    if (t && Array.isArray(t.studyItems)) {
      t.studyItems = t.studyItems.filter((i) => i.id !== req.params.itemId);
    }
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/exam-weeks/:weekId/exams/:examId/items', authMiddleware, (req, res) => {
  const { title, minutes = 15, repetitions = 2 } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Vul een naam in (bijv. Woordenlijst 1).' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const ew = data.examWeeks.find((w) => w.id === req.params.weekId);
    const ex = ew?.exams?.find((e) => e.id === req.params.examId);
    if (ex) {
      if (!Array.isArray(ex.studyItems)) ex.studyItems = [];
      ex.studyItems.push({
        id: `si-${crypto.randomBytes(4).toString('hex')}`,
        title: String(title).trim(),
        minutes: Math.max(5, Number(minutes || 15)),
        repetitions: Math.max(1, Number(repetitions || 1)),
        completedReps: 0,
      });
    }
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.post('/api/exam-weeks/:weekId/exams/:examId/items/:itemId/toggle', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    const ew = data.examWeeks.find((w) => w.id === req.params.weekId);
    const ex = ew?.exams?.find((e) => e.id === req.params.examId);
    const it = ex?.studyItems?.find((i) => i.id === req.params.itemId);
    if (it) {
      it.completedReps = it.completedReps >= it.repetitions ? 0 : it.completedReps + 1;
    }
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== RESOURCES & CALENDAR & CHAT ====================

app.post('/api/resources', authMiddleware, (req, res) => {
  const { subjectId, title, type, url, tags, description } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'Geef een titel op.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.resources.unshift({
      id: `res-${crypto.randomBytes(5).toString('hex')}`,
      subjectId: subjectId || data.subjects[0]?.id || '',
      title: String(title).trim(),
      type: type || 'website',
      url: String(url || '').trim(),
      fileName: '',
      tags: String(tags || '').trim(),
      description: String(description || '').trim(),
      createdAt: new Date().toISOString(),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.post('/api/resources/upload', authMiddleware, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Geen bestand geüpload.' });
  const { subjectId, title, tags, description } = req.body || {};
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.resources.unshift({
      id: `res-${crypto.randomBytes(5).toString('hex')}`,
      subjectId: subjectId || data.subjects[0]?.id || '',
      title: String(title || req.file.originalname || 'PDF Document').trim(),
      type: 'pdf',
      url: `/uploads/${req.file.filename}`,
      fileName: req.file.originalname,
      tags: String(tags || '').trim(),
      description: String(description || '').trim(),
      createdAt: new Date().toISOString(),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/resources/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.resources = data.resources.filter((r) => r.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/calendar/sync-ics', authMiddleware, async (req, res) => {
  const { googleIcsUrl, icsContent } = req.body || {};
  const user = getUser(req.user.userId);
  let rawIcs = icsContent || '';
  if (!rawIcs && googleIcsUrl) {
    try {
      const resp = await fetch(googleIcsUrl.trim());
      if (!resp.ok) return res.status(400).json({ error: 'Kon de Google Agenda iCal-link niet ophalen.' });
      rawIcs = await resp.text();
    } catch {
      return res.status(400).json({ error: 'Netwerkfout bij ophalen Google Agenda-link. Upload eventueel een .ics bestand.' });
    }
  }
  if (!rawIcs || !rawIcs.includes('BEGIN:VCALENDAR')) return res.status(400).json({ error: 'Ongeldig .ics formaat.' });

  const events = parseIcsEvents(rawIcs, 21);
  updateUserData(user.id, (data) => {
    if (googleIcsUrl !== undefined) data.calendar.googleIcsUrl = String(googleIcsUrl || '').trim();
    data.calendar.importedEvents = events;
    data.calendar.lastSyncedAt = new Date().toISOString();
    return data;
  });
  res.json({ importedCount: events.length, state: buildFullState(user.id, user) });
});

app.post('/api/calendar/events', authMiddleware, (req, res) => {
  const { title, daysOfWeek, date, startTime, endTime, isSport = true } = req.body || {};
  if (!title || !startTime || !endTime) return res.status(400).json({ error: 'Vul naam, start- en eindtijd in.' });
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.calendar.manualEvents.push({
      id: `ev-${crypto.randomBytes(5).toString('hex')}`,
      title: String(title).trim(),
      daysOfWeek: Array.isArray(daysOfWeek) ? daysOfWeek.map(Number) : [],
      date: date || null,
      startTime,
      endTime,
      isSport: Boolean(isSport),
    });
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.delete('/api/calendar/events/:id', authMiddleware, (req, res) => {
  const user = getUser(req.user.userId);
  updateUserData(user.id, (data) => {
    data.calendar.manualEvents = data.calendar.manualEvents.filter((e) => e.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.post('/api/chat', authMiddleware, (req, res) => {
  const userData = getUserData(req.user.userId);
  res.json(answerStudyChat(userData, req.body?.message));
});

// ==================== STATIC PRODUCTION FRONTEND ====================

const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`PlanWerk V2 API server draait op http://localhost:${PORT}`);
});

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
  generateEndOfDaySummary,
  learnFromCompletedSession,
  predictTaskDuration,
  answerStudyChat,
  todayYMD,
} from './aiEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Zorg dat uploads dir bestaat en veilig geserveerd wordt
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 10) || '.pdf';
    const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB max
});

function buildFullState(userId, userAccount) {
  const userData = getUserData(userId);
  const schedule = buildSchedule(userData);
  const endOfDay = generateEndOfDaySummary(userData);
  return {
    user: {
      id: userAccount.id,
      email: userAccount.email,
      name: userData.profile?.name || userAccount.name,
    },
    onboarded: userData.onboarded,
    profile: userData.profile,
    subjects: userData.subjects,
    tasks: userData.tasks.map((t) => {
      const sub = userData.subjects.find((s) => s.id === t.subjectId);
      const prediction = predictTaskDuration(t, sub, userData.profile);
      return {
        ...t,
        subjectName: sub?.name || t.subjectName || 'Algemeen',
        prediction,
      };
    }),
    resources: userData.resources,
    calendar: userData.calendar,
    sessions: userData.sessions.slice(-50),
    aiHistory: userData.aiHistory,
    schedule,
    endOfDay,
  };
}

// ==================== AUTH ====================

app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  if (!cleanName || !cleanEmail || !password || password.length < 6) {
    return res.status(400).json({
      error: 'Vul je naam, een geldig e-mailadres en een wachtwoord van minimaal 6 tekens in.',
    });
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
  getUserData(user.id); // initialiseer standaarddata

  const token = createToken({ userId: user.id, email: user.email });
  res.status(201).json({
    token,
    state: buildFullState(user.id, user),
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const db = loadDB();
  const user = db.users.find((u) => u.email === cleanEmail);

  if (!user || !verifyPassword(password || '', user.passwordHash)) {
    return res.status(401).json({ error: 'Onjuist e-mailadres of wachtwoord.' });
  }

  const token = createToken({ userId: user.id, email: user.email });
  res.json({
    token,
    state: buildFullState(user.id, user),
  });
});

// ==================== PROTECTED STATE ====================

app.get('/api/state', authMiddleware, (req, res) => {
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });
  res.json(buildFullState(user.id, user));
});

app.post('/api/onboarding', authMiddleware, async (req, res) => {
  const { profile, subjects, manualEvents, googleIcsUrl, resources } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  if (!user) return res.status(404).json({ error: 'Account niet gevonden.' });

  let importedEvents = [];
  let syncedAt = null;
  if (googleIcsUrl && googleIcsUrl.trim()) {
    try {
      const resp = await fetch(googleIcsUrl.trim());
      if (resp.ok) {
        const icsText = await resp.text();
        importedEvents = parseIcsEvents(icsText);
        syncedAt = new Date().toISOString();
      }
    } catch {
      // Negeer netwerkfout tijdens onboarding; gebruiker kan later opnieuw synchroniseren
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
      const existingById = new Map(data.resources.map((r) => [r.id, r]));
      for (const r of resources) {
        const id = r.id || `res-${crypto.randomBytes(4).toString('hex')}`;
        existingById.set(id, {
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
      data.resources = Array.from(existingById.values());
    }
    return data;
  });

  res.json(buildFullState(user.id, user));
});

app.put('/api/profile', authMiddleware, (req, res) => {
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  updateUserData(user.id, (data) => {
    data.profile = { ...data.profile, ...(req.body || {}) };
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== SUBJECTS (VAKKEN) ====================

app.post('/api/subjects', authMiddleware, (req, res) => {
  const { name, defaultDifficulty, defaultSize } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Geef een vaknaam op.' });
  }
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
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
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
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
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  updateUserData(user.id, (data) => {
    data.subjects = data.subjects.filter((s) => s.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== TASKS (SCHOOLWERK) ====================

function createTaskObject(input, subjects) {
  const subject = subjects.find((s) => s.id === input.subjectId) || subjects[0];
  return {
    id: `tsk-${crypto.randomBytes(5).toString('hex')}`,
    subjectId: subject?.id || input.subjectId || '',
    subjectName: subject?.name || input.subjectName || 'Algemeen',
    title: String(input.title || 'Huiswerk').trim(),
    priority: ['high', 'medium', 'low'].includes(input.priority) ? input.priority : 'medium',
    size: ['small', 'medium', 'large'].includes(input.size) ? input.size : subject?.defaultSize || 'medium',
    difficulty: Math.max(1, Math.min(5, Number(input.difficulty || subject?.defaultDifficulty || 3))),
    manualMinutes: input.manualMinutes ? Number(input.manualMinutes) : null,
    deadline: input.deadline || todayYMD(),
    notes: String(input.notes || '').trim(),
    status: 'todo',
    actualMinutes: 0,
    estimatedMinutes: 0,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };
}

app.post('/api/tasks', authMiddleware, (req, res) => {
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  updateUserData(user.id, (data) => {
    const task = createTaskObject(req.body || {}, data.subjects);
    data.tasks.unshift(task);
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.post('/api/tasks/bulk', authMiddleware, (req, res) => {
  const { items, markAfterSchoolDone } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  updateUserData(user.id, (data) => {
    if (Array.isArray(items)) {
      for (const item of items) {
        if (!item.title || !String(item.title).trim()) continue;
        data.tasks.unshift(createTaskObject(item, data.subjects));
      }
    }
    if (markAfterSchoolDone) {
      data.profile.lastAfterSchoolCheckDate = todayYMD();
    }
    return data;
  });
  res.status(201).json(buildFullState(user.id, user));
});

app.put('/api/tasks/:id', authMiddleware, (req, res) => {
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  updateUserData(user.id, (data) => {
    const task = data.tasks.find((t) => t.id === req.params.id);
    if (task) {
      const allowed = ['subjectId', 'title', 'priority', 'size', 'difficulty', 'manualMinutes', 'deadline', 'notes', 'status'];
      for (const k of allowed) {
        if (req.body[k] !== undefined) task[k] = req.body[k];
      }
      const sub = data.subjects.find((s) => s.id === task.subjectId);
      if (sub) task.subjectName = sub.name;
      if (task.status === 'completed' && !task.completedAt) {
        task.completedAt = new Date().toISOString();
      } else if (task.status !== 'completed') {
        task.completedAt = null;
      }
    }
    return data;
  });
  res.json(buildFullState(user.id, user));
});

app.delete('/api/tasks/:id', authMiddleware, (req, res) => {
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  updateUserData(user.id, (data) => {
    data.tasks = data.tasks.filter((t) => t.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== FOCUS SESSION & AI LEARNING ====================

app.post('/api/tasks/:id/complete-session', authMiddleware, (req, res) => {
  const { actualMinutes, focusSegmentsMinutes, markCompleted = true, breaksTaken = 0 } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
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

  res.json({
    learningLogs,
    state: buildFullState(user.id, user),
  });
});

// ==================== RESOURCES (HULPMIDDELEN & PDF UPLOAD) ====================

app.post('/api/resources', authMiddleware, (req, res) => {
  const { subjectId, title, type, url, tags, description } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Geef een titel op voor je hulpmiddel.' });
  }
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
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
  if (!req.file) {
    return res.status(400).json({ error: 'Geen bestand geüpload.' });
  }
  const { subjectId, title, tags, description } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  const fileUrl = `/uploads/${req.file.filename}`;

  updateUserData(user.id, (data) => {
    data.resources.unshift({
      id: `res-${crypto.randomBytes(5).toString('hex')}`,
      subjectId: subjectId || data.subjects[0]?.id || '',
      title: String(title || req.file.originalname || 'PDF Document').trim(),
      type: 'pdf',
      url: fileUrl,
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
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  updateUserData(user.id, (data) => {
    data.resources = data.resources.filter((r) => r.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== GOOGLE CALENDAR & SPORT ====================

app.post('/api/calendar/sync-ics', authMiddleware, async (req, res) => {
  const { googleIcsUrl, icsContent } = req.body || {};
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);

  let rawIcs = icsContent || '';
  if (!rawIcs && googleIcsUrl) {
    try {
      const resp = await fetch(googleIcsUrl.trim());
      if (!resp.ok) {
        return res.status(400).json({
          error: 'Kon de Google Agenda iCal-link niet ophalen. Controleer of je het geheime iCal-adres (.ics) gebruikt.',
        });
      }
      rawIcs = await resp.text();
    } catch {
      return res.status(400).json({
        error: 'Netwerkfout bij het ophalen van de Google Agenda-link. Je kunt ook een .ics bestand uploaden.',
      });
    }
  }

  if (!rawIcs || !rawIcs.includes('BEGIN:VCALENDAR')) {
    return res.status(400).json({ error: 'Ongeldig iCalendar (.ics) formaat.' });
  }

  const events = parseIcsEvents(rawIcs, 14);
  updateUserData(user.id, (data) => {
    if (googleIcsUrl !== undefined) data.calendar.googleIcsUrl = String(googleIcsUrl || '').trim();
    data.calendar.importedEvents = events;
    data.calendar.lastSyncedAt = new Date().toISOString();
    return data;
  });

  res.json({
    importedCount: events.length,
    state: buildFullState(user.id, user),
  });
});

app.post('/api/calendar/events', authMiddleware, (req, res) => {
  const { title, daysOfWeek, date, startTime, endTime, isSport = true } = req.body || {};
  if (!title || !startTime || !endTime) {
    return res.status(400).json({ error: 'Vul een naam, starttijd en eindtijd in.' });
  }
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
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
  const db = loadDB();
  const user = db.users.find((u) => u.id === req.user.userId);
  updateUserData(user.id, (data) => {
    data.calendar.manualEvents = data.calendar.manualEvents.filter((e) => e.id !== req.params.id);
    return data;
  });
  res.json(buildFullState(user.id, user));
});

// ==================== STUDIEHULP CHAT ====================

app.post('/api/chat', authMiddleware, (req, res) => {
  const { message } = req.body || {};
  const userData = getUserData(req.user.userId);
  const response = answerStudyChat(userData, message);
  res.json(response);
});

// ==================== SERVE FRONTEND IN PRODUCTION ====================

const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`PlanWerk API server draait op http://localhost:${PORT}`);
});

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DEFAULT_DB = {
  users: [],
  userData: {},
};

let cache = null;

export function loadDB() {
  ensureDirs();
  if (cache) return cache;
  if (!fs.existsSync(DB_FILE)) {
    cache = structuredClone(DEFAULT_DB);
    saveDB(cache);
    return cache;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    cache = JSON.parse(raw);
    if (!cache.users) cache.users = [];
    if (!cache.userData) cache.userData = {};
  } catch {
    cache = structuredClone(DEFAULT_DB);
  }
  return cache;
}

export function saveDB(data = cache) {
  ensureDirs();
  cache = data;
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export const DEFAULT_STUDY_WINDOWS = {
  1: { enabled: true, start: '15:45', end: '21:30' }, // Ma
  2: { enabled: true, start: '15:45', end: '21:30' }, // Di
  3: { enabled: true, start: '14:30', end: '21:30' }, // Wo
  4: { enabled: true, start: '15:45', end: '21:30' }, // Do
  5: { enabled: true, start: '15:30', end: '20:30' }, // Vr
  6: { enabled: true, start: '10:30', end: '17:00' }, // Za
  0: { enabled: true, start: '11:00', end: '18:00' }, // Zo
};

export const DEFAULT_DISTRACTIONS = [
  { id: 'dis-phone', name: 'Telefoon / Meldingen', fix: 'Leg telefoon in een andere kamer of op Niet Storen', hits: 0 },
  { id: 'dis-social', name: 'TikTok / Instagram / YouTube', fix: 'Sluit alle tabbladen en zet app-limiet aan', hits: 0 },
  { id: 'dis-chat', name: 'WhatsApp / Discord', fix: 'Zet meldingen uit tijdens een focusblok', hits: 0 },
  { id: 'dis-noise', name: 'Omgevingsgeluid / Praten', fix: 'Zet Focus-geluid (bruine ruis) aan met koptelefoon', hits: 0 },
  { id: 'dis-tired', name: 'Vermoeidheid / Honger', fix: 'Pak eerst water en een korte pauze', hits: 0 },
];

export function createDefaultUserData(name) {
  return {
    onboarded: false,
    profile: {
      name: name || 'Leerling',
      theme: 'light',
      schoolEndTime: '15:30',
      studyEndTime: '21:30',
      eveningReviewTime: '20:00',
      dinnerEnabled: true,
      dinnerStart: '18:00',
      dinnerEnd: '18:45',
      concentrationMinutes: 30,
      baseConcentrationMinutes: 30,
      breakShortMinutes: 5,
      breakLongMinutes: 15,
      sportBufferMinutes: 30,
      studyWindowsByDay: structuredClone(DEFAULT_STUDY_WINDOWS),
      lastAfterSchoolCheckDate: null,
      lastEndOfDayReviewDate: null,
    },
    subjects: [
      { id: 'sub-wis', name: 'Wiskunde', defaultDifficulty: 4, defaultSize: 'medium', speedMultiplier: 1.0, completedCount: 0, totalActualMinutes: 0, totalEstimatedMinutes: 0 },
      { id: 'sub-nat', name: 'Natuurkunde', defaultDifficulty: 4, defaultSize: 'medium', speedMultiplier: 1.0, completedCount: 0, totalActualMinutes: 0, totalEstimatedMinutes: 0 },
      { id: 'sub-ned', name: 'Nederlands', defaultDifficulty: 2, defaultSize: 'medium', speedMultiplier: 1.0, completedCount: 0, totalActualMinutes: 0, totalEstimatedMinutes: 0 },
      { id: 'sub-eng', name: 'Engels', defaultDifficulty: 2, defaultSize: 'small', speedMultiplier: 1.0, completedCount: 0, totalActualMinutes: 0, totalEstimatedMinutes: 0 },
      { id: 'sub-ges', name: 'Geschiedenis', defaultDifficulty: 3, defaultSize: 'medium', speedMultiplier: 1.0, completedCount: 0, totalActualMinutes: 0, totalEstimatedMinutes: 0 },
      { id: 'sub-bio', name: 'Biologie', defaultDifficulty: 3, defaultSize: 'medium', speedMultiplier: 1.0, completedCount: 0, totalActualMinutes: 0, totalEstimatedMinutes: 0 },
    ],
    tasks: [],
    resources: [],
    calendar: {
      googleIcsUrl: '',
      lastSyncedAt: null,
      importedEvents: [],
      manualEvents: [],
    },
    // V2: Schoolrooster (lessen per weekdag 1..5)
    schoolTimetable: [],
    // V2/V5: Toetsweek planners & Losse toetsen (normale week) met leermiddelen/herhalingen
    examWeeks: [],
    tests: [],
    // V2: Vakanties & vrije dagen
    vacations: [],
    // V2: Afleidingspunten & focus-logs
    distractions: structuredClone(DEFAULT_DISTRACTIONS),
    distractionLogs: [],
    // V2: Snelle brain-dump notities tijdens focus
    scratchpadNotes: [],
    // V3: Cijfers met weging & reflecties + Weinig-tijd modus
    grades: [],
    lowTimeToday: { date: null, active: false, maxMinutes: 45 },
    // V4: AI Overhoor-Flashcards (Leitner spaced repetition) & Energieprofiel
    flashcards: [],
    energyToday: { date: null, level: 'normal' }, // 'low' | 'normal' | 'high'
    sessions: [],
    aiHistory: {
      concentrationSamples: [],
      learningLogs: [],
    },
  };
}

function hydrateV2Defaults(data) {
  if (!data.profile.studyWindowsByDay) {
    data.profile.studyWindowsByDay = structuredClone(DEFAULT_STUDY_WINDOWS);
  }
  if (data.profile.dinnerEnabled === undefined) {
    data.profile.dinnerEnabled = true;
    data.profile.dinnerStart = '18:00';
    data.profile.dinnerEnd = '18:45';
  }
  if (!data.profile.theme) data.profile.theme = 'light';
  if (!data.profile.chronotype) data.profile.chronotype = 'afternoon';
  if (!Array.isArray(data.schoolTimetable)) data.schoolTimetable = [];
  if (!Array.isArray(data.examWeeks)) data.examWeeks = [];
  if (!Array.isArray(data.tests)) data.tests = [];
  if (!Array.isArray(data.vacations)) data.vacations = [];
  if (!Array.isArray(data.distractions)) data.distractions = structuredClone(DEFAULT_DISTRACTIONS);
  if (!Array.isArray(data.distractionLogs)) data.distractionLogs = [];
  if (!Array.isArray(data.scratchpadNotes)) data.scratchpadNotes = [];
  if (!Array.isArray(data.grades)) data.grades = [];
  if (!data.lowTimeToday) data.lowTimeToday = { date: null, active: false, maxMinutes: 45 };
  if (!Array.isArray(data.flashcards)) data.flashcards = [];
  if (!data.energyToday) data.energyToday = { date: null, level: 'normal' };
  return data;
}

export function getUserData(userId) {
  const db = loadDB();
  if (!db.userData[userId]) {
    const user = db.users.find((u) => u.id === userId);
    db.userData[userId] = createDefaultUserData(user?.name);
    saveDB(db);
  } else {
    hydrateV2Defaults(db.userData[userId]);
  }
  return db.userData[userId];
}

export function updateUserData(userId, updater) {
  const db = loadDB();
  const current = getUserData(userId);
  const updated = typeof updater === 'function' ? updater(current) : updater;
  db.userData[userId] = hydrateV2Defaults(updated || current);
  saveDB(db);
  return db.userData[userId];
}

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

export function createDefaultUserData(name) {
  return {
    onboarded: false,
    profile: {
      name: name || 'Leerling',
      schoolEndTime: '15:30',
      studyEndTime: '21:30',
      eveningReviewTime: '20:00',
      concentrationMinutes: 30,
      baseConcentrationMinutes: 30,
      breakShortMinutes: 5,
      breakLongMinutes: 15,
      sportBufferMinutes: 30,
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
    sessions: [],
    aiHistory: {
      concentrationSamples: [],
      learningLogs: [],
    },
  };
}

export function getUserData(userId) {
  const db = loadDB();
  if (!db.userData[userId]) {
    const user = db.users.find((u) => u.id === userId);
    db.userData[userId] = createDefaultUserData(user?.name);
    saveDB(db);
  }
  return db.userData[userId];
}

export function updateUserData(userId, updater) {
  const db = loadDB();
  const current = getUserData(userId);
  const updated = typeof updater === 'function' ? updater(current) : updater;
  db.userData[userId] = updated || current;
  saveDB(db);
  return db.userData[userId];
}

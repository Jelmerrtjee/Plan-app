const TOKEN_KEY = 'planwerk_auth_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) setStoredToken(null);
    throw new Error(data.error || 'Er ging iets mis.');
  }
  return data;
}

export const api = {
  register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  updateAccount: (payload) => request('/api/auth/account', { method: 'PUT', body: JSON.stringify(payload) }),
  changePassword: (payload) => request('/api/auth/password', { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAccount: (payload) => request('/api/auth/account', { method: 'DELETE', body: JSON.stringify(payload) }),
  getState: () => request('/api/state'),
  completeOnboarding: (payload) => request('/api/onboarding', { method: 'POST', body: JSON.stringify(payload) }),
  updateProfile: (payload) => request('/api/profile', { method: 'PUT', body: JSON.stringify(payload) }),

  addSubject: (payload) => request('/api/subjects', { method: 'POST', body: JSON.stringify(payload) }),
  updateSubject: (id, payload) => request(`/api/subjects/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSubject: (id) => request(`/api/subjects/${id}`, { method: 'DELETE' }),

  addTask: (payload) => request('/api/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  bulkAddTasks: (payload) => request('/api/tasks/bulk', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, payload) => request(`/api/tasks/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteTask: (id) => request(`/api/tasks/${id}`, { method: 'DELETE' }),
  completeSession: (id, payload) =>
    request(`/api/tasks/${id}/complete-session`, { method: 'POST', body: JSON.stringify(payload) }),

  // V2: Schoolrooster
  addTimetableClass: (payload) => request('/api/timetable', { method: 'POST', body: JSON.stringify(payload) }),
  applyTimetablePreset: () => request('/api/timetable/preset', { method: 'POST' }),
  deleteTimetableClass: (id) => request(`/api/timetable/${id}`, { method: 'DELETE' }),

  // V2: Toetsweek
  addExamWeek: (payload) => request('/api/exam-weeks', { method: 'POST', body: JSON.stringify(payload) }),
  deleteExamWeek: (id) => request(`/api/exam-weeks/${id}`, { method: 'DELETE' }),
  addExamToWeek: (weekId, payload) =>
    request(`/api/exam-weeks/${weekId}/exams`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteExamFromWeek: (weekId, examId) =>
    request(`/api/exam-weeks/${weekId}/exams/${examId}`, { method: 'DELETE' }),
  generateExamWeekSchedule: (weekId) => request(`/api/exam-weeks/${weekId}/generate`, { method: 'POST' }),

  // V2: Vakanties
  addVacation: (payload) => request('/api/vacations', { method: 'POST', body: JSON.stringify(payload) }),
  deleteVacation: (id) => request(`/api/vacations/${id}`, { method: 'DELETE' }),

  // V2: Afleidingen & Brain Dump
  addDistraction: (payload) => request('/api/distractions', { method: 'POST', body: JSON.stringify(payload) }),
  deleteDistraction: (id) => request(`/api/distractions/${id}`, { method: 'DELETE' }),
  logDistraction: (id, taskId = null) =>
    request(`/api/distractions/${id}/log`, { method: 'POST', body: JSON.stringify({ taskId }) }),
  addScratchpadNote: (text) => request('/api/scratchpad', { method: 'POST', body: JSON.stringify({ text }) }),
  deleteScratchpadNote: (id) => request(`/api/scratchpad/${id}`, { method: 'DELETE' }),

  // V3: Cijfers & Weinig-tijd modus
  addGrade: (payload) => request('/api/grades', { method: 'POST', body: JSON.stringify(payload) }),
  deleteGrade: (id) => request(`/api/grades/${id}`, { method: 'DELETE' }),
  setLowTime: (payload) => request('/api/low-time', { method: 'POST', body: JSON.stringify(payload) }),

  // V4: AI Opsplitsen, Energie & Overhoor-Coach
  splitTask: (id) => request(`/api/tasks/${id}/split`, { method: 'POST' }),
  setEnergy: (level) => request('/api/energy', { method: 'POST', body: JSON.stringify({ level }) }),
  addFlashcard: (payload) => request('/api/flashcards', { method: 'POST', body: JSON.stringify(payload) }),
  reviewFlashcard: (id, rating) =>
    request(`/api/flashcards/${id}/review`, { method: 'POST', body: JSON.stringify({ rating }) }),
  deleteFlashcard: (id) => request(`/api/flashcards/${id}`, { method: 'DELETE' }),

  // V5: Losse toetsen & leermiddelen met herhalingen
  addTest: (payload) => request('/api/tests', { method: 'POST', body: JSON.stringify(payload) }),
  deleteTest: (id) => request(`/api/tests/${id}`, { method: 'DELETE' }),
  addTestStudyItem: (testId, payload) =>
    request(`/api/tests/${testId}/items`, { method: 'POST', body: JSON.stringify(payload) }),
  toggleTestStudyItem: (testId, itemId) =>
    request(`/api/tests/${testId}/items/${itemId}/toggle`, { method: 'POST' }),
  deleteTestStudyItem: (testId, itemId) =>
    request(`/api/tests/${testId}/items/${itemId}`, { method: 'DELETE' }),
  addExamStudyItem: (weekId, examId, payload) =>
    request(`/api/exam-weeks/${weekId}/exams/${examId}/items`, { method: 'POST', body: JSON.stringify(payload) }),
  toggleExamStudyItem: (weekId, examId, itemId) =>
    request(`/api/exam-weeks/${weekId}/exams/${examId}/items/${itemId}/toggle`, { method: 'POST' }),

  // Resources & Calendar & Chat
  addResource: (payload) => request('/api/resources', { method: 'POST', body: JSON.stringify(payload) }),
  uploadResourcePdf: (formData) => request('/api/resources/upload', { method: 'POST', body: formData }),
  deleteResource: (id) => request(`/api/resources/${id}`, { method: 'DELETE' }),
  syncGoogleIcs: (payload) => request('/api/calendar/sync-ics', { method: 'POST', body: JSON.stringify(payload) }),
  addCalendarEvent: (payload) => request('/api/calendar/events', { method: 'POST', body: JSON.stringify(payload) }),
  deleteCalendarEvent: (id) => request(`/api/calendar/events/${id}`, { method: 'DELETE' }),
  sendChat: (message) => request('/api/chat', { method: 'POST', body: JSON.stringify({ message }) }),
};

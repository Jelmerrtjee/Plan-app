import { useState } from 'react';
import { Calendar, Dumbbell, Plus, RefreshCw, Save, Trash2, Upload } from 'lucide-react';
import { api } from '../api';

const DAYS = [
  { id: 1, label: 'Ma' },
  { id: 2, label: 'Di' },
  { id: 3, label: 'Wo' },
  { id: 4, label: 'Do' },
  { id: 5, label: 'Vr' },
  { id: 6, label: 'Za' },
  { id: 0, label: 'Zo' },
];

export default function CalendarSports({ state, onStateChange, onToast }) {
  const { calendar, profile } = state;

  const [icsUrl, setIcsUrl] = useState(calendar?.googleIcsUrl || '');
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [daysOfWeek, setDaysOfWeek] = useState([2, 4]);
  const [startTime, setStartTime] = useState('18:30');
  const [endTime, setEndTime] = useState('20:00');

  const [schoolEndTime, setSchoolEndTime] = useState(profile?.schoolEndTime || '15:30');
  const [studyEndTime, setStudyEndTime] = useState(profile?.studyEndTime || '21:30');
  const [sportBufferMinutes, setSportBufferMinutes] = useState(profile?.sportBufferMinutes ?? 30);

  function toggleDay(id) {
    setDaysOfWeek((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  }

  async function syncUrl(e) {
    e.preventDefault();
    if (!icsUrl.trim()) return;
    setSyncing(true);
    setError('');
    try {
      const res = await api.syncGoogleIcs({ googleIcsUrl: icsUrl.trim() });
      onStateChange(res.state);
      onToast(`Google Agenda gesynchroniseerd: ${res.importedCount} afspraken gevonden.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  }

  async function handleIcsFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSyncing(true);
    setError('');
    try {
      const text = await file.text();
      const res = await api.syncGoogleIcs({ icsContent: text });
      onStateChange(res.state);
      onToast(`Agenda-bestand geïmporteerd: ${res.importedCount} afspraken toegevoegd.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
      e.target.value = '';
    }
  }

  async function addManualSport(e) {
    e.preventDefault();
    if (!title.trim() || daysOfWeek.length === 0) return;
    const next = await api.addCalendarEvent({
      title: title.trim(),
      daysOfWeek: [...daysOfWeek].sort(),
      startTime,
      endTime,
      isSport: true,
    });
    onStateChange(next);
    setTitle('');
    onToast('Sportmoment toegevoegd — de AI houdt hier voortaan rekening mee.');
  }

  async function deleteManual(id) {
    const next = await api.deleteCalendarEvent(id);
    onStateChange(next);
  }

  async function saveTimes(e) {
    e.preventDefault();
    const next = await api.updateProfile({
      schoolEndTime,
      studyEndTime,
      sportBufferMinutes: Number(sportBufferMinutes),
    });
    onStateChange(next);
    onToast('Studietijden en sportbuffer opgeslagen.');
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Sport & Google Agenda</h1>
          <p className="page-subtitle">
            Koppel je Google Agenda (100% gratis via iCal) of voeg vaste sportmomenten toe. De AI plant nooit schoolwerk tijdens je sport.
          </p>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      {/* Google Calendar Sync */}
      <form onSubmit={syncUrl} className="card stack-sm">
        <div className="card-header" style={{ marginBottom: 4 }}>
          <h2 className="card-title">
            <Calendar size={16} /> Google Agenda koppelen (.ics)
          </h2>
          {calendar?.lastSyncedAt && (
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Laatst gesynchroniseerd: {new Date(calendar.lastSyncedAt).toLocaleString('nl-NL')}
            </span>
          )}
        </div>
        <p style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
          Open <strong>Google Agenda</strong> op je computer → Instellingen → kies je agenda → <em>Agenda integreren</em> → kopieer <strong>Geheim adres in iCal-indeling</strong>. Of upload een geëxporteerd <code>.ics</code> bestand.
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            id="gcal-ics-input"
            className="input"
            style={{ flex: 1, minWidth: 240 }}
            placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
            value={icsUrl}
            onChange={(e) => setIcsUrl(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={syncing}>
            <RefreshCw size={14} /> {syncing ? 'Synchroniseren...' : 'Synchroniseer'}
          </button>
          <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> .ics bestand
            <input type="file" accept=".ics,text/calendar" hidden onChange={handleIcsFileUpload} />
          </label>
        </div>

        {calendar?.importedEvents?.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)', marginBottom: 6 }}>
              GEÏMPORTEERDE AFSPRAKEN ({calendar.importedEvents.length})
            </div>
            <div className="stack-sm" style={{ maxHeight: 180, overflowY: 'auto' }}>
              {calendar.importedEvents.slice(0, 12).map((ev) => (
                <div key={ev.id} className="task-row" style={{ padding: '8px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {ev.isSport && <Dumbbell size={14} />}
                    <span style={{ fontWeight: 500, fontSize: 13 }}>{ev.title}</span>
                    {ev.isSport && <span className="tag">Sport</span>}
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {ev.date} • {ev.startTime}–{ev.endTime}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Vaste sportmomenten */}
      <form onSubmit={addManualSport} className="card stack-sm">
        <h2 className="card-title">
          <Dumbbell size={16} /> Vaste sportmomenten
        </h2>
        <div className="grid-3">
          <div className="field">
            <label htmlFor="sport-name">Sport / Activiteit</label>
            <input
              id="sport-name"
              className="input"
              placeholder="Bijv. Voetbal, Fitness, Hockey"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="sport-start">Starttijd</label>
            <input
              id="sport-start"
              type="time"
              className="input"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="sport-end">Eindtijd</label>
            <input
              id="sport-end"
              type="time"
              className="input"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="day-pills">
            {DAYS.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`day-pill ${daysOfWeek.includes(d.id) ? 'selected' : ''}`}
                onClick={() => toggleDay(d.id)}
              >
                {d.label}
              </button>
            ))}
          </div>
          <button id="sport-add-btn" type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Toevoegen
          </button>
        </div>

        {calendar?.manualEvents?.length > 0 && (
          <div className="stack-sm" style={{ marginTop: 8 }}>
            {calendar.manualEvents.map((ev) => (
              <div key={ev.id} className="task-row" style={{ padding: '9px 12px' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{ev.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {(ev.daysOfWeek || []).map((d) => DAYS.find((x) => x.id === d)?.label).join(', ')} • {ev.startTime}–{ev.endTime}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => deleteManual(ev.id)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* School- en bufferinstellingen */}
      <form onSubmit={saveTimes} className="card stack-sm">
        <h2 className="card-title">Schooltijden & Sportbuffer</h2>
        <div className="grid-3">
          <div className="field">
            <label htmlFor="set-school-end">Uit school (check-in tijd)</label>
            <input
              id="set-school-end"
              type="time"
              className="input"
              value={schoolEndTime}
              onChange={(e) => setSchoolEndTime(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="set-study-end">Uiterlijk stoppen met leren</label>
            <input
              id="set-study-end"
              type="time"
              className="input"
              value={studyEndTime}
              onChange={(e) => setStudyEndTime(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="set-buffer">Buffer voor/na sport (min)</label>
            <input
              id="set-buffer"
              type="number"
              min={0}
              max={90}
              className="input"
              value={sportBufferMinutes}
              onChange={(e) => setSportBufferMinutes(Number(e.target.value))}
            />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-secondary btn-sm">
            <Save size={14} /> Instellingen opslaan
          </button>
        </div>
      </form>
    </div>
  );
}

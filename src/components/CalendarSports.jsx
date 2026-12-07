import { useState } from 'react';
import { Calendar, Clock, Download, Dumbbell, Palmtree, Plus, RefreshCw, Save, Trash2, Upload } from 'lucide-react';
import { api } from '../api';

const DAYS = [
  { id: 1, label: 'Ma', full: 'Maandag' },
  { id: 2, label: 'Di', full: 'Dinsdag' },
  { id: 3, label: 'Wo', full: 'Woensdag' },
  { id: 4, label: 'Do', full: 'Donderdag' },
  { id: 5, label: 'Vr', full: 'Vrijdag' },
  { id: 6, label: 'Za', full: 'Zaterdag' },
  { id: 0, label: 'Zo', full: 'Zondag' },
];

export default function CalendarSports({ state, onStateChange, onToast }) {
  const { calendar, profile, vacations = [] } = state;

  const [icsUrl, setIcsUrl] = useState(calendar?.googleIcsUrl || '');
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  // Sport
  const [title, setTitle] = useState('');
  const [daysOfWeek, setDaysOfWeek] = useState([2, 4]);
  const [startTime, setStartTime] = useState('18:30');
  const [endTime, setEndTime] = useState('20:00');

  // Vakantie
  const [vacName, setVacName] = useState('');
  const [vacStart, setVacStart] = useState('');
  const [vacEnd, setVacEnd] = useState('');
  const [vacMode, setVacMode] = useState('full_rest');
  const [vacMaxMin, setVacMaxMin] = useState(45);

  // Eigen tijden voor alles
  const [windowsByDay, setWindowsByDay] = useState(profile?.studyWindowsByDay || {});
  const [dinnerEnabled, setDinnerEnabled] = useState(profile?.dinnerEnabled ?? true);
  const [dinnerStart, setDinnerStart] = useState(profile?.dinnerStart || '18:00');
  const [dinnerEnd, setDinnerEnd] = useState(profile?.dinnerEnd || '18:45');
  const [eveningReviewTime, setEveningReviewTime] = useState(profile?.eveningReviewTime || '20:00');
  const [breakShortMinutes, setBreakShortMinutes] = useState(profile?.breakShortMinutes || 5);
  const [breakLongMinutes, setBreakLongMinutes] = useState(profile?.breakLongMinutes || 15);
  const [sportBufferMinutes, setSportBufferMinutes] = useState(profile?.sportBufferMinutes ?? 30);

  function toggleDay(id) {
    setDaysOfWeek((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  }

  function updateDayWindow(dayId, patch) {
    setWindowsByDay((prev) => ({
      ...prev,
      [dayId]: { ...(prev[dayId] || { enabled: true, start: '15:45', end: '21:30' }), ...patch },
    }));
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
      const res = await api.syncGoogleIcs({ icsContent: await file.text() });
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
    onToast('Sportmoment toegevoegd — de AI houdt hier rekening mee.');
  }

  async function deleteManual(id) {
    onStateChange(await api.deleteCalendarEvent(id));
  }

  async function addVacation(e) {
    e.preventDefault();
    if (!vacName.trim() || !vacStart || !vacEnd) return;
    const next = await api.addVacation({
      name: vacName.trim(),
      startDate: vacStart,
      endDate: vacEnd,
      mode: vacMode,
      maxMinutesPerDay: Number(vacMaxMin),
    });
    onStateChange(next);
    setVacName('');
    setVacStart('');
    setVacEnd('');
    onToast('Vakantie opgeslagen! De AI plant automatisch om deze dagen heen.');
  }

  async function removeVacation(id) {
    onStateChange(await api.deleteVacation(id));
  }

  async function saveAllTimes(e) {
    e.preventDefault();
    const next = await api.updateProfile({
      studyWindowsByDay: windowsByDay,
      dinnerEnabled,
      dinnerStart,
      dinnerEnd,
      eveningReviewTime,
      breakShortMinutes: Number(breakShortMinutes),
      breakLongMinutes: Number(breakLongMinutes),
      sportBufferMinutes: Number(sportBufferMinutes),
    });
    onStateChange(next);
    onToast('Alle persoonlijke tijden, pauzes en avondeten opgeslagen!');
  }

  function downloadBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `planwerk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Tijden, Sport, Vakanties & Google Agenda</h1>
          <p className="page-subtitle">
            Volledige controle over al je tijden per dag, vakanties, avondeten, pauzes en Google Agenda sport-synchronisatie.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={downloadBackup}>
          <Download size={14} /> Backup downloaden
        </button>
      </div>

      {error && <div className="error-box">{error}</div>}

      {/* Vakanties & Vrije Dagen */}
      <form onSubmit={addVacation} className="card stack-sm">
        <h2 className="card-title">
          <Palmtree size={16} /> Vakanties & Vrije Dagen
        </h2>
        <p style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
          Geef vakanties op zodat de AI helemaal geen huiswerk inplant (Volledig vrij) of alleen een lichte limiet aanhoudt.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          <div className="field">
            <label>Naam vakantie</label>
            <input
              id="vac-name"
              className="input"
              placeholder="Bijv. Kerstvakantie"
              value={vacName}
              onChange={(e) => setVacName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Startdatum</label>
            <input type="date" className="input" value={vacStart} onChange={(e) => setVacStart(e.target.value)} required />
          </div>
          <div className="field">
            <label>Einddatum</label>
            <input type="date" className="input" value={vacEnd} onChange={(e) => setVacEnd(e.target.value)} required />
          </div>
          <div className="field">
            <label>Modus</label>
            <select className="select" value={vacMode} onChange={(e) => setVacMode(e.target.value)}>
              <option value="full_rest">Volledig vrij (0 min)</option>
              <option value="light_study">Licht leren (max min/dag)</option>
            </select>
          </div>
          {vacMode === 'light_study' && (
            <div className="field">
              <label>Max min/dag</label>
              <input
                type="number"
                min={15}
                max={240}
                className="input"
                value={vacMaxMin}
                onChange={(e) => setVacMaxMin(Number(e.target.value))}
              />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button id="vac-add-btn" type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Vakantie toevoegen
          </button>
        </div>

        {vacations.length > 0 && (
          <div className="stack-sm" style={{ marginTop: 6 }}>
            {vacations.map((v) => (
              <div key={v.id} className="task-row" style={{ padding: '9px 12px' }}>
                <div>
                  <strong style={{ fontSize: 13.5 }}>{v.name}</strong>{' '}
                  <span className="tag">
                    {v.mode === 'full_rest' ? 'Volledig vrij' : `Max ${v.maxMinutesPerDay} min/dag`}
                  </span>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {v.startDate} t/m {v.endDate}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeVacation(v.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Eigen studietijden per dag + avondeten + pauzes */}
      <form onSubmit={saveAllTimes} className="card stack-sm">
        <h2 className="card-title">
          <Clock size={16} /> Zelf studietijden opgeven per dag
        </h2>
        <p style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
          Bepaal per weekdag exact tussen welke tijden de AI mag plannen (of zet een dag helemaal uit).
        </p>

        <div className="stack-sm">
          {DAYS.map((d) => {
            const win = windowsByDay[d.id] || { enabled: true, start: '15:45', end: '21:30' };
            return (
              <div
                key={d.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '120px 1fr 1fr',
                  gap: 10,
                  alignItems: 'center',
                  padding: '8px 12px',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  opacity: win.enabled === false ? 0.5 : 1,
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 500, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={win.enabled !== false}
                    onChange={(e) => updateDayWindow(d.id, { enabled: e.target.checked })}
                  />
                  {d.full}
                </label>
                <input
                  type="time"
                  className="input"
                  value={win.start || '15:45'}
                  disabled={win.enabled === false}
                  onChange={(e) => updateDayWindow(d.id, { start: e.target.value })}
                />
                <input
                  type="time"
                  className="input"
                  value={win.end || '21:30'}
                  disabled={win.enabled === false}
                  onChange={(e) => updateDayWindow(d.id, { end: e.target.value })}
                />
              </div>
            );
          })}
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, marginTop: 6 }} className="grid-3">
          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={dinnerEnabled}
                onChange={(e) => setDinnerEnabled(e.target.checked)}
              />
              Avondeten vrijhouden
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input type="time" className="input" value={dinnerStart} disabled={!dinnerEnabled} onChange={(e) => setDinnerStart(e.target.value)} />
              <input type="time" className="input" value={dinnerEnd} disabled={!dinnerEnabled} onChange={(e) => setDinnerEnd(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Korte / Lange pauze (min)</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input type="number" min={3} max={20} className="input" value={breakShortMinutes} onChange={(e) => setBreakShortMinutes(Number(e.target.value))} />
              <input type="number" min={10} max={45} className="input" value={breakLongMinutes} onChange={(e) => setBreakLongMinutes(Number(e.target.value))} />
            </div>
          </div>
          <div className="field">
            <label>Sportbuffer (min) & Einde-dag tijd</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input type="number" min={0} max={90} className="input" value={sportBufferMinutes} onChange={(e) => setSportBufferMinutes(Number(e.target.value))} />
              <input type="time" className="input" value={eveningReviewTime} onChange={(e) => setEveningReviewTime(e.target.value)} />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary btn-sm">
            <Save size={14} /> Alle tijden opslaan
          </button>
        </div>
      </form>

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
          Google Agenda → Instellingen → Agenda integreren → kopieer <strong>Geheim adres in iCal-indeling</strong>, of upload een <code>.ics</code> bestand.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 240 }}
            placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
            value={icsUrl}
            onChange={(e) => setIcsUrl(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={syncing}>
            <RefreshCw size={14} /> {syncing ? 'Bezig...' : 'Synchroniseer'}
          </button>
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> .ics bestand
            <input type="file" accept=".ics,text/calendar" hidden onChange={handleIcsFileUpload} />
          </label>
        </div>
      </form>

      {/* Vaste sportmomenten */}
      <form onSubmit={addManualSport} className="card stack-sm">
        <h2 className="card-title">
          <Dumbbell size={16} /> Vaste sportmomenten
        </h2>
        <div className="grid-3">
          <input className="input" placeholder="Bijv. Voetbal, Fitness, Hockey" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <input type="time" className="input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <input type="time" className="input" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="day-pills">
            {DAYS.map((d) => (
              <button key={d.id} type="button" className={`day-pill ${daysOfWeek.includes(d.id) ? 'selected' : ''}`} onClick={() => toggleDay(d.id)}>
                {d.label}
              </button>
            ))}
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Sport toevoegen
          </button>
        </div>

        {calendar?.manualEvents?.length > 0 && (
          <div className="stack-sm" style={{ marginTop: 6 }}>
            {calendar.manualEvents.map((ev) => (
              <div key={ev.id} className="task-row" style={{ padding: '9px 12px' }}>
                <div>
                  <strong style={{ fontSize: 13 }}>{ev.title}</strong>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {(ev.daysOfWeek || []).map((d) => DAYS.find((x) => x.id === d)?.label).join(', ')} • {ev.startTime}–{ev.endTime}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => deleteManual(ev.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}

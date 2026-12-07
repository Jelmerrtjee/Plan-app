import { useState } from 'react';
import { Clock, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../api';

const WEEKDAYS = [
  { id: 1, label: 'Maandag' },
  { id: 2, label: 'Dinsdag' },
  { id: 3, label: 'Woensdag' },
  { id: 4, label: 'Donderdag' },
  { id: 5, label: 'Vrijdag' },
];

export default function SchoolSchedule({ state, onStateChange, onToast }) {
  const { schoolTimetable = [], subjects = [] } = state;

  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('09:20');
  const [room, setRoom] = useState('');
  const [teacher, setTeacher] = useState('');

  async function addClass(e) {
    e.preventDefault();
    const next = await api.addTimetableClass({
      dayOfWeek: Number(dayOfWeek),
      subjectId: subjectId || subjects[0]?.id,
      startTime,
      endTime,
      room,
      teacher,
    });
    onStateChange(next);
    setRoom('');
    setTeacher('');
    onToast('Les toegevoegd — de AI stemt je huiswerktijd automatisch af op je laatste lesuur.');
  }

  async function loadPreset() {
    const next = await api.applyTimetablePreset();
    onStateChange(next);
    onToast('Voorbeeld-schoolrooster ingevuld! Pas tijden en lokalen naar wens aan.');
  }

  async function removeClass(id) {
    const next = await api.deleteTimetableClass(id);
    onStateChange(next);
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Schoolrooster</h1>
          <p className="page-subtitle">
            Vul je lesrooster in. De AI ziet per dag exact hoe laat je laatste les eindigt (bijv. woensdag eerder uit) en plant je schoolwerk daarna in.
          </p>
        </div>
        <div className="header-actions">
          <button id="timetable-preset-btn" type="button" className="btn btn-secondary btn-sm" onClick={loadPreset}>
            <Sparkles size={14} /> Voorbeeldrooster invullen
          </button>
        </div>
      </div>

      {/* Les toevoegen */}
      <form onSubmit={addClass} className="card stack-sm">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Lesuur toevoegen</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: 10 }}>
          <div className="field">
            <label>Dag</label>
            <select className="select" value={dayOfWeek} onChange={(e) => setDayOfWeek(Number(e.target.value))}>
              {WEEKDAYS.map((d) => (
                <option key={d.id} value={d.id}>{d.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Vak</label>
            <select className="select" value={subjectId || subjects[0]?.id || ''} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Starttijd</label>
            <input type="time" className="input" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
          </div>
          <div className="field">
            <label>Eindtijd</label>
            <input type="time" className="input" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
          </div>
          <div className="field">
            <label>Lokaal (optioneel)</label>
            <input className="input" placeholder="Bijv. B204" value={room} onChange={(e) => setRoom(e.target.value)} />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button id="timetable-add-btn" type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Les toevoegen
          </button>
        </div>
      </form>

      {/* Weekoverzicht Ma-Vr */}
      <div className="timetable-grid">
        {WEEKDAYS.map((day) => {
          const classes = schoolTimetable
            .filter((c) => Number(c.dayOfWeek) === day.id)
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
          const lastEnd = classes.length > 0 ? classes[classes.length - 1].endTime : null;

          return (
            <div key={day.id} className="timetable-col">
              <div className="timetable-day-head">
                <span>{day.label}</span>
                {lastEnd && (
                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-muted)' }}>
                    <Clock size={10} style={{ verticalAlign: '-1px', marginRight: 2 }} />
                    Uit {lastEnd}
                  </span>
                )}
              </div>

              {classes.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '14px 4px', textAlign: 'center' }}>
                  Geen lessen
                </div>
              ) : (
                classes.map((cls) => (
                  <div key={cls.id} className="class-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 4 }}>
                      <strong style={{ fontSize: 13 }}>{cls.subjectName}</strong>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: 2, height: 'auto' }}
                        onClick={() => removeClass(cls.id)}
                        title="Verwijder les"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                      {cls.startTime}–{cls.endTime} {cls.room ? `• ${cls.room}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

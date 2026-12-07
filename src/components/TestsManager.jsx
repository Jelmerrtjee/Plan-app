import { useState } from 'react';
import { Calendar, Check, FileCheck2, Play, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import PriorityBadge from './PriorityBadge';

function addDays(n) {
  const dt = new Date();
  dt.setDate(dt.getDate() + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatDutchDate(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'short' });
}

export default function TestsManager({ state, onStateChange, onStartSubjectStudy, onToast }) {
  const { subjects = [], tests = [] } = state;

  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState(addDays(4));
  const [weight, setWeight] = useState(2);
  const [difficulty, setDifficulty] = useState(4);

  // Per-toets nieuw leermiddel formulier state
  const [itemForms, setItemForms] = useState({});

  function getForm(testId) {
    return itemForms[testId] || { title: '', minutes: 15, repetitions: 3 };
  }
  function setForm(testId, patch) {
    setItemForms((prev) => ({ ...prev, [testId]: { ...getForm(testId), ...patch } }));
  }

  async function handleAddTest(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const next = await api.addTest({
      subjectId: subjectId || subjects[0]?.id,
      title: title.trim(),
      examDate,
      weight: Number(weight || 2),
      difficulty: Number(difficulty || 4),
    });
    onStateChange(next);
    setTitle('');
    onToast('Toets toegevoegd! Voeg nu je leermiddelen (bijv. Woordenlijst 1) met tijd en herhalingen toe.');
  }

  async function handleAddItem(e, testId) {
    e.preventDefault();
    const f = getForm(testId);
    if (!f.title.trim()) return;
    const next = await api.addTestStudyItem(testId, {
      title: f.title.trim(),
      minutes: Number(f.minutes || 15),
      repetitions: Number(f.repetitions || 2),
    });
    onStateChange(next);
    setForm(testId, { title: '' });
  }

  async function toggleItem(testId, itemId) {
    onStateChange(await api.toggleTestStudyItem(testId, itemId));
  }

  async function removeItem(testId, itemId) {
    onStateChange(await api.deleteTestStudyItem(testId, itemId));
  }

  async function removeTest(id) {
    onStateChange(await api.deleteTest(id));
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Toetsen (Normale week)</h1>
          <p className="page-subtitle">
            Plan losse toetsen, SO&apos;s en repetities. Voeg leermiddelen toe (bijv. Woordenlijst 1 — 15 min — 3×), streep ze af en zie direct wat je moet halen. Op de toetsdag zelf wordt nooit meer geleerd.
          </p>
        </div>
      </div>

      {/* Nieuwe toets toevoegen */}
      <form onSubmit={handleAddTest} className="card stack-sm">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Nieuwe toets toevoegen</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          <div className="field">
            <label>Vak</label>
            <select className="select" value={subjectId || subjects[0]?.id || ''} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Toets / Onderwerp</label>
            <input className="input" placeholder="Bijv. SO Engels Unit 5 of Repetitie H4" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="field">
            <label>Toetsdatum</label>
            <input type="date" className="input" value={examDate} onChange={(e) => setExamDate(e.target.value)} required />
          </div>
          <div className="field">
            <label>Weging (×)</label>
            <input type="number" step="0.5" min="0.5" max="10" className="input" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </div>
          <div className="field">
            <label>Moeilijkheid</label>
            <select className="select" value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}>
              <option value={1}>1/5</option>
              <option value={2}>2/5</option>
              <option value={3}>3/5</option>
              <option value={4}>4/5</option>
              <option value={5}>5/5</option>
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Toets toevoegen
          </button>
        </div>
      </form>

      {/* Lijst van toetsen */}
      {tests.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 34, color: 'var(--ink-muted)' }}>
          <FileCheck2 size={24} style={{ marginBottom: 8 }} />
          <div>Nog geen losse toetsen gepland. Voeg er hierboven eentje toe!</div>
        </div>
      ) : (
        <div className="stack">
          {tests.map((test) => {
            const f = getForm(test.id);
            const items = test.studyItems || [];
            const totalReps = items.reduce((s, i) => s + (i.repetitions || 1), 0);
            const doneReps = items.reduce((s, i) => s + Math.min(i.repetitions || 1, i.completedReps || 0), 0);
            const pct = totalReps > 0 ? Math.round((doneReps / totalReps) * 100) : 0;
            const totalMinLeft = items.reduce(
              (s, i) => s + Math.max(0, (i.repetitions || 1) - (i.completedReps || 0)) * (i.minutes || 15),
              0
            );
            const needed = test.neededForPass?.neededGrade;
            const neededLabel =
              needed === undefined || needed === null
                ? '—'
                : needed <= 1
                ? '1,0 (al veilig)'
                : needed > 10
                ? `${needed.toFixed(1).replace('.', ',')} (extra toets nodig)`
                : needed.toFixed(1).replace('.', ',');

            return (
              <section key={test.id} className="card stack-sm">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16 }}>{test.subjectName} — {test.title}</strong>
                      <PriorityBadge priority={test.studyDaysLeft <= 2 ? 'high' : test.studyDaysLeft <= 4 ? 'medium' : 'low'} />
                      <span className="tag">Weging {test.weight}×</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <span>
                        <Calendar size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                        Toetsdag: <strong>{formatDutchDate(test.examDate)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Nog <strong>{test.studyDaysLeft} {test.studyDaysLeft === 1 ? 'leerdag' : 'leerdagen'}</strong> (excl. toetsdag)
                      </span>
                      <span>•</span>
                      <span>
                        Minimaal halen voor 5,5: <strong>{neededLabel}</strong>
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() =>
                        onStartSubjectStudy({
                          id: test.id,
                          isTestSession: true,
                          subjectId: test.subjectId,
                          subjectName: test.subjectName,
                          title: `${test.title} leren`,
                          priority: test.studyDaysLeft <= 2 ? 'high' : 'medium',
                          prediction: { studyMinutes: Math.max(20, Math.min(60, totalMinLeft || 30)) },
                        })
                      }
                    >
                      <Play size={13} /> Groot Leerscherm
                    </button>
                    <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeTest(test.id)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Voortgang */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="progress-track" style={{ flex: 1 }}>
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                    {doneReps}/{totalReps} herhalingen ({pct}%) • nog {totalMinLeft} min
                  </span>
                </div>

                {/* Leermiddelen / Woordenlijsten lijst */}
                {items.length > 0 && (
                  <div className="stack-sm">
                    {items.map((it) => {
                      const done = (it.completedReps || 0) >= (it.repetitions || 1);
                      return (
                        <div key={it.id} className={`task-row ${done ? 'completed' : ''}`} style={{ padding: '9px 12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <button
                              type="button"
                              className={`task-check ${done ? 'checked' : ''}`}
                              onClick={() => toggleItem(test.id, it.id)}
                              title="Klik om een herhaling af te strepen"
                            >
                              {done && <Check size={12} />}
                            </button>
                            <div>
                              <div className="task-title" style={{ fontSize: 13.5 }}>{it.title}</div>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                {it.minutes} min per keer • {it.completedReps || 0} van {it.repetitions}× gedaan
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggleItem(test.id, it.id)}>
                              {done ? 'Reset' : `+1 Afstrepen (${it.completedReps || 0}/${it.repetitions})`}
                            </button>
                            <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeItem(test.id, it.id)}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Leermiddel toevoegen */}
                <form
                  onSubmit={(e) => handleAddItem(e, test.id)}
                  style={{ display: 'grid', gridTemplateColumns: '1fr 110px 100px auto', gap: 8, paddingTop: 6 }}
                >
                  <input
                    className="input"
                    placeholder="Leermiddel toevoegen (bijv. Woordenlijst 1, Paragraaf 4.2...)"
                    value={f.title}
                    onChange={(e) => setForm(test.id, { title: e.target.value })}
                    required
                  />
                  <input
                    type="number"
                    min={5}
                    max={120}
                    className="input"
                    title="Minuten per keer"
                    value={f.minutes}
                    onChange={(e) => setForm(test.id, { minutes: Number(e.target.value) })}
                  />
                  <input
                    type="number"
                    min={1}
                    max={10}
                    className="input"
                    title="Hoe vaak herhalen"
                    value={f.repetitions}
                    onChange={(e) => setForm(test.id, { repetitions: Number(e.target.value) })}
                  />
                  <button type="submit" className="btn btn-secondary btn-sm">
                    <Plus size={13} /> Toevoegen
                  </button>
                </form>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

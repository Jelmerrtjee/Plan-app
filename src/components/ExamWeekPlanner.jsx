import { useState } from 'react';
import { Calendar, GraduationCap, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../api';

function addDays(n) {
  const dt = new Date();
  dt.setDate(dt.getDate() + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export default function ExamWeekPlanner({ state, onStateChange, onToast }) {
  const { examWeeks = [], subjects = [], tasks = [] } = state;

  const [weekName, setWeekName] = useState('');
  const [startDate, setStartDate] = useState(addDays(7));
  const [endDate, setEndDate] = useState(addDays(11));

  const [activeWeekId, setActiveWeekId] = useState(examWeeks[0]?.id || '');
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [topic, setTopic] = useState('');
  const [examDate, setExamDate] = useState(addDays(7));
  const [weight, setWeight] = useState(3);
  const [difficulty, setDifficulty] = useState(4);
  const [targetStudyMinutes, setTargetStudyMinutes] = useState(150);
  const [generating, setGenerating] = useState(false);

  const selectedWeek = examWeeks.find((w) => w.id === activeWeekId) || examWeeks[0] || null;

  async function createWeek(e) {
    e.preventDefault();
    if (!weekName.trim()) return;
    const next = await api.addExamWeek({ name: weekName.trim(), startDate, endDate });
    onStateChange(next);
    if (next.examWeeks[0]) setActiveWeekId(next.examWeeks[0].id);
    setWeekName('');
    onToast('Toetsweek aangemaakt! Voeg nu je toetsen toe.');
  }

  async function removeWeek(id) {
    const next = await api.deleteExamWeek(id);
    onStateChange(next);
  }

  async function addExam(e) {
    e.preventDefault();
    if (!selectedWeek || !topic.trim()) return;
    const next = await api.addExamToWeek(selectedWeek.id, {
      subjectId: subjectId || subjects[0]?.id,
      topic: topic.trim(),
      examDate,
      weight: Number(weight),
      difficulty: Number(difficulty),
      targetStudyMinutes: Number(targetStudyMinutes),
    });
    onStateChange(next);
    setTopic('');
    onToast('Toets toegevoegd aan de toetsweek.');
  }

  async function removeExam(examId) {
    if (!selectedWeek) return;
    const next = await api.deleteExamFromWeek(selectedWeek.id, examId);
    onStateChange(next);
  }

  async function generatePlan() {
    if (!selectedWeek) return;
    setGenerating(true);
    try {
      const res = await api.generateExamWeekSchedule(selectedWeek.id);
      onStateChange(res.state);
      onToast(
        `AI Toetsweek-Schema klaar: ${res.generatedCount} gespreide leerblokken automatisch ingepland!`
      );
    } finally {
      setGenerating(false);
    }
  }

  function getExamProgress(examId) {
    const examTasks = tasks.filter((t) => t.examId === examId);
    if (examTasks.length === 0) return { pct: 0, done: 0, total: 0 };
    const done = examTasks.filter((t) => t.status === 'completed').length;
    return { pct: Math.round((done / examTasks.length) * 100), done, total: examTasks.length };
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Toetsweek Planner</h1>
          <p className="page-subtitle">
            Plan je hele toetsweek met AI Spaced Repetition: elke toets wordt automatisch opgedeeld in samenvatten, oefenen, zwakke punten en een proeftoets.
          </p>
        </div>
      </div>

      {/* Nieuwe toetsweek aanmaken */}
      <form onSubmit={createWeek} className="card stack-sm">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Nieuwe toetsweek aanmaken</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px 150px auto', gap: 10, alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="ew-name">Naam toetsweek</label>
            <input
              id="ew-name"
              className="input"
              placeholder="Bijv. Toetsweek 2 — December"
              value={weekName}
              onChange={(e) => setWeekName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Startdatum</label>
            <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <div className="field">
            <label>Einddatum</label>
            <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
          </div>
          <button id="ew-create-btn" type="submit" className="btn btn-primary">
            <Plus size={15} /> Aanmaken
          </button>
        </div>
      </form>

      {/* Toetsweek selector */}
      {examWeeks.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {examWeeks.map((w) => (
            <button
              key={w.id}
              type="button"
              className={`btn btn-sm ${selectedWeek?.id === w.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveWeekId(w.id)}
            >
              <GraduationCap size={14} /> {w.name} ({w.exams?.length || 0})
            </button>
          ))}
        </div>
      )}

      {selectedWeek ? (
        <div className="stack">
          <section className="card">
            <div className="card-header">
              <div>
                <h2 style={{ fontSize: 18 }}>{selectedWeek.name}</h2>
                <p style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                  <Calendar size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  {selectedWeek.startDate} t/m {selectedWeek.endDate}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  id="ew-generate-btn"
                  type="button"
                  className="btn btn-primary"
                  disabled={generating || !selectedWeek.exams?.length}
                  onClick={generatePlan}
                >
                  <Sparkles size={15} />
                  {generating ? 'Schema genereren...' : 'Genereer AI Toetsweek-Schema'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => removeWeek(selectedWeek.id)}
                  title="Verwijder toetsweek"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {/* Toets toevoegen */}
            <form
              onSubmit={addExam}
              style={{
                padding: 14,
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                marginBottom: 16,
              }}
              className="stack-sm"
            >
              <div style={{ fontWeight: 600, fontSize: 13 }}>Toets toevoegen aan {selectedWeek.name}</div>
              <div className="grid-2">
                <select
                  className="select"
                  value={subjectId || subjects[0]?.id || ''}
                  onChange={(e) => setSubjectId(e.target.value)}
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <input
                  id="ew-exam-topic"
                  className="input"
                  placeholder="Stof / Hoofdstukken (bijv. H3 & H4 Elektriciteit)"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: 8 }}>
                <div className="field">
                  <label>Toetsdatum</label>
                  <input type="date" className="input" value={examDate} onChange={(e) => setExamDate(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Totale leertijd (min)</label>
                  <input
                    type="number"
                    min={45}
                    max={600}
                    step={15}
                    className="input"
                    value={targetStudyMinutes}
                    onChange={(e) => setTargetStudyMinutes(Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label>Weging (×)</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    className="input"
                    value={weight}
                    onChange={(e) => setWeight(Number(e.target.value))}
                  />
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
                <button id="ew-add-exam-btn" type="submit" className="btn btn-secondary btn-sm">
                  <Plus size={14} /> Toets toevoegen
                </button>
              </div>
            </form>

            {/* Lijst van toetsen met gereedheidsmeter */}
            {selectedWeek.exams?.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 20, fontSize: 13.5 }}>
                Voeg hierboven je toetsen toe en klik daarna op <strong>Genereer AI Toetsweek-Schema</strong>.
              </div>
            ) : (
              <div className="stack-sm">
                {selectedWeek.exams.map((ex) => {
                  const prog = getExamProgress(ex.id);
                  return (
                    <div key={ex.id} className="task-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 14 }}>{ex.subjectName}</strong>
                          <span>— {ex.topic}</span>
                          <span className="tag">Toets op {ex.examDate}</span>
                          <span className="tag">Weging {ex.weight}×</span>
                          <span className="tag">{ex.targetStudyMinutes} min totaal</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          onClick={() => removeExam(ex.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="progress-track" style={{ flex: 1 }}>
                          <div className="progress-fill" style={{ width: `${prog.pct}%` }} />
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                          {prog.total === 0 ? 'Nog niet gegenereerd' : `${prog.done}/${prog.total} leerblokken (${prog.pct}%)`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--ink-muted)' }}>
          Nog geen toetsweek aangemaakt. Maak hierboven je eerste toetsweek aan om de AI Spaced-Repetition planner te gebruiken.
        </div>
      )}
    </div>
  );
}

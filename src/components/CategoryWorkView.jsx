import { useState } from 'react';
import { Check, Play, Plus, Trash2, Users } from 'lucide-react';
import { api } from '../api';
import PriorityBadge from './PriorityBadge';

function addDays(n) {
  const dt = new Date();
  dt.setDate(dt.getDate() + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

const CATEGORY_CONFIG = {
  maakwerk: {
    title: 'Huiswerk — Maakwerk',
    subtitle: 'Sommen, werkbladen en boekopdrachten. De AI plant alles automatisch 1 dag van tevoren af.',
    placeholder: 'Bijv. Wiskunde paragraaf 4.2 sommen 1 t/m 12',
    defaultSize: 'medium',
    defaultChecklist: [],
  },
  leerwerk: {
    title: 'Huiswerk — Leerwerk',
    subtitle: 'Woordjes, begrippen, grammatica en samenvattingen leren met slimme herhaalstappen.',
    placeholder: 'Bijv. Engels woordjes Unit 5 + onregelmatige werkwoorden',
    defaultSize: 'small',
    defaultChecklist: [
      { id: 'l1', label: '1e keer doornemen & markeren', done: false },
      { id: 'l2', label: 'Actief overhoren (zonder spieken)', done: false },
      { id: 'l3', label: 'Laatste snelle check avond ervoor', done: false },
    ],
  },
  presentatie: {
    title: 'Presentaties & Spreekbeurten',
    subtitle: 'Beheer je presentaties met vaste voorbereidingsstappen, spreektijd en oefenchecklist.',
    placeholder: 'Bijv. Presentatie Geschiedenis — Koude Oorlog',
    defaultSize: 'large',
    defaultChecklist: [
      { id: 'p1', label: 'Onderwerp & hoofdvragen uitwerken', done: false },
      { id: 'p2', label: 'Slides / PowerPoint ontwerpen', done: false },
      { id: 'p3', label: 'Spreektekst & steekwoorden maken', done: false },
      { id: 'p4', label: '2× hardop oefenen met timer', done: false },
    ],
  },
  verslag: {
    title: 'Verslagen & PO’s',
    subtitle: 'Houd boekverslagen, werkstukken en praktische opdrachten overzichtelijk met woordendoel en deelstappen.',
    placeholder: 'Bijv. Boekverslag Nederlands of PO Biologie',
    defaultSize: 'large',
    defaultChecklist: [
      { id: 'v1', label: 'Inleiding & onderzoeksvraag schrijven', done: false },
      { id: 'v2', label: 'Kern & uitwerking schrijven', done: false },
      { id: 'v3', label: 'Conclusie & bronnenlijst toevoegen', done: false },
      { id: 'v4', label: 'Spelling & opmaak controleren', done: false },
    ],
  },
  project: {
    title: 'Projecten & Groepswerk',
    subtitle: 'Plan groepsopdrachten met teamleden, jouw eigen deel en duidelijke afspraken.',
    placeholder: 'Bijv. Groepsproject Aardrijkskunde — Klimaat',
    defaultSize: 'large',
    defaultChecklist: [
      { id: 'pr1', label: 'Taakverdeling met groepje afspreken', done: false },
      { id: 'pr2', label: 'Eigen onderdeel uitwerken', done: false },
      { id: 'pr3', label: 'Alles samenvoegen & controleren', done: false },
    ],
  },
};

export default function CategoryWorkView({ category, state, onStateChange, onStartTask, onToast }) {
  const cfg = CATEGORY_CONFIG[category] || CATEGORY_CONFIG.maakwerk;
  const { subjects = [], tasks = [] } = state;

  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');
  const [deadline, setDeadline] = useState(addDays(category === 'maakwerk' || category === 'leerwerk' ? 2 : 6));
  const [targetWords, setTargetWords] = useState('1200');
  const [speechMinutes, setSpeechMinutes] = useState('5');
  const [teammates, setTeammates] = useState('');
  const [saving, setSaving] = useState(false);

  const items = tasks.filter((t) => (t.category || 'maakwerk') === category && t.status !== 'skipped');

  async function handleAdd(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const next = await api.addTask({
        category,
        subjectId: subjectId || subjects[0]?.id,
        title: title.trim(),
        priority,
        size: cfg.defaultSize,
        deadline,
        checklist: cfg.defaultChecklist.map((c, idx) => ({ ...c, id: `${c.id}-${Date.now()}-${idx}` })),
        targetWords: category === 'verslag' ? Number(targetWords || 1000) : null,
        currentWords: 0,
        speechMinutes: category === 'presentatie' ? Number(speechMinutes || 5) : null,
        teammates: category === 'presentatie' || category === 'project' ? teammates.trim() : '',
      });
      onStateChange(next);
      setTitle('');
      setTeammates('');
      onToast(`${cfg.title}: toegevoegd & automatisch ingepland (1 dag van tevoren af)!`);
    } finally {
      setSaving(false);
    }
  }

  async function toggleChecklistItem(task, checkId) {
    const updatedChecklist = (task.checklist || []).map((c) => (c.id === checkId ? { ...c, done: !c.done } : c));
    onStateChange(await api.updateTask(task.id, { checklist: updatedChecklist }));
  }

  async function updateWords(task, delta) {
    const nextWords = Math.max(0, (task.currentWords || 0) + delta);
    onStateChange(await api.updateTask(task.id, { currentWords: nextWords }));
  }

  async function skipTask(id, reason) {
    onStateChange(await api.updateTask(id, { status: 'skipped', skipReason: reason }));
    onToast(reason === 'not_needed' ? 'Gemarkeerd: hoef ik niet te maken.' : 'Gemarkeerd: wil ik niet maken.');
  }

  async function removeTask(id) {
    onStateChange(await api.deleteTask(id));
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>{cfg.title}</h1>
          <p className="page-subtitle">{cfg.subtitle}</p>
        </div>
      </div>

      {/* Toevoeg-formulier op maat */}
      <form onSubmit={handleAdd} className="card stack-sm">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Nieuw item toevoegen</div>
        <div className="grid-2">
          <div className="field">
            <label>Titel / Opdracht</label>
            <input className="input" placeholder={cfg.placeholder} value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="field">
            <label>Vak</label>
            <select className="select" value={subjectId || subjects[0]?.id || ''} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10 }}>
          <div className="field">
            <label>Prioriteit</label>
            <select className="select" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="high">Hoog</option>
              <option value="medium">Midden</option>
              <option value="low">Laag</option>
            </select>
          </div>
          <div className="field">
            <label>Datum / Deadline</label>
            <input type="date" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} required />
          </div>
          {category === 'presentatie' && (
            <div className="field">
              <label>Spreektijd (min)</label>
              <input type="number" min={1} max={45} className="input" value={speechMinutes} onChange={(e) => setSpeechMinutes(e.target.value)} />
            </div>
          )}
          {category === 'verslag' && (
            <div className="field">
              <label>Woordendoel</label>
              <input type="number" min={100} step={100} className="input" value={targetWords} onChange={(e) => setTargetWords(e.target.value)} />
            </div>
          )}
          {(category === 'presentatie' || category === 'project') && (
            <div className="field">
              <label>Groepsgenoten (optioneel)</label>
              <input className="input" placeholder="Bijv. Sam, Noah" value={teammates} onChange={(e) => setTeammates(e.target.value)} />
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
            <Plus size={14} /> {saving ? 'Opslaan...' : 'Toevoegen & inplannen'}
          </button>
        </div>
      </form>

      {/* Overzicht */}
      {items.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 34 }}>
          Nog geen items onder <strong>{cfg.title}</strong>. Voeg hierboven je eerste toe!
        </div>
      ) : (
        <div className="stack">
          {items.map((task) => {
            const checklist = task.checklist || [];
            const doneCount = checklist.filter((c) => c.done).length;
            const pct = checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : task.status === 'completed' ? 100 : 0;
            const wordPct = task.targetWords ? Math.min(100, Math.round(((task.currentWords || 0) / task.targetWords) * 100)) : null;

            return (
              <section key={task.id} className={`card stack-sm ${task.status === 'completed' ? 'completed' : ''}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15.5 }}>{task.title}</strong>
                      <span className="tag">{task.subjectName}</span>
                      <PriorityBadge priority={task.priority} />
                      {task.speechMinutes && <span className="tag">{task.speechMinutes} min spreektijd</span>}
                      {task.teammates && (
                        <span className="tag"><Users size={11} /> {task.teammates}</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                      Deadline: {task.deadline} (AI plant 1 dag eerder af) • AI-schatting: {task.prediction?.studyMinutes || 30} min
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {task.status !== 'completed' && (
                      <>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => skipTask(task.id, 'not_needed')}>Hoef niet</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => skipTask(task.id, 'dont_want')}>Wil niet</button>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartTask(task)}>
                          <Play size={13} /> Start
                        </button>
                      </>
                    )}
                    <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeTask(task.id)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Woordenteller voor Verslagen & PO's */}
                {category === 'verslag' && task.targetWords && (
                  <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--surface-subtle)' }} className="stack-sm">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                      <span>Woorden geschreven: <strong>{task.currentWords || 0} / {task.targetWords}</strong> ({wordPct}%)</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateWords(task, 100)}>+100</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateWords(task, 250)}>+250</button>
                      </div>
                    </div>
                    <div className="progress-track"><div className="progress-fill" style={{ width: `${wordPct}%` }} /></div>
                  </div>
                )}

                {/* Checklist voor Leerwerk, Presentaties, Verslagen & Projecten */}
                {checklist.length > 0 && (
                  <div className="stack-sm">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div className="progress-track" style={{ flex: 1 }}>
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{doneCount}/{checklist.length} stappen</span>
                    </div>
                    {checklist.map((step) => (
                      <button
                        key={step.id}
                        type="button"
                        className={`task-row ${step.done ? 'completed' : ''}`}
                        style={{ padding: '7px 11px', cursor: 'pointer', textAlign: 'left' }}
                        onClick={() => toggleChecklistItem(task, step.id)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <span className={`task-check ${step.done ? 'checked' : ''}`}>{step.done && <Check size={11} />}</span>
                          <span className="task-title" style={{ fontSize: 13, fontWeight: 500 }}>{step.label}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

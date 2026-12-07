import { useState } from 'react';
import { Check, Coffee, Pin, Play, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import PriorityBadge from './PriorityBadge';

function defaultTomorrow() {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export default function TaskList({ state, onStateChange, onStartTask }) {
  const { subjects, tasks } = state;
  const [filterStatus, setFilterStatus] = useState('todo');
  const [filterPrio, setFilterPrio] = useState('all');

  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('high');
  const [size, setSize] = useState('medium');
  const [difficulty, setDifficulty] = useState(3);
  const [manualMinutes, setManualMinutes] = useState('');
  const [preferredStartTime, setPreferredStartTime] = useState('');
  const [deadline, setDeadline] = useState(defaultTomorrow());
  const [saving, setSaving] = useState(false);

  function handleSubjectSelect(newId) {
    setSubjectId(newId);
    const sub = subjects.find((s) => s.id === newId);
    if (sub) {
      setDifficulty(sub.defaultDifficulty || 3);
      setSize(sub.defaultSize || 'medium');
    }
  }

  async function handleAdd(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const next = await api.addTask({
        subjectId: subjectId || subjects[0]?.id,
        title: title.trim(),
        priority,
        size,
        difficulty: Number(difficulty),
        manualMinutes: manualMinutes ? Number(manualMinutes) : null,
        preferredStartTime: preferredStartTime || null,
        deadline,
      });
      onStateChange(next);
      setTitle('');
      setManualMinutes('');
      setPreferredStartTime('');
    } finally {
      setSaving(false);
    }
  }

  async function toggleComplete(task) {
    const nextStatus = task.status === 'completed' ? 'todo' : 'completed';
    onStateChange(await api.updateTask(task.id, { status: nextStatus }));
  }

  async function removeTask(id) {
    onStateChange(await api.deleteTask(id));
  }

  async function handleSplitTask(id) {
    onStateChange(await api.splitTask(id));
  }

  async function skipTask(id, skipReason) {
    onStateChange(await api.updateTask(id, { status: 'skipped', skipReason }));
  }

  async function restoreTask(id) {
    onStateChange(await api.updateTask(id, { status: 'todo', skipReason: null }));
  }

  const filtered = tasks.filter((t) => {
    if (filterStatus === 'todo' && (t.status === 'completed' || t.status === 'skipped')) return false;
    if (filterStatus === 'completed' && t.status !== 'completed') return false;
    if (filterStatus === 'skipped' && t.status !== 'skipped') return false;
    if (filterPrio !== 'all' && t.priority !== filterPrio) return false;
    return true;
  });

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Schoolwerk</h1>
          <p className="page-subtitle">
            Al het huiswerk wordt automatisch <strong>1 dag van tevoren</strong> af gepland. Wil of hoef je iets niet te maken? Markeer het dan zodat je het nooit vergeet.
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="card stack-sm">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Nieuwe taak toevoegen</div>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="task-title">Opdracht / Toets</label>
            <input
              id="task-title"
              className="input"
              placeholder="Bijv. Hoofdstuk 4 paragraaf 2 sommen 1 t/m 12"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="task-subject">Vak</label>
            <select
              id="task-subject"
              className="select"
              value={subjectId || subjects[0]?.id || ''}
              onChange={(e) => handleSubjectSelect(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: 10 }}>
          <div className="field">
            <label htmlFor="task-priority">Prioriteit</label>
            <select id="task-priority" className="select" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="high">Hoog</option>
              <option value="medium">Midden</option>
              <option value="low">Laag</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="task-size">Grootte</label>
            <select id="task-size" className="select" value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="small">Klein</option>
              <option value="medium">Normaal</option>
              <option value="large">Groot</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="task-diff">Moeilijkheid</label>
            <select id="task-diff" className="select" value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}>
              <option value={1}>1/5</option>
              <option value={2}>2/5</option>
              <option value={3}>3/5</option>
              <option value={4}>4/5</option>
              <option value={5}>5/5</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="task-deadline">Inleverdatum (AI plant 1 dag eerder)</label>
            <input id="task-deadline" type="date" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} required />
          </div>

          <div className="field">
            <label htmlFor="task-minutes">Eigen duur (min)</label>
            <input
              id="task-minutes"
              type="number"
              min={5}
              max={300}
              className="input"
              placeholder="AI schat in"
              value={manualMinutes}
              onChange={(e) => setManualMinutes(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="task-pin">Vast tijdstip (optioneel)</label>
            <input
              id="task-pin"
              type="time"
              className="input"
              value={preferredStartTime}
              onChange={(e) => setPreferredStartTime(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
          <button id="task-add-btn" type="submit" className="btn btn-primary" disabled={saving}>
            <Plus size={15} /> {saving ? 'Inplannen...' : 'Toevoegen & AI laten plannen'}
          </button>
        </div>
      </form>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className={`btn btn-sm ${filterStatus === 'todo' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilterStatus('todo')}>
            Openstaand ({tasks.filter((t) => t.status !== 'completed' && t.status !== 'skipped').length})
          </button>
          <button type="button" className={`btn btn-sm ${filterStatus === 'completed' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilterStatus('completed')}>
            Afgerond ({tasks.filter((t) => t.status === 'completed').length})
          </button>
          <button type="button" className={`btn btn-sm ${filterStatus === 'skipped' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilterStatus('skipped')}>
            Niet maken ({tasks.filter((t) => t.status === 'skipped').length})
          </button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['all', 'high', 'medium', 'low'].map((p) => (
            <button
              key={p}
              type="button"
              className="chip-btn"
              style={filterPrio === p ? { background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' } : undefined}
              onClick={() => setFilterPrio(p)}
            >
              {p === 'all' ? 'Alle prioriteiten' : p === 'high' ? 'Hoog' : p === 'medium' ? 'Midden' : 'Laag'}
            </button>
          ))}
        </div>
      </div>

      <div className="stack-sm">
        {filtered.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 32 }}>
            Geen taken in deze weergave.
          </div>
        ) : (
          filtered.map((task) => (
            <div key={task.id} className={`task-row ${task.status === 'completed' ? 'completed' : ''}`}>
              <div className="task-left">
                <button type="button" className={`task-check ${task.status === 'completed' ? 'checked' : ''}`} onClick={() => toggleComplete(task)}>
                  {task.status === 'completed' && <Check size={13} />}
                </button>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="task-title">{task.title}</span>
                    <span className="tag">{task.subjectName}</span>
                    <PriorityBadge priority={task.priority} />
                    {task.status === 'skipped' && (
                      <span className="tag">
                        {task.skipReason === 'not_needed' ? 'Hoef ik niet te maken' : 'Wil ik niet maken'}
                      </span>
                    )}
                    {task.preferredStartTime && (
                      <span className="tag"><Pin size={10} /> {task.preferredStartTime}</span>
                    )}
                  </div>
                  <div className="task-meta">
                    <span>AI-schatting: {task.prediction?.studyMinutes || 30} min</span>
                    <span>•</span>
                    <span><Coffee size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />{task.prediction?.breakCount || 0} pauzes</span>
                    <span>•</span>
                    <span>Inleveren: {task.deadline} (1 dag eerder af)</span>
                  </div>
                </div>
              </div>
              <div className="task-actions" style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {task.status === 'skipped' ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => restoreTask(task.id)}>
                    Toch wel maken
                  </button>
                ) : task.status !== 'completed' ? (
                  <>
                    {(task.prediction?.studyMinutes || 0) >= 40 && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleSplitTask(task.id)}>
                        AI Splits
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => skipTask(task.id, 'not_needed')}
                      title="Markeer als: hoef ik niet te maken"
                    >
                      Hoef niet
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => skipTask(task.id, 'dont_want')}
                      title="Markeer als: wil ik niet maken (blijft bewaard zodat je het niet vergeet)"
                    >
                      Wil niet
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartTask(task)}>
                      <Play size={13} /> Start
                    </button>
                  </>
                ) : null}
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeTask(task.id)}>
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

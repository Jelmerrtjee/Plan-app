import { useState } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { api } from '../api';

export default function SubjectsManager({ state, onStateChange }) {
  const { subjects } = state;
  const [newName, setNewName] = useState('');
  const [newDiff, setNewDiff] = useState(3);
  const [newSize, setNewSize] = useState('medium');
  const [edits, setEdits] = useState({});
  const [savingId, setSavingId] = useState(null);

  async function handleAdd(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    const next = await api.addSubject({
      name: newName.trim(),
      defaultDifficulty: Number(newDiff),
      defaultSize: newSize,
    });
    onStateChange(next);
    setNewName('');
  }

  function getVal(sub, field) {
    return edits[sub.id]?.[field] ?? sub[field];
  }

  function setField(id, field, val) {
    setEdits((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: val },
    }));
  }

  async function saveSubject(sub) {
    setSavingId(sub.id);
    try {
      const next = await api.updateSubject(sub.id, {
        name: getVal(sub, 'name'),
        defaultDifficulty: Number(getVal(sub, 'defaultDifficulty')),
        defaultSize: getVal(sub, 'defaultSize'),
      });
      onStateChange(next);
      setEdits((prev) => {
        const copy = { ...prev };
        delete copy[sub.id];
        return copy;
      });
    } finally {
      setSavingId(null);
    }
  }

  async function resetLearning(id) {
    const next = await api.updateSubject(id, { resetLearning: true });
    onStateChange(next);
  }

  async function removeSubject(id) {
    const next = await api.deleteSubject(id);
    onStateChange(next);
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Vakken aanpassen</h1>
          <p className="page-subtitle">
            Voeg vakken toe, wijzig naam of moeilijkheid, en bekijk hoe het AI-model jouw tempo per vak leert.
          </p>
        </div>
      </div>

      {/* Nieuw vak */}
      <form onSubmit={handleAdd} className="card">
        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 12 }}>Nieuw vak toevoegen</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px 140px auto', gap: 10, alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="sub-name">Vaknaam</label>
            <input
              id="sub-name"
              className="input"
              placeholder="Bijv. Economie, Scheikunde, Duits..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="sub-diff">Moeilijkheid</label>
            <select
              id="sub-diff"
              className="select"
              value={newDiff}
              onChange={(e) => setNewDiff(Number(e.target.value))}
            >
              <option value={1}>1 / 5</option>
              <option value={2}>2 / 5</option>
              <option value={3}>3 / 5</option>
              <option value={4}>4 / 5</option>
              <option value={5}>5 / 5</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="sub-size">Gem. grootte</label>
            <select
              id="sub-size"
              className="select"
              value={newSize}
              onChange={(e) => setNewSize(e.target.value)}
            >
              <option value="small">Klein</option>
              <option value="medium">Normaal</option>
              <option value="large">Groot</option>
            </select>
          </div>
          <button id="sub-add-btn" type="submit" className="btn btn-primary">
            <Plus size={15} /> Toevoegen
          </button>
        </div>
      </form>

      {/* Lijst vakken */}
      <div className="stack-sm">
        {subjects.map((sub) => {
          const isDirty = Boolean(edits[sub.id]);
          const pct = Math.round(((sub.speedMultiplier || 1) - 1) * 100);
          const paceText =
            sub.completedCount === 0
              ? 'Nog geen timerdata'
              : pct === 0
              ? `Exact op schema (${sub.completedCount}× gemeten)`
              : pct > 0
              ? `+${pct}% extra tijd geleerd (${sub.completedCount}×)`
              : `${pct}% sneller geleerd (${sub.completedCount}×)`;

          return (
            <div key={sub.id} className="card" style={{ padding: 14 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(140px, 1fr) 125px 125px auto',
                  gap: 10,
                  alignItems: 'center',
                }}
              >
                <div>
                  <input
                    className="input"
                    value={getVal(sub, 'name')}
                    onChange={(e) => setField(sub.id, 'name', e.target.value)}
                  />
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                    AI-tempo: <strong>{paceText}</strong>
                  </div>
                </div>

                <select
                  className="select"
                  value={getVal(sub, 'defaultDifficulty')}
                  onChange={(e) => setField(sub.id, 'defaultDifficulty', Number(e.target.value))}
                >
                  <option value={1}>Moeilijkh. 1/5</option>
                  <option value={2}>Moeilijkh. 2/5</option>
                  <option value={3}>Moeilijkh. 3/5</option>
                  <option value={4}>Moeilijkh. 4/5</option>
                  <option value={5}>Moeilijkh. 5/5</option>
                </select>

                <select
                  className="select"
                  value={getVal(sub, 'defaultSize')}
                  onChange={(e) => setField(sub.id, 'defaultSize', e.target.value)}
                >
                  <option value="small">Klein</option>
                  <option value="medium">Normaal</option>
                  <option value="large">Groot</option>
                </select>

                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  {isDirty && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={savingId === sub.id}
                      onClick={() => saveSubject(sub)}
                    >
                      <Save size={14} /> Opslaan
                    </button>
                  )}
                  {sub.completedCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => resetLearning(sub.id)}
                      title="Reset AI-leergegevens voor dit vak"
                    >
                      <RotateCcw size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => removeSubject(sub.id)}
                    title="Verwijder vak"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

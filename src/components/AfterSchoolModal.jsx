import { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { api } from '../api';

function tomorrowYMD() {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function todayYMD() {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export default function AfterSchoolModal({ subjects, onClose, onSaved }) {
  // phase: 'ask' -> 'count' -> 'form'
  const [phase, setPhase] = useState('ask');
  const [count, setCount] = useState(2);
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);

  function buildRows(n) {
    const num = Math.max(1, Math.min(12, Number(n) || 1));
    setCount(num);
    const list = Array.from({ length: num }, (_, i) => {
      const sub = subjects[i % Math.max(1, subjects.length)];
      return {
        subjectId: sub?.id || '',
        title: '',
        priority: 'medium',
        size: sub?.defaultSize || 'medium',
        difficulty: sub?.defaultDifficulty || 3,
        deadline: tomorrowYMD(),
      };
    });
    setRows(list);
    setPhase('form');
  }

  function updateRow(idx, patch) {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (patch.subjectId) {
          const sub = subjects.find((s) => s.id === patch.subjectId);
          if (sub) {
            next.difficulty = sub.defaultDifficulty || 3;
            next.size = sub.defaultSize || 'medium';
          }
        }
        return next;
      })
    );
  }

  async function handleNoHomework() {
    setSaving(true);
    try {
      const next = await api.updateProfile({ lastAfterSchoolCheckDate: todayYMD() });
      onSaved(next, 'Top! Geen nieuw huiswerk vandaag — je planning blijft lekker rustig.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitAll(e) {
    e.preventDefault();
    const valid = rows.filter((r) => r.title.trim());
    if (valid.length === 0) return;
    setSaving(true);
    try {
      const next = await api.bulkAddTasks({
        items: valid,
        markAfterSchoolDone: true,
      });
      onSaved(
        next,
        `${valid.length} ${valid.length === 1 ? 'taak' : 'taken'} automatisch toegevoegd en ingepland door de AI!`
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: phase === 'form' ? 680 : 460 }}>
        <div className="modal-header">
          <div>
            <div className="briefing-kicker" style={{ marginBottom: 4 }}>
              <Sparkles size={13} /> Na-school check-in
            </div>
            <h2 style={{ fontSize: 20 }}>
              {phase === 'ask' && 'Heb je vandaag nog huiswerk?'}
              {phase === 'count' && 'Voor hoeveel vakken heb je huiswerk?'}
              {phase === 'form' && `Vul je ${rows.length} ${rows.length === 1 ? 'vak' : 'vakken'} in`}
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {phase === 'ask' && (
          <div>
            <p style={{ fontSize: 14, color: 'var(--ink-secondary)', marginBottom: 22 }}>
              Welkom terug uit school! Laat even weten of je vandaag nieuw huiswerk of toetsen hebt gekregen, dan plant de AI ze direct slim in rond je sport.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                id="afterschool-yes-btn"
                type="button"
                className="btn btn-primary"
                style={{ padding: '12px 16px' }}
                onClick={() => setPhase('count')}
              >
                Ja, ik heb huiswerk
              </button>
              <button
                id="afterschool-no-btn"
                type="button"
                className="btn btn-secondary"
                style={{ padding: '12px 16px' }}
                disabled={saving}
                onClick={handleNoHomework}
              >
                Nee, vandaag niet
              </button>
            </div>
          </div>
        )}

        {phase === 'count' && (
          <div className="stack">
            <p style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>
              Kies het aantal vakken — daarna openen direct precies zoveel invulvakjes.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <button
                  key={n}
                  id={`afterschool-count-${n}`}
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '14px 0', fontSize: 16, fontWeight: 700 }}
                  onClick={() => buildRows(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="number"
                min={1}
                max={12}
                className="input"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                placeholder="Ander aantal..."
              />
              <button type="button" className="btn btn-primary" onClick={() => buildRows(count)}>
                Verder
              </button>
            </div>
          </div>
        )}

        {phase === 'form' && (
          <form onSubmit={handleSubmitAll} className="stack-sm">
            <div className="stack-sm" style={{ maxHeight: '55vh', overflowY: 'auto', paddingRight: 4 }}>
              {rows.map((row, idx) => (
                <div
                  key={idx}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)',
                    padding: 14,
                    background: 'var(--bg)',
                  }}
                  className="stack-sm"
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-muted)' }}>
                    VAK {idx + 1} VAN {rows.length}
                  </div>
                  <div className="grid-2">
                    <select
                      className="select"
                      value={row.subjectId}
                      onChange={(e) => updateRow(idx, { subjectId: e.target.value })}
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input"
                      placeholder="Wat moet je doen? (bijv. opgaven 1-8)"
                      value={row.title}
                      onChange={(e) => updateRow(idx, { title: e.target.value })}
                      required
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                    <select
                      className="select"
                      value={row.priority}
                      onChange={(e) => updateRow(idx, { priority: e.target.value })}
                    >
                      <option value="high">Prio: Hoog</option>
                      <option value="medium">Prio: Midden</option>
                      <option value="low">Prio: Laag</option>
                    </select>
                    <select
                      className="select"
                      value={row.size}
                      onChange={(e) => updateRow(idx, { size: e.target.value })}
                    >
                      <option value="small">Klein</option>
                      <option value="medium">Normaal</option>
                      <option value="large">Groot</option>
                    </select>
                    <select
                      className="select"
                      value={row.difficulty}
                      onChange={(e) => updateRow(idx, { difficulty: Number(e.target.value) })}
                    >
                      <option value={1}>Moeilijkh. 1/5</option>
                      <option value={2}>Moeilijkh. 2/5</option>
                      <option value={3}>Moeilijkh. 3/5</option>
                      <option value={4}>Moeilijkh. 4/5</option>
                      <option value={5}>Moeilijkh. 5/5</option>
                    </select>
                    <input
                      type="date"
                      className="input"
                      value={row.deadline}
                      onChange={(e) => updateRow(idx, { deadline: e.target.value })}
                      required
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setPhase('count')}>
                Aantal wijzigen
              </button>
              <button id="afterschool-submit-btn" type="submit" className="btn btn-primary" disabled={saving}>
                <Check size={15} /> {saving ? 'Inplannen...' : 'Automatisch toevoegen & inplannen'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

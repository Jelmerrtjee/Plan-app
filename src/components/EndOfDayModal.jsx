import { CheckCircle2, Gauge, Sparkles, X } from 'lucide-react';
import PriorityBadge from './PriorityBadge';

export default function EndOfDayModal({ endOfDay, onClose, onDismissToday }) {
  if (!endOfDay) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 540 }}>
        <div className="modal-header">
          <div>
            <div className="briefing-kicker" style={{ marginBottom: 4 }}>
              <Sparkles size={13} /> Einde van de dag — AI Terugblik
            </div>
            <h2 style={{ fontSize: 20 }}>Jouw dagoverzicht & tempo</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="stack">
          {/* Tempo evaluatie */}
          <div
            style={{
              padding: 16,
              borderRadius: 'var(--radius-md)',
              background: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, marginBottom: 4 }}>
              <Gauge size={16} /> {endOfDay.paceLabel}
            </div>
            <p style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              {endOfDay.paceFeedback}
            </p>
          </div>

          {/* Cijfers */}
          <div className="grid-3">
            <div className="metric-box">
              <div className="metric-label">Afgerond</div>
              <div className="metric-value">{endOfDay.completedCount}</div>
              <div className="metric-sub">taken vandaag</div>
            </div>
            <div className="metric-box">
              <div className="metric-label">Gewerkt</div>
              <div className="metric-value">{endOfDay.totalActualMinutes}m</div>
              <div className="metric-sub">vs {endOfDay.totalEstimatedMinutes}m gepland</div>
            </div>
            <div className="metric-box">
              <div className="metric-label">Concentratie</div>
              <div className="metric-value">{endOfDay.concentrationMinutes}m</div>
              <div className="metric-sub">AI-profiel</div>
            </div>
          </div>

          {/* Afgeronde taken */}
          <div>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>Wat je vandaag hebt gedaan</div>
            {endOfDay.completedTasks?.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                Vandaag nog geen taken met de timer afgerond.
              </p>
            ) : (
              <div className="stack-sm">
                {endOfDay.completedTasks.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '9px 12px',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <CheckCircle2 size={15} />
                      <span style={{ fontWeight: 500, fontSize: 13 }}>{t.title}</span>
                      <span className="tag">{t.subjectName}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{t.actualMinutes} min</span>
                      <PriorityBadge priority={t.priority} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI leerupdates */}
          {endOfDay.aiLearningUpdates?.length > 0 && (
            <div
              style={{
                padding: 14,
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                fontSize: 13,
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 6 }}>Wat het AI-model vandaag leerde</div>
              <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ink-secondary)' }}>
                {endOfDay.aiLearningUpdates.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onDismissToday}>
            Sluiten & rust pakken
          </button>
        </div>
      </div>
    </div>
  );
}

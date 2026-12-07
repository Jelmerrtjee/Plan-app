import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Coffee, Pause, Play, ShieldAlert, StickyNote, X } from 'lucide-react';
import { api } from '../api';
import PriorityBadge from './PriorityBadge';

function formatClock(totalSec) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function FocusTimerModal({ task, profile, distractions = [], onStateChange, onClose, onCompleted }) {
  const estimatedMinutes = task.prediction?.studyMinutes || 30;
  const breakPlan = task.prediction?.breakPlan || [];
  const concentrationMin = profile?.concentrationMinutes || 30;

  const [running, setRunning] = useState(true);
  const [onBreak, setOnBreak] = useState(false);
  const [postBreakReminder, setPostBreakReminder] = useState(false);
  const [studySeconds, setStudySeconds] = useState(0);
  const [segmentSeconds, setSegmentSeconds] = useState(0);
  const [breakSecondsLeft, setBreakSecondsLeft] = useState(0);
  const [breaksTaken, setBreaksTaken] = useState(0);
  const [focusSegments, setFocusSegments] = useState([]);
  const [showDistractionPicker, setShowDistractionPicker] = useState(false);
  const [brainDump, setBrainDump] = useState('');
  const [loggedNote, setLoggedNote] = useState('');
  const [saving, setSaving] = useState(false);

  const triggeredBreaksRef = useRef(new Set());

  useEffect(() => {
    if (!running || postBreakReminder) return;
    const id = setInterval(() => {
      if (onBreak) {
        setBreakSecondsLeft((prev) => {
          if (prev <= 1) {
            setOnBreak(false);
            setPostBreakReminder(true); // V3: Na elke pauze afleiding-herinnering tonen!
            return 0;
          }
          return prev - 1;
        });
      } else {
        setStudySeconds((s) => s + 1);
        setSegmentSeconds((s) => s + 1);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [running, onBreak, postBreakReminder]);

  const currentStudyMin = Math.floor(studySeconds / 60);
  const suggestedBreak = breakPlan.find(
    (b) => currentStudyMin >= b.afterMinute && !triggeredBreaksRef.current.has(b.afterMinute)
  );

  function startBreak(minutes = profile?.breakShortMinutes || 5, markAfterMin = null) {
    if (markAfterMin !== null) triggeredBreaksRef.current.add(markAfterMin);
    if (segmentSeconds >= 60) setFocusSegments((prev) => [...prev, Math.round(segmentSeconds / 60)]);
    setSegmentSeconds(0);
    setBreaksTaken((b) => b + 1);
    setBreakSecondsLeft(minutes * 60);
    setOnBreak(true);
    setPostBreakReminder(false);
    setRunning(true);
  }

  function endBreakEarly() {
    setOnBreak(false);
    setBreakSecondsLeft(0);
    setPostBreakReminder(true); // Ook na handmatig beëindigen van pauze: denk aan je afleidingen!
  }

  function resumeAfterReminder() {
    setPostBreakReminder(false);
    setRunning(true);
  }

  async function logDistraction(dis) {
    const next = await api.logDistraction(dis.id, task.id);
    if (onStateChange) onStateChange(next);
    setShowDistractionPicker(false);
    setLoggedNote(`Afleiding gelogd (${dis.name}). Tip: ${dis.fix}`);
  }

  async function saveBrainDump(e) {
    e.preventDefault();
    if (!brainDump.trim()) return;
    const next = await api.addScratchpadNote(brainDump.trim());
    if (onStateChange) onStateChange(next);
    setBrainDump('');
    setLoggedNote('Gedachte geparkeerd in je Brain Dump — ga rustig door!');
  }

  async function finishTask(markCompleted = true) {
    setSaving(true);
    setRunning(false);
    try {
      const segments = [...focusSegments];
      if (segmentSeconds >= 60) segments.push(Math.round(segmentSeconds / 60));
      const actualMinutes = Math.max(1, Math.round(studySeconds / 60));
      const res = await api.completeSession(task.id, {
        actualMinutes,
        focusSegmentsMinutes: segments.length > 0 ? segments : [actualMinutes],
        breaksTaken,
        markCompleted,
      });
      onCompleted(res.state, res.learningLogs);
    } finally {
      setSaving(false);
    }
  }

  const progressPct = Math.min(100, Math.round((studySeconds / (estimatedMinutes * 60)) * 100));

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span className="tag">{task.subjectName}</span>
              <PriorityBadge priority={task.priority} />
            </div>
            <h2 style={{ fontSize: 19 }}>{task.title}</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* V3: Post-break afleiding-herinnering */}
        {postBreakReminder ? (
          <div className="stack" style={{ padding: '8px 0' }}>
            <div
              style={{
                padding: 16,
                borderRadius: 'var(--radius-md)',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
                <ShieldAlert size={16} /> Pauze voorbij — denk even aan je afleidingen!
              </div>
              <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginBottom: 12 }}>
                Check kort jouw grootste afleidingen voordat je weer begint:
              </p>
              <div className="stack-sm">
                {(distractions.length > 0 ? distractions.slice(0, 4) : [{ id: 'def', name: 'Telefoon / Meldingen', fix: 'Leg je telefoon buiten bereik' }]).map((d) => (
                  <div
                    key={d.id}
                    style={{
                      padding: '8px 11px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      fontSize: 12.5,
                    }}
                  >
                    <strong>{d.name}</strong>
                    <div style={{ color: 'var(--ink-muted)' }}>→ {d.fix}</div>
                  </div>
                ))}
              </div>
            </div>
            <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={resumeAfterReminder}>
              <Play size={14} /> Ik ben weer scherp — verder met studeren
            </button>
          </div>
        ) : onBreak ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <div className="tag" style={{ marginBottom: 8 }}>
              <Coffee size={13} /> Pauze bezig
            </div>
            <div className="timer-display">{formatClock(breakSecondsLeft)}</div>
            <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginBottom: 18 }}>
              Even weg van je scherm, drink wat water — na de pauze herinnert PlanWerk je kort aan je afleidingen.
            </p>
            <button type="button" className="btn btn-secondary" onClick={endBreakEarly}>
              Pauze beëindigen & verdergaan
            </button>
          </div>
        ) : (
          <>
            <div className="timer-display">{formatClock(studySeconds)}</div>
            <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--ink-secondary)' }}>
              AI-schatting: <strong>{estimatedMinutes} min</strong> • Concentratieblok: <strong>{concentrationMin} min</strong>
            </div>

            <div className="timer-progress-track">
              <div className="timer-progress-bar" style={{ width: `${progressPct}%` }} />
            </div>

            {suggestedBreak && (
              <div
                style={{
                  padding: '11px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border-strong)',
                  marginBottom: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 12.5 }}>
                  <strong>AI Pauze-advies:</strong> Neem nu een {suggestedBreak.type} ({suggestedBreak.duration}m).
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => startBreak(suggestedBreak.duration, suggestedBreak.afterMinute)}>
                  <Coffee size={13} /> Start pauze
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRunning((r) => !r)}>
                {running ? <Pause size={14} /> : <Play size={14} />}
                {running ? 'Pauzeer' : 'Hervat'}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => startBreak(profile?.breakShortMinutes || 5)}>
                <Coffee size={14} /> Korte pauze ({profile?.breakShortMinutes || 5}m)
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => startBreak(profile?.breakLongMinutes || 15)}>
                <Coffee size={14} /> Lange pauze ({profile?.breakLongMinutes || 15}m)
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowDistractionPicker((v) => !v)}>
                <ShieldAlert size={14} /> Afgeleid
              </button>
            </div>

            {showDistractionPicker && distractions.length > 0 && (
              <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'var(--surface-subtle)', marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Waardoor werd je afgeleid?</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {distractions.map((d) => (
                    <button key={d.id} type="button" className="chip-btn" onClick={() => logDistraction(d)}>
                      {d.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loggedNote && (
              <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', background: 'var(--surface-subtle)', padding: '8px 12px', borderRadius: 'var(--radius-sm)', marginBottom: 12 }}>
                {loggedNote}
              </div>
            )}

            <form onSubmit={saveBrainDump} style={{ display: 'flex', gap: 6 }}>
              <input
                className="input"
                style={{ fontSize: 12.5, padding: '7px 10px' }}
                placeholder="Gedachte parkeren (Brain Dump) zonder afleiding..."
                value={brainDump}
                onChange={(e) => setBrainDump(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary btn-sm" title="Parkeer gedachte">
                <StickyNote size={13} />
              </button>
            </form>
          </>
        )}

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={() => finishTask(false)}>
            Tijd opslaan
          </button>
          <button id="timer-complete-btn" type="button" className="btn btn-primary" disabled={saving} onClick={() => finishTask(true)}>
            <CheckCircle2 size={15} /> {saving ? 'AI bijwerken...' : 'Taak afronden'}
          </button>
        </div>
      </div>
    </div>
  );
}

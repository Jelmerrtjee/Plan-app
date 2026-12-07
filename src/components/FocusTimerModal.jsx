import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Coffee, Pause, Play, X } from 'lucide-react';
import { api } from '../api';
import PriorityBadge from './PriorityBadge';

function formatClock(totalSec) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function FocusTimerModal({ task, profile, onClose, onCompleted }) {
  const estimatedMinutes = task.prediction?.studyMinutes || 30;
  const breakPlan = task.prediction?.breakPlan || [];
  const concentrationMin = profile?.concentrationMinutes || 30;

  const [running, setRunning] = useState(true);
  const [onBreak, setOnBreak] = useState(false);
  const [studySeconds, setStudySeconds] = useState(0);
  const [segmentSeconds, setSegmentSeconds] = useState(0);
  const [breakSecondsLeft, setBreakSecondsLeft] = useState(0);
  const [breaksTaken, setBreaksTaken] = useState(0);
  const [focusSegments, setFocusSegments] = useState([]);
  const [saving, setSaving] = useState(false);

  const triggeredBreaksRef = useRef(new Set());

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      if (onBreak) {
        setBreakSecondsLeft((prev) => {
          if (prev <= 1) {
            setOnBreak(false);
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
  }, [running, onBreak]);

  // Controleer of AI een pauze aanraadt op basis van concentratieduur
  const currentStudyMin = Math.floor(studySeconds / 60);
  const suggestedBreak = breakPlan.find(
    (b) => currentStudyMin >= b.afterMinute && !triggeredBreaksRef.current.has(b.afterMinute)
  );

  function startBreak(minutes = profile?.breakShortMinutes || 5, markAfterMin = null) {
    if (markAfterMin !== null) {
      triggeredBreaksRef.current.add(markAfterMin);
    }
    if (segmentSeconds >= 60) {
      setFocusSegments((prev) => [...prev, Math.round(segmentSeconds / 60)]);
    }
    setSegmentSeconds(0);
    setBreaksTaken((b) => b + 1);
    setBreakSecondsLeft(minutes * 60);
    setOnBreak(true);
    setRunning(true);
  }

  function skipBreak() {
    setOnBreak(false);
    setBreakSecondsLeft(0);
  }

  async function finishTask(markCompleted = true) {
    setSaving(true);
    setRunning(false);
    try {
      const segments = [...focusSegments];
      if (segmentSeconds >= 60) {
        segments.push(Math.round(segmentSeconds / 60));
      }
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
      <div className="modal-card" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span className="tag">{task.subjectName}</span>
              <PriorityBadge priority={task.priority} />
            </div>
            <h2 style={{ fontSize: 19 }}>{task.title}</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title="Sluiten">
            <X size={18} />
          </button>
        </div>

        {onBreak ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <div className="tag" style={{ marginBottom: 8 }}>
              <Coffee size={13} /> Pauze bezig
            </div>
            <div className="timer-display">{formatClock(breakSecondsLeft)}</div>
            <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginBottom: 18 }}>
              Even weg van je scherm, drink wat water — daarna ga je weer scherp door.
            </p>
            <button type="button" className="btn btn-secondary" onClick={skipBreak}>
              Pauze overslaan & verdergaan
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
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border-strong)',
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 13 }}>
                  <strong>AI Pauze-advies:</strong> Neem nu een {suggestedBreak.type} ({suggestedBreak.duration} min).
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => startBreak(suggestedBreak.duration, suggestedBreak.afterMinute)}
                >
                  <Coffee size={13} /> Start pauze
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRunning((r) => !r)}
              >
                {running ? <Pause size={15} /> : <Play size={15} />}
                {running ? 'Pauzeer' : 'Hervat'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => startBreak(profile?.breakShortMinutes || 5)}
              >
                <Coffee size={15} /> Korte pauze ({profile?.breakShortMinutes || 5}m)
              </button>
            </div>
          </>
        )}

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={saving}
            onClick={() => finishTask(false)}
          >
            Tijd opslaan (nog niet af)
          </button>
          <button
            id="timer-complete-btn"
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => finishTask(true)}
          >
            <CheckCircle2 size={15} /> {saving ? 'AI bijwerken...' : 'Taak afronden'}
          </button>
        </div>
      </div>
    </div>
  );
}

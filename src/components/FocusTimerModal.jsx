import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Coffee,
  ExternalLink,
  FileText,
  Globe,
  Pause,
  Play,
  ShieldAlert,
  StickyNote,
  X,
} from 'lucide-react';
import { api } from '../api';
import PriorityBadge from './PriorityBadge';

function formatClock(totalSec) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDutchDate(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'short' });
}

/**
 * V5: Groot Fullscreen Leerscherm (Focus Studio).
 * Verbergt de rest van de dag volledig en toont ALLEEN wat bij dit vak hoort:
 * - Grote timer + 20-minuten pauze-check ("Ga je zo pauze nemen?")
 * - Post-pauze afleiding-herinnering
 * - Komende toets(en) van dit vak (welke dag, hoeveel leerdagen excl. toetsdag, wat je moet halen)
 * - Af te strepen leermiddelen/woordenlijsten & openstaande taken van dit vak + eigen PDF's/websites
 */
export default function FocusTimerModal({ task, state, onStateChange, onClose, onCompleted }) {
  const profile = state?.profile || {};
  const distractions = state?.distractions || [];
  const estimatedMinutes = task.prediction?.studyMinutes || 30;
  const concentrationMin = profile.concentrationMinutes || 30;

  const [running, setRunning] = useState(true);
  const [onBreak, setOnBreak] = useState(false);
  const [postBreakReminder, setPostBreakReminder] = useState(false);
  const [twentyMinPromptDismissed, setTwentyMinPromptDismissed] = useState(false);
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
            setPostBreakReminder(true);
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

  // V5: Na 20 minuten onafgebroken leren -> zachte melding "Ga je zo pauze nemen?"
  const showTwentyMinPrompt = !onBreak && !postBreakReminder && !twentyMinPromptDismissed && segmentSeconds >= 20 * 60;

  function startBreak(minutes = profile.breakShortMinutes || 5) {
    if (segmentSeconds >= 60) setFocusSegments((prev) => [...prev, Math.round(segmentSeconds / 60)]);
    setSegmentSeconds(0);
    setTwentyMinPromptDismissed(false);
    setBreaksTaken((b) => b + 1);
    setBreakSecondsLeft(minutes * 60);
    setOnBreak(true);
    setPostBreakReminder(false);
    setRunning(true);
  }

  function endBreakEarly() {
    setOnBreak(false);
    setBreakSecondsLeft(0);
    setPostBreakReminder(true);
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
    setLoggedNote('Gedachte geparkeerd in je Brain Dump.');
  }

  async function toggleStudyItem(testId, itemId) {
    const next = await api.toggleTestStudyItem(testId, itemId);
    if (onStateChange) onStateChange(next);
  }

  async function finishTask(markCompleted = true) {
    setSaving(true);
    setRunning(false);
    try {
      if (task.isTestSession) {
        onClose();
        return;
      }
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

  // Filter ALLEEN data van dit ene vak (zodat je niet al het andere van de dag ziet!)
  const subjectTasks = (state?.tasks || []).filter(
    (t) => t.subjectId === task.subjectId && t.status !== 'completed' && t.status !== 'skipped'
  );
  const subjectTests = [
    ...(state?.tests || []).filter((t) => t.subjectId === task.subjectId),
    ...(state?.examWeeks || []).flatMap((w) => (w.exams || []).filter((e) => e.subjectId === task.subjectId)),
  ].sort((a, b) => String(a.examDate || '').localeCompare(String(b.examDate || '')));
  const nextTest = subjectTests[0] || null;
  const subjectResources = (state?.resources || []).filter((r) => r.subjectId === task.subjectId);
  const progressPct = Math.min(100, Math.round((studySeconds / (estimatedMinutes * 60)) * 100));

  return (
    <div className="focus-studio-overlay">
      {/* Topbar Focus Studio */}
      <header className="focus-studio-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tag" style={{ fontWeight: 700 }}>FOCUS STUDIO — {task.subjectName}</span>
          <PriorityBadge priority={task.priority || 'medium'} />
          <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
            Alleen {task.subjectName} zichtbaar • rest van de dag verborgen
          </span>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          <X size={15} /> Sluit leerscherm
        </button>
      </header>

      {/* 2-koloms Groot Leerscherm */}
      <div className="focus-studio-grid">
        {/* Linker kolom: Grote Timer & Pauzes */}
        <section className="card focus-studio-main">
          <h1 style={{ fontSize: 22, textAlign: 'center', marginBottom: 4 }}>{task.title}</h1>
          <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
            AI-schatting: <strong>{estimatedMinutes} min</strong> • Concentratieblok: <strong>{concentrationMin} min</strong>
          </div>

          {postBreakReminder ? (
            <div className="stack" style={{ marginTop: 22 }}>
              <div style={{ padding: 18, borderRadius: 'var(--radius-md)', background: 'var(--surface-subtle)', border: '1px solid var(--border-strong)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, marginBottom: 8 }}>
                  <ShieldAlert size={16} /> Pauze voorbij — denk aan je afleidingen!
                </div>
                <div className="stack-sm">
                  {(distractions.length ? distractions.slice(0, 4) : [{ id: 'd', name: 'Telefoon', fix: 'Leg buiten bereik' }]).map((d) => (
                    <div key={d.id} style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 13 }}>
                      <strong>{d.name}</strong> <span style={{ color: 'var(--ink-muted)' }}>→ {d.fix}</span>
                    </div>
                  ))}
                </div>
              </div>
              <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => { setPostBreakReminder(false); setRunning(true); }}>
                <Play size={14} /> Ik ben weer scherp — verder met {task.subjectName}
              </button>
            </div>
          ) : onBreak ? (
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <div className="tag" style={{ marginBottom: 10 }}><Coffee size={13} /> Pauze bezig</div>
              <div className="timer-display" style={{ fontSize: 68 }}>{formatClock(breakSecondsLeft)}</div>
              <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginBottom: 20 }}>
                Even ontspannen, weg van je scherm. Na de pauze herinnert PlanWerk je kort aan je afleidingen.
              </p>
              <button type="button" className="btn btn-secondary" onClick={endBreakEarly}>
                Pauze beëindigen & verdergaan
              </button>
            </div>
          ) : (
            <>
              <div className="timer-display" style={{ fontSize: 72, margin: '24px 0 10px' }}>
                {formatClock(studySeconds)}
              </div>
              <div className="timer-progress-track">
                <div className="timer-progress-bar" style={{ width: `${progressPct}%` }} />
              </div>

              {/* V5: 20-minuten pauze-check */}
              {showTwentyMinPrompt && (
                <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-sm)', background: 'var(--surface-subtle)', border: '1px solid var(--border-strong)', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 13 }}>
                    <strong>Je bent al 20 minuten bezig!</strong> Ga je zo even pauze nemen?
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => startBreak(profile.breakShortMinutes || 5)}>
                      <Coffee size={13} /> Neem pauze ({profile.breakShortMinutes || 5}m)
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTwentyMinPromptDismissed(true)}>
                      Nog even door
                    </button>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setRunning((r) => !r)}>
                  {running ? <Pause size={15} /> : <Play size={15} />}
                  {running ? 'Pauzeer' : 'Hervat'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => startBreak(profile.breakShortMinutes || 5)}>
                  <Coffee size={15} /> Korte pauze ({profile.breakShortMinutes || 5}m)
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => startBreak(profile.breakLongMinutes || 15)}>
                  <Coffee size={15} /> Lange pauze ({profile.breakLongMinutes || 15}m)
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowDistractionPicker((v) => !v)}>
                  <ShieldAlert size={15} /> Afgeleid
                </button>
              </div>

              {showDistractionPicker && distractions.length > 0 && (
                <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'var(--surface-subtle)', marginBottom: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Waardoor werd je afgeleid?</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {distractions.map((d) => (
                      <button key={d.id} type="button" className="chip-btn" onClick={() => logDistraction(d)}>{d.name}</button>
                    ))}
                  </div>
                </div>
              )}

              {loggedNote && (
                <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', background: 'var(--surface-subtle)', padding: '8px 12px', borderRadius: 'var(--radius-sm)', marginBottom: 14 }}>
                  {loggedNote}
                </div>
              )}

              <form onSubmit={saveBrainDump} style={{ display: 'flex', gap: 6, marginBottom: 20 }}>
                <input
                  className="input"
                  placeholder="Gedachte parkeren (Brain Dump) zodat je niet afgeleid raakt..."
                  value={brainDump}
                  onChange={(e) => setBrainDump(e.target.value)}
                />
                <button type="submit" className="btn btn-secondary btn-sm"><StickyNote size={14} /></button>
              </form>

              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                <button type="button" className="btn btn-ghost btn-sm" disabled={saving} onClick={() => finishTask(false)}>
                  Tijd opslaan
                </button>
                <button id="timer-complete-btn" type="button" className="btn btn-primary" disabled={saving} onClick={() => finishTask(true)}>
                  <CheckCircle2 size={15} /> {saving ? 'AI bijwerken...' : task.isTestSession ? 'Sessie afronden' : 'Taak afronden'}
                </button>
              </div>
            </>
          )}
        </section>

        {/* Rechter kolom: ALLEEN context voor dit vak (toetsdag, leerdagen, leermiddelen, taken, PDF's) */}
        <aside className="stack">
          {/* Komende toets voor dit vak */}
          <section className="card stack-sm">
            <div className="briefing-kicker" style={{ marginBottom: 2 }}>
              <Calendar size={12} /> Toets-overzicht voor {task.subjectName}
            </div>
            {nextTest ? (
              <>
                <strong style={{ fontSize: 15 }}>{nextTest.title || nextTest.topic}</strong>
                <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                  Toetsdag: <strong>{formatDutchDate(nextTest.examDate)}</strong>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
                  <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--surface-subtle)' }}>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>Leerdagen over</div>
                    <strong style={{ fontSize: 18 }}>{nextTest.studyDaysLeft}</strong>
                    <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>excl. toetsdag zelf</div>
                  </div>
                  <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--surface-subtle)' }}>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>Min. halen (5,5)</div>
                    <strong style={{ fontSize: 18 }}>
                      {nextTest.neededForPass?.neededGrade <= 1
                        ? '1,0'
                        : nextTest.neededForPass?.neededGrade
                        ? nextTest.neededForPass.neededGrade.toFixed(1).replace('.', ',')
                        : '—'}
                    </strong>
                    <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>weging {nextTest.weight}×</div>
                  </div>
                </div>

                {/* Afstreepbare leermiddelen van deze toets */}
                {nextTest.studyItems?.length > 0 && (
                  <div className="stack-sm" style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-muted)' }}>LEERMIDDELEN AFSTREPEN</div>
                    {nextTest.studyItems.map((it) => {
                      const done = (it.completedReps || 0) >= (it.repetitions || 1);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className={`task-row ${done ? 'completed' : ''}`}
                          style={{ padding: '8px 10px', cursor: 'pointer', textAlign: 'left' }}
                          onClick={() => toggleStudyItem(nextTest.id, it.id)}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className={`task-check ${done ? 'checked' : ''}`}>{done && <Check size={11} />}</span>
                            <span style={{ fontSize: 13, fontWeight: 500 }}>{it.title}</span>
                          </div>
                          <span className="tag">{it.completedReps || 0}/{it.repetitions}× ({it.minutes}m)</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                Geen toets gepland voor {task.subjectName}.
              </p>
            )}
          </section>

          {/* Wat er nog meer moet voor dit vak */}
          <section className="card stack-sm">
            <div style={{ fontWeight: 600, fontSize: 14 }}>Nog te doen voor {task.subjectName} ({subjectTasks.length})</div>
            {subjectTasks.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Geen andere openstaande taken voor dit vak!</p>
            ) : (
              subjectTasks.map((t) => (
                <div key={t.id} style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', fontSize: 13 }}>
                  <div style={{ fontWeight: 600 }}>{t.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    Deadline: {t.deadline} (1 dag eerder af)
                  </div>
                </div>
              ))
            )}
          </section>

          {/* Hulpmiddelen voor dit vak */}
          {subjectResources.length > 0 && (
            <section className="card stack-sm">
              <div style={{ fontWeight: 600, fontSize: 14 }}>Hulpmiddelen voor {task.subjectName}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {subjectResources.map((r) => {
                  const href = r.url?.startsWith('/') || r.url?.startsWith('http') ? r.url : `https://${r.url}`;
                  const Icon = r.type === 'pdf' ? FileText : Globe;
                  return (
                    <a key={r.id} href={href} target="_blank" rel="noreferrer" className="chat-resource-link">
                      <Icon size={13} /> {r.title} <ExternalLink size={11} />
                    </a>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

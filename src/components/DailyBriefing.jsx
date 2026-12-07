import { useEffect, useState } from 'react';
import { Calendar, Clock, Coffee, Dumbbell, ExternalLink, FileText, Globe, HeartHandshake, Play, Sparkles, Wind, Zap } from 'lucide-react';
import { api } from '../api';
import PriorityBadge from './PriorityBadge';

function formatDayHeading(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'short' });
}

export default function DailyBriefing({ state, onStateChange, onStartTask, onOpenAfterSchool, onOpenEndOfDay, onToast }) {
  const { schedule, profile, tasks } = state;
  const briefing = schedule?.dailyBriefing || {};
  const timeline = schedule?.todayTimeline || [];
  const scheduleByDay = schedule?.scheduleByDay || {};
  const stress = schedule?.stress || { level: 'calm', score: 15, reasons: [], helpfulResources: [] };
  const isLowTime = Boolean(schedule?.isLowTime);
  const lowTimeTips = schedule?.lowTimeTips || [];

  const [lowTimeMinutes, setLowTimeMinutes] = useState(schedule?.lowTimeMaxMinutes || 45);
  const [breathingActive, setBreathingActive] = useState(false);
  const [breathPhase, setBreathPhase] = useState('Inademen (4s)');
  const [breathSec, setBreathSec] = useState(4);

  useEffect(() => {
    if (!breathingActive) return;
    const cycle = [
      { label: 'Rustig inademen door je neus', sec: 4 },
      { label: 'Even vasthouden', sec: 7 },
      { label: 'Langzaam uitademen', sec: 8 },
    ];
    let phaseIdx = 0;
    let remaining = cycle[0].sec;
    setBreathPhase(cycle[0].label);
    setBreathSec(remaining);

    const id = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        phaseIdx = (phaseIdx + 1) % cycle.length;
        remaining = cycle[phaseIdx].sec;
        setBreathPhase(cycle[phaseIdx].label);
      }
      setBreathSec(remaining);
    }, 1000);
    return () => clearInterval(id);
  }, [breathingActive]);

  async function toggleLowTime(active, mins = lowTimeMinutes) {
    setLowTimeMinutes(mins);
    const next = await api.setLowTime({ active, maxMinutes: mins });
    onStateChange(next);
    if (onToast) {
      onToast(
        active
          ? `Weinig-tijd modus actief (${mins} min) — AI plant op basis van cijfers & deadlines.`
          : 'Normale dagplanning weer hersteld.'
      );
    }
  }

  const upcomingDays = Object.entries(scheduleByDay)
    .filter(([day, items]) => day !== schedule.referenceDate && items.length > 0)
    .slice(0, 4);

  function findTaskById(taskId) {
    return tasks.find((t) => t.id === taskId);
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Vandaag</h1>
          <p className="page-subtitle">
            {formatDayHeading(schedule?.referenceDate || new Date().toISOString().slice(0, 10))} — AI-dagoverzicht voor {profile?.name}
          </p>
        </div>
        <div className="header-actions">
          <button
            id="btn-low-time-toggle"
            type="button"
            className={`btn btn-sm ${isLowTime ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => toggleLowTime(!isLowTime, lowTimeMinutes)}
          >
            <Zap size={13} /> {isLowTime ? `Weinig tijd (${lowTimeMinutes}m)` : 'Weinig tijd vandaag'}
          </button>
          <button id="btn-after-school-trigger" className="btn btn-secondary btn-sm" onClick={onOpenAfterSchool}>
            Na-school check-in
          </button>
          <button id="btn-eod-trigger" className="btn btn-secondary btn-sm" onClick={onOpenEndOfDay}>
            Einde-dag overzicht
          </button>
        </div>
      </div>

      {/* V3: Weinig-tijd modus balk + slimme tips */}
      {isLowTime && (
        <section className="card stack-sm" style={{ background: 'var(--surface-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div className="briefing-kicker" style={{ marginBottom: 2 }}>
                <Zap size={12} /> Weinig-tijd modus actief — AI plant op cijfers & urgentie
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Hoeveel tijd heb je vandaag maximaal?</div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[30, 45, 60, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`btn btn-sm ${lowTimeMinutes === m ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => toggleLowTime(true, m)}
                >
                  {m} min
                </button>
              ))}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleLowTime(false)}>
                Uit
              </button>
            </div>
          </div>

          {lowTimeTips.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 6 }}>
                SLIMME TIPS BIJ WEINIG TIJD
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {lowTimeTips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* V3: AI Stress-Detectie & Automatische Hulpmiddelen */}
      {stress.level !== 'calm' && (
        <section className="card stack-sm" style={{ borderColor: 'var(--border-strong)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div className="briefing-kicker" style={{ marginBottom: 3 }}>
                <HeartHandshake size={13} /> AI Stress-Signaal ({stress.score}/100) — Rust & Hulpmiddelen
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', maxWidth: 680 }}>
                {stress.reliefMessage}
              </p>
              {stress.reasons?.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  {stress.reasons.map((r, i) => (
                    <span key={i} className="tag">{r}</span>
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${breathingActive ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setBreathingActive((b) => !b)}
              >
                <Wind size={13} /> {breathingActive ? 'Stop ademhaling' : '4-7-8 Ademhaling'}
              </button>
              {!isLowTime && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggleLowTime(true, 45)}>
                  Verlicht mijn dag (45m)
                </button>
              )}
            </div>
          </div>

          {breathingActive && (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--surface-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{breathPhase}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Volg dit ritme 3 rondes om je hartslag en hoofd direct tot rust te brengen.
                </div>
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                {breathSec}s
              </div>
            </div>
          )}

          {stress.helpfulResources?.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)', marginBottom: 6 }}>
                DIRECTE HULPMIDDELEN VOOR VANDAAG (ZODAT JE NIET HOEFT TE ZOEKEN)
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {stress.helpfulResources.map((res) => {
                  const href = res.url?.startsWith('/') || res.url?.startsWith('http') ? res.url : `https://${res.url}`;
                  const Icon = res.type === 'pdf' ? FileText : Globe;
                  return (
                    <a key={res.id} href={href} target="_blank" rel="noreferrer" className="chat-resource-link">
                      <Icon size={13} />
                      <span>{res.title}</span>
                      <ExternalLink size={11} style={{ color: 'var(--ink-muted)' }} />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* AI Snel Overzicht: Vandaag sowieso doen */}
      <section className="briefing-banner">
        <div className="briefing-kicker">
          <Sparkles size={14} /> AI Dagoverzicht — Vandaag sowieso doen
        </div>
        <h2 className="briefing-headline">{briefing.headline}</h2>
        <p className="briefing-advice">{briefing.advice}</p>

        {briefing.mustDoTasks?.length > 0 && (
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {briefing.mustDoTasks.map((item) => {
              const fullTask = findTaskById(item.taskId);
              return (
                <div
                  key={item.taskId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <PriorityBadge priority={item.priority} />
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{item.title}</span>
                    <span className="tag">{item.subjectName}</span>
                    {item.gradeBoostReason && <span className="tag">{item.gradeBoostReason}</span>}
                    <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      {item.startTime}–{item.endTime} ({item.studyMinutes}m)
                    </span>
                  </div>
                  {fullTask && (
                    <button className="btn btn-primary btn-sm" onClick={() => onStartTask(fullTask, item)}>
                      <Play size={13} /> Start
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Metrics Strip */}
      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-label">Studietijd vandaag</div>
          <div className="metric-value">{briefing.totalStudyMinutes || 0} min</div>
          <div className="metric-sub">{isLowTime ? 'Weinig-tijd limiet' : 'AI-voorspelling'}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Pauzes ingeschat</div>
          <div className="metric-value">{briefing.totalBreaks || 0}×</div>
          <div className="metric-sub">{briefing.totalBreakMinutes || 0} min totaal</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Jouw concentratie</div>
          <div className="metric-value">{profile?.concentrationMinutes || 30} min</div>
          <div className="metric-sub">Zelflerend AI-model</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Gemiddeld cijfer</div>
          <div className="metric-value">
            {schedule?.gradeInsights?.overallAverage
              ? schedule.gradeInsights.overallAverage.toFixed(1).replace('.', ',')
              : '—'}
          </div>
          <div className="metric-sub">
            {schedule?.gradeInsights?.failingSubjects?.length
              ? `${schedule.gradeInsights.failingSubjects.length} vak(ken) < 5,5`
              : 'Alles op koers'}
          </div>
        </div>
      </div>

      {/* Tijdlijn vandaag */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Clock size={16} /> Tijdlijn vandaag
          </h2>
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            Rooster, huiswerk, pauzes & sport
          </span>
        </div>

        {timeline.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-muted)', fontSize: 14 }}>
            Geen taken of sportmomenten meer voor vandaag.
          </div>
        ) : (
          <div className="timeline">
            {timeline.map((item, idx) => {
              if (item.type === 'class') {
                return (
                  <div key={`cls-${idx}`} className="timeline-item is-class">
                    <div className="timeline-time">
                      {item.startTime}
                      <span>tot {item.endTime}</span>
                    </div>
                    <div className="timeline-main">
                      <div className="timeline-title-row">
                        <span className="timeline-title">{item.title}</span>
                        <span className="tag">Schoolrooster</span>
                      </div>
                    </div>
                    <div />
                  </div>
                );
              }

              if (item.type === 'event') {
                return (
                  <div key={`ev-${idx}`} className="timeline-item is-event">
                    <div className="timeline-time">
                      {item.startTime}
                      <span>tot {item.endTime}</span>
                    </div>
                    <div className="timeline-main">
                      <div className="timeline-title-row">
                        {item.isSport && <Dumbbell size={15} />}
                        <span className="timeline-title">{item.title}</span>
                        <span className="tag">
                          {item.isDinner ? 'Avondeten' : item.source === 'google_calendar' ? 'Google Agenda' : 'Sport / Activiteit'}
                        </span>
                      </div>
                      <div className="timeline-meta">
                        {item.isDinner ? 'Vrijgehouden voor avondeten' : `Vrijgehouden inclusief ${profile?.sportBufferMinutes || 30} min buffer`}
                      </div>
                    </div>
                    <div />
                  </div>
                );
              }

              const fullTask = findTaskById(item.taskId);
              return (
                <div key={item.taskId} className="timeline-item">
                  <div className="timeline-time">
                    {item.startTime}
                    <span>tot {item.endTime}</span>
                  </div>
                  <div className="timeline-main">
                    <div className="timeline-title-row">
                      <span className="timeline-title">{item.title}</span>
                      <span className="tag">{item.subjectName}</span>
                      <PriorityBadge priority={item.priority} />
                      {item.gradeBoostReason && <span className="tag">{item.gradeBoostReason}</span>}
                    </div>
                    <div className="timeline-meta">
                      <span>{item.studyMinutes} min studeren</span>
                      <span>•</span>
                      <span>
                        <Coffee size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                        {item.breakCount === 0 ? 'Geen pauze nodig' : `${item.breakCount} pauze(s) (${item.breakMinutesTotal}m)`}
                      </span>
                      <span>•</span>
                      <span>Moeilijkheid {item.difficulty}/5</span>
                    </div>
                  </div>
                  <div>
                    {fullTask && (
                      <button className="btn btn-primary btn-sm" onClick={() => onStartTask(fullTask, item)}>
                        <Play size={13} /> Start
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {upcomingDays.length > 0 && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Calendar size={16} /> Vooruitblik komende dagen
            </h2>
          </div>
          <div className="grid-2">
            {upcomingDays.map(([day, items]) => (
              <div key={day} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: 14 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, textTransform: 'capitalize' }}>
                  {formatDayHeading(day)}
                </div>
                <div className="stack-sm">
                  {items.map((it) => (
                    <div key={it.taskId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span className={`prio-dot prio-dot-${it.priority}`} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.title}</span>
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)', flexShrink: 0 }}>
                        {it.startTime} ({it.studyMinutes}m)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

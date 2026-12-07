import { Calendar, Clock, Coffee, Dumbbell, Play, Sparkles } from 'lucide-react';
import PriorityBadge from './PriorityBadge';

function formatDayHeading(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'short' });
}

export default function DailyBriefing({ state, onStartTask, onOpenAfterSchool, onOpenEndOfDay }) {
  const { schedule, profile, tasks } = state;
  const briefing = schedule?.dailyBriefing || {};
  const timeline = schedule?.todayTimeline || [];
  const scheduleByDay = schedule?.scheduleByDay || {};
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
          <button id="btn-after-school-trigger" className="btn btn-secondary btn-sm" onClick={onOpenAfterSchool}>
            Na-school check-in
          </button>
          <button id="btn-eod-trigger" className="btn btn-secondary btn-sm" onClick={onOpenEndOfDay}>
            Einde-dag overzicht
          </button>
        </div>
      </div>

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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <PriorityBadge priority={item.priority} />
                    <span style={{ fontWeight: 600, fontSize: 14 }}>{item.title}</span>
                    <span className="tag">{item.subjectName}</span>
                    <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      {item.startTime}–{item.endTime} ({item.studyMinutes}m)
                    </span>
                  </div>
                  {fullTask && (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => onStartTask(fullTask, item)}
                    >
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
          <div className="metric-sub">AI-voorspelling</div>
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
          <div className="metric-label">Sport & Agenda</div>
          <div className="metric-value">{schedule?.todayEvents?.length || 0}</div>
          <div className="metric-sub">Automatisch vrijgehouden</div>
        </div>
      </div>

      {/* Tijdlijn vandaag */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Clock size={16} /> Tijdlijn vandaag
          </h2>
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            Na school ({profile?.schoolEndTime}) tot {profile?.studyEndTime}
          </span>
        </div>

        {timeline.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-muted)', fontSize: 14 }}>
            Geen taken of sportmomenten meer voor vandaag. Klik op <strong>Na-school check-in</strong> of voeg een taak toe bij <strong>Schoolwerk</strong>.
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
                          {item.isDinner
                            ? 'Avondeten'
                            : item.source === 'google_calendar'
                            ? 'Google Agenda'
                            : 'Sport / Activiteit'}
                        </span>
                      </div>
                      <div className="timeline-meta">
                        {item.isDinner
                          ? 'Vrijgehouden voor avondeten'
                          : `Vrijgehouden inclusief ${profile?.sportBufferMinutes || 30} min buffer`}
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
                    </div>
                    <div className="timeline-meta">
                      <span>{item.studyMinutes} min studeren</span>
                      <span>•</span>
                      <span>
                        <Coffee size={12} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                        {item.breakCount === 0
                          ? 'Geen pauze nodig'
                          : `${item.breakCount} ${item.breakCount === 1 ? 'pauze' : 'pauzes'} (${item.breakMinutesTotal} min)`}
                      </span>
                      <span>•</span>
                      <span>Moeilijkheid {item.difficulty}/5</span>
                    </div>
                  </div>
                  <div>
                    {fullTask && (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => onStartTask(fullTask, item)}
                      >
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

      {/* Komende dagen */}
      {upcomingDays.length > 0 && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Calendar size={16} /> Vooruitblik komende dagen
            </h2>
          </div>
          <div className="grid-2">
            {upcomingDays.map(([day, items]) => (
              <div
                key={day}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 14,
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, textTransform: 'capitalize' }}>
                  {formatDayHeading(day)}
                </div>
                <div className="stack-sm">
                  {items.map((it) => (
                    <div
                      key={it.taskId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 13,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span className={`prio-dot prio-dot-${it.priority}`} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {it.title}
                        </span>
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

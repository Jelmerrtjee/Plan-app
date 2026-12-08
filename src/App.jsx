import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  BookOpen,
  BookText,
  Brain,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  FilePenLine,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Moon,
  PenTool,
  Presentation,
  Search,
  ShieldAlert,
  Sun,
  Table,
  UserCog,
  Users,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import AuthScreen from './components/AuthScreen';
import OnboardingWizard from './components/OnboardingWizard';
import DailyBriefing from './components/DailyBriefing';
import TaskList from './components/TaskList';
import CategoryWorkView from './components/CategoryWorkView';
import TestsManager from './components/TestsManager';
import GradesManager from './components/GradesManager';
import ExamWeekPlanner from './components/ExamWeekPlanner';
import SchoolSchedule from './components/SchoolSchedule';
import StudyQuizCoach from './components/StudyQuizCoach';
import DistractionsFocus from './components/DistractionsFocus';
import StudyChat from './components/StudyChat';
import SubjectsManager from './components/SubjectsManager';
import ResourcesManager from './components/ResourcesManager';
import CalendarSports from './components/CalendarSports';
import AccountSettings from './components/AccountSettings';
import FocusTimerModal from './components/FocusTimerModal';
import AfterSchoolModal from './components/AfterSchoolModal';
import EndOfDayModal from './components/EndOfDayModal';
import CommandPalette from './components/CommandPalette';

const NAV_GROUPS = [
  {
    id: 'daily',
    label: 'Dagelijks',
    items: [
      { id: 'today', label: 'Vandaag', icon: LayoutDashboard },
      { id: 'tasks', label: 'Alle Schoolwerk', icon: CheckSquare },
      { id: 'timetable', label: 'Schoolrooster', icon: Table },
    ],
  },
  {
    id: 'work',
    label: 'Werk & Opdrachten',
    items: [
      { id: 'maakwerk', label: 'Maakwerk', icon: PenTool },
      { id: 'leerwerk', label: 'Leerwerk', icon: BookText },
      { id: 'presentatie', label: 'Presentaties', icon: Presentation },
      { id: 'verslag', label: 'Verslagen & PO’s', icon: FilePenLine },
      { id: 'project', label: 'Projecten', icon: Users },
    ],
  },
  {
    id: 'exams',
    label: 'Toetsen & Cijfers',
    items: [
      { id: 'tests', label: 'Toetsen', icon: FileCheck2 },
      { id: 'exams', label: 'Toetsweek', icon: GraduationCap },
      { id: 'grades', label: 'Cijfers', icon: Award },
    ],
  },
  {
    id: 'coach',
    label: 'Focus & AI Coach',
    items: [
      { id: 'quiz', label: 'AI Overhoren', icon: Brain },
      { id: 'focus', label: 'Focus & Afleidingen', icon: ShieldAlert },
      { id: 'chat', label: 'Studiehulp Chat', icon: MessageSquare },
    ],
  },
  {
    id: 'settings',
    label: 'Beheer & Tijden',
    items: [
      { id: 'subjects', label: 'Vakken', icon: BookOpen },
      { id: 'resources', label: 'Hulpmiddelen', icon: FolderOpen },
      { id: 'calendar', label: 'Tijden, Sport & Vakantie', icon: Calendar },
      { id: 'account', label: 'Account & Beveiliging', icon: UserCog },
    ],
  },
];

const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items);

// Slimme context-topbar: de 2 meest logische vervolg-pagina's
const CONTEXT_SHORTCUTS = {
  today: ['maakwerk', 'tests'],
  tasks: ['today', 'tests'],
  timetable: ['today', 'maakwerk'],
  maakwerk: ['leerwerk', 'today'],
  leerwerk: ['maakwerk', 'quiz'],
  presentatie: ['verslag', 'today'],
  verslag: ['presentatie', 'project'],
  project: ['verslag', 'today'],
  tests: ['exams', 'grades'],
  exams: ['tests', 'today'],
  grades: ['tests', 'chat'],
  quiz: ['leerwerk', 'tests'],
  focus: ['today', 'quiz'],
  chat: ['resources', 'today'],
  subjects: ['grades', 'tasks'],
  resources: ['chat', 'tests'],
  calendar: ['today', 'timetable'],
};

function todayYMD() {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function hmToMinutes(hm = '15:30') {
  const [h, m] = hm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export default function App() {
  const [state, setState] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState('today');
  const [theme, setTheme] = useState(() => localStorage.getItem('planwerk_theme') || 'light');
  const [openGroups, setOpenGroups] = useState({ daily: true, work: true, exams: true, coach: false, settings: false });

  const [activeTimerTask, setActiveTimerTask] = useState(null);
  const [showAfterSchool, setShowAfterSchool] = useState(false);
  const [showEndOfDay, setShowEndOfDay] = useState(false);
  const [showCmd, setShowCmd] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('planwerk_theme', theme);
  }, [theme]);

  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCmd((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? '' : curr)), 4500);
  }

  function toggleTheme() {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (state) api.updateProfile({ theme: next }).catch(() => {});
      return next;
    });
  }

  function toggleGroup(id) {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function goToTab(tabId) {
    setActiveTab(tabId);
    const parentGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.id === tabId));
    if (parentGroup) setOpenGroups((prev) => ({ ...prev, [parentGroup.id]: true }));
  }

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .getState()
      .then((s) => {
        setState(s);
        if (s.profile?.theme) setTheme(s.profile.theme);
      })
      .catch(() => setStoredToken(null))
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!state || !state.onboarded) return;
    if (state.schedule?.todayVacation?.mode === 'full_rest') return;
    const now = new Date();
    const today = todayYMD();
    const dayOfWeek = now.getDay();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const schoolEndMin = hmToMinutes(state.profile?.schoolEndTime || '15:30');
    const eveningMin = hmToMinutes(state.profile?.eveningReviewTime || '20:00');

    if (dayOfWeek >= 1 && dayOfWeek <= 5 && nowMin >= schoolEndMin && nowMin < eveningMin && state.profile?.lastAfterSchoolCheckDate !== today) {
      setShowAfterSchool(true);
      return;
    }
    if (nowMin >= eveningMin && state.profile?.lastEndOfDayReviewDate !== today) {
      setShowEndOfDay(true);
    }
  }, [state?.onboarded, state?.user?.id]);

  function handleLogout() {
    setStoredToken(null);
    setState(null);
    setActiveTab('today');
  }

  async function handleDismissEndOfDay() {
    setShowEndOfDay(false);
    try {
      setState(await api.updateProfile({ lastEndOfDayReviewDate: todayYMD() }));
    } catch {}
  }

  if (booting) return <div className="auth-page"><div style={{ fontSize: 14, color: 'var(--ink-muted)' }}>PlanWerk laden...</div></div>;
  if (!state) return <AuthScreen onAuthenticated={(s) => setState(s)} />;
  if (!state.onboarded) return <OnboardingWizard initialState={state} onComplete={(s) => setState(s)} />;

  const openTaskCount = (state.tasks || []).filter((t) => t.status !== 'completed' && t.status !== 'skipped').length;
  const quickLinks = (CONTEXT_SHORTCUTS[activeTab] || ['today', 'tasks'])
    .map((id) => ALL_NAV.find((n) => n.id === id))
    .filter(Boolean);

  return (
    <>
      <header className="mobile-header">
        <div className="brand">
          <div className="brand-mark">P</div>
          <div className="brand-title">PlanWerk <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>V5</span></div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-ghost btn-icon" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button type="button" className="btn btn-ghost btn-icon" onClick={handleLogout}>
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand-bar">
            <div className="brand">
              <div className="brand-mark">P</div>
              <div>
                <div className="brand-title">PlanWerk <span style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>V5</span></div>
                <div className="brand-sub">AI Studie-OS</div>
              </div>
            </div>
            <button id="theme-toggle-btn" type="button" className="btn btn-ghost btn-icon" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>

          <button id="cmd-open-btn" type="button" className="cmd-trigger" onClick={() => setShowCmd(true)}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}><Search size={13} /> Snel zoeken...</span>
            <span className="kbd">⌘K</span>
          </button>

          {/* V5: Inklapbare Dropdown Zijbalk */}
          <nav className="nav-list" aria-label="Hoofdnavigatie">
            {NAV_GROUPS.map((group) => {
              const isOpen = openGroups[group.id];
              return (
                <div key={group.id}>
                  <button type="button" className="nav-group-btn" onClick={() => toggleGroup(group.id)}>
                    <span>{group.label}</span>
                    {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                  {isOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 4 }}>
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            id={`nav-${item.id}`}
                            type="button"
                            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                            onClick={() => goToTab(item.id)}
                          >
                            <Icon size={15} />
                            <span>{item.label}</span>
                            {item.id === 'tasks' && openTaskCount > 0 && <span className="nav-badge">{openTaskCount}</span>}
                            {item.id === 'tests' && (state.tests?.length || 0) > 0 && <span className="nav-badge">{state.tests.length}</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <div className="ai-pill">
              <span>Focus-Score</span>
              <strong>{state.analytics?.focusScore ?? 100}% • {state.profile?.concentrationMinutes || 30}m</strong>
            </div>
            <div className="user-row">
              <div className="user-meta">
                <div className="user-name">{state.user?.name}</div>
                <div className="user-email">{state.user?.email}</div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={handleLogout} title="Uitloggen">
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </aside>

        <main className="main-area">
          {/* V5: Contextuele Topbar met de 2 meest logische vervolg-pagina's */}
          <div className="context-topbar">
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Snel wisselen:
            </span>
            <div className="context-links">
              {quickLinks.map((lnk) => {
                const Icon = lnk.icon;
                return (
                  <button key={lnk.id} type="button" className="btn btn-secondary btn-sm" onClick={() => goToTab(lnk.id)}>
                    <Icon size={13} /> {lnk.label} <ArrowUpRight size={12} style={{ color: 'var(--ink-muted)' }} />
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === 'today' && (
            <DailyBriefing
              state={state}
              onStateChange={setState}
              onStartTask={(task) => setActiveTimerTask(task)}
              onOpenAfterSchool={() => setShowAfterSchool(true)}
              onOpenEndOfDay={() => setShowEndOfDay(true)}
              onToast={showToast}
            />
          )}
          {activeTab === 'tasks' && (
            <TaskList state={state} onStateChange={setState} onStartTask={(task) => setActiveTimerTask(task)} />
          )}
          {['maakwerk', 'leerwerk', 'presentatie', 'verslag', 'project'].includes(activeTab) && (
            <CategoryWorkView
              category={activeTab}
              state={state}
              onStateChange={setState}
              onStartTask={(task) => setActiveTimerTask(task)}
              onToast={showToast}
            />
          )}
          {activeTab === 'tests' && (
            <TestsManager
              state={state}
              onStateChange={setState}
              onStartSubjectStudy={(studyTask) => setActiveTimerTask(studyTask)}
              onToast={showToast}
            />
          )}
          {activeTab === 'grades' && <GradesManager state={state} onStateChange={setState} onToast={showToast} />}
          {activeTab === 'exams' && <ExamWeekPlanner state={state} onStateChange={setState} onToast={showToast} />}
          {activeTab === 'timetable' && <SchoolSchedule state={state} onStateChange={setState} onToast={showToast} />}
          {activeTab === 'quiz' && <StudyQuizCoach state={state} onStateChange={setState} onToast={showToast} />}
          {activeTab === 'focus' && <DistractionsFocus state={state} onStateChange={setState} onToast={showToast} />}
          {activeTab === 'chat' && <StudyChat state={state} />}
          {activeTab === 'subjects' && <SubjectsManager state={state} onStateChange={setState} />}
          {activeTab === 'resources' && <ResourcesManager state={state} onStateChange={setState} />}
          {activeTab === 'calendar' && <CalendarSports state={state} onStateChange={setState} onToast={showToast} />}
          {activeTab === 'account' && (
            <AccountSettings state={state} onStateChange={setState} onLogout={handleLogout} onToast={showToast} />
          )}
        </main>
      </div>

      <nav className="mobile-bottom-nav" aria-label="Mobiele navigatie">
        {ALL_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} type="button" className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`} onClick={() => goToTab(item.id)}>
              <Icon size={17} />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      <CommandPalette
        open={showCmd}
        theme={theme}
        onClose={() => setShowCmd(false)}
        onNavigate={(tab) => goToTab(tab)}
        onAction={(act) => {
          if (act === 'afterschool') setShowAfterSchool(true);
          else if (act === 'eod') setShowEndOfDay(true);
          else if (act === 'toggleTheme') toggleTheme();
        }}
      />

      {activeTimerTask && (
        <FocusTimerModal
          task={activeTimerTask}
          state={state}
          onStateChange={setState}
          onClose={() => setActiveTimerTask(null)}
          onCompleted={(nextState, learningLogs) => {
            setState(nextState);
            setActiveTimerTask(null);
            showToast(learningLogs?.length ? `AI bijgewerkt: ${learningLogs[0]}` : 'Sessie opgeslagen en planning vernieuwd!');
          }}
        />
      )}

      {showAfterSchool && (
        <AfterSchoolModal
          subjects={state.subjects || []}
          onClose={() => setShowAfterSchool(false)}
          onSaved={(nextState, msg) => {
            setState(nextState);
            setShowAfterSchool(false);
            showToast(msg);
          }}
        />
      )}

      {showEndOfDay && (
        <EndOfDayModal endOfDay={state.endOfDay} onClose={() => setShowEndOfDay(false)} onDismissToday={handleDismissEndOfDay} />
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </>
  );
}

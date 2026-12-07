import { useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  MessageSquare,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import AuthScreen from './components/AuthScreen';
import OnboardingWizard from './components/OnboardingWizard';
import DailyBriefing from './components/DailyBriefing';
import TaskList from './components/TaskList';
import StudyChat from './components/StudyChat';
import SubjectsManager from './components/SubjectsManager';
import ResourcesManager from './components/ResourcesManager';
import CalendarSports from './components/CalendarSports';
import FocusTimerModal from './components/FocusTimerModal';
import AfterSchoolModal from './components/AfterSchoolModal';
import EndOfDayModal from './components/EndOfDayModal';

const NAV_ITEMS = [
  { id: 'today', label: 'Vandaag', icon: LayoutDashboard },
  { id: 'tasks', label: 'Schoolwerk', icon: CheckSquare },
  { id: 'chat', label: 'Studiehulp', icon: MessageSquare },
  { id: 'subjects', label: 'Vakken', icon: BookOpen },
  { id: 'resources', label: 'Hulpmiddelen', icon: FolderOpen },
  { id: 'calendar', label: 'Sport & Agenda', icon: Calendar },
];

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

  const [activeTimerTask, setActiveTimerTask] = useState(null);
  const [showAfterSchool, setShowAfterSchool] = useState(false);
  const [showEndOfDay, setShowEndOfDay] = useState(false);
  const [toast, setToast] = useState('');

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 4500);
  }

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .getState()
      .then((s) => setState(s))
      .catch(() => setStoredToken(null))
      .finally(() => setBooting(false));
  }, []);

  // Automatische middag check-in ("Heb je nog huiswerk?") en avond-overzicht
  useEffect(() => {
    if (!state || !state.onboarded) return;
    const now = new Date();
    const today = todayYMD();
    const dayOfWeek = now.getDay(); // 0=zo, 6=za
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const schoolEndMin = hmToMinutes(state.profile?.schoolEndTime || '15:30');
    const eveningMin = hmToMinutes(state.profile?.eveningReviewTime || '20:00');

    // Doordeweeks na schooltijd en voor avondoverzicht -> vraag of er huiswerk is
    if (
      dayOfWeek >= 1 &&
      dayOfWeek <= 5 &&
      nowMin >= schoolEndMin &&
      nowMin < eveningMin &&
      state.profile?.lastAfterSchoolCheckDate !== today
    ) {
      setShowAfterSchool(true);
      return;
    }

    // Einde van de dag -> toon snel overzicht van tempo & voortgang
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
      const next = await api.updateProfile({ lastEndOfDayReviewDate: todayYMD() });
      setState(next);
    } catch {
      // ignore
    }
  }

  if (booting) {
    return (
      <div className="auth-page">
        <div style={{ fontSize: 14, color: 'var(--ink-muted)' }}>PlanWerk laden...</div>
      </div>
    );
  }

  if (!state) {
    return <AuthScreen onAuthenticated={(s) => setState(s)} />;
  }

  if (!state.onboarded) {
    return <OnboardingWizard initialState={state} onComplete={(s) => setState(s)} />;
  }

  const openTaskCount = (state.tasks || []).filter((t) => t.status !== 'completed').length;

  return (
    <>
      {/* Mobiele topbar */}
      <header className="mobile-header">
        <div className="brand" style={{ padding: 0 }}>
          <div className="brand-mark">P</div>
          <div className="brand-title">PlanWerk</div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
          <LogOut size={15} /> Uitloggen
        </button>
      </header>

      <div className="app-shell">
        {/* Desktop Sidebar */}
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">P</div>
            <div>
              <div className="brand-title">PlanWerk</div>
              <div className="brand-sub">AI Schoolwerkplanner</div>
            </div>
          </div>

          <nav className="nav-list" aria-label="Hoofdnavigatie">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  id={`nav-${item.id}`}
                  type="button"
                  className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                  {item.id === 'tasks' && openTaskCount > 0 && (
                    <span className="nav-badge">{openTaskCount}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <div className="ai-pill">
              <span>AI Concentratieprofiel</span>
              <strong>{state.profile?.concentrationMinutes || 30} min focusblok</strong>
            </div>

            <div className="user-row">
              <div className="user-meta">
                <div className="user-name">{state.user?.name}</div>
                <div className="user-email">{state.user?.email}</div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={handleLogout}
                title="Uitloggen"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </aside>

        {/* Hoofdscherm */}
        <main className="main-area">
          {activeTab === 'today' && (
            <DailyBriefing
              state={state}
              onStartTask={(task) => setActiveTimerTask(task)}
              onOpenAfterSchool={() => setShowAfterSchool(true)}
              onOpenEndOfDay={() => setShowEndOfDay(true)}
            />
          )}

          {activeTab === 'tasks' && (
            <TaskList
              state={state}
              onStateChange={setState}
              onStartTask={(task) => setActiveTimerTask(task)}
            />
          )}

          {activeTab === 'chat' && <StudyChat state={state} />}

          {activeTab === 'subjects' && (
            <SubjectsManager state={state} onStateChange={setState} />
          )}

          {activeTab === 'resources' && (
            <ResourcesManager state={state} onStateChange={setState} />
          )}

          {activeTab === 'calendar' && (
            <CalendarSports state={state} onStateChange={setState} onToast={showToast} />
          )}
        </main>
      </div>

      {/* Mobiele bottom nav */}
      <nav className="mobile-bottom-nav" aria-label="Mobiele navigatie">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={18} />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {activeTimerTask && (
        <FocusTimerModal
          task={activeTimerTask}
          profile={state.profile}
          onClose={() => setActiveTimerTask(null)}
          onCompleted={(nextState, learningLogs) => {
            setState(nextState);
            setActiveTimerTask(null);
            if (learningLogs?.length > 0) {
              showToast(`AI bijgewerkt: ${learningLogs[0]}`);
            } else {
              showToast('Sessie opgeslagen en planning vernieuwd!');
            }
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
        <EndOfDayModal
          endOfDay={state.endOfDay}
          onClose={() => setShowEndOfDay(false)}
          onDismissToday={handleDismissEndOfDay}
        />
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </>
  );
}

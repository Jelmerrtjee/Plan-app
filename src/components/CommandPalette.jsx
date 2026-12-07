import { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckSquare,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  Moon,
  ShieldAlert,
  Sparkles,
  Sun,
  Table,
} from 'lucide-react';

export default function CommandPalette({ open, theme, onClose, onNavigate, onAction }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const commands = [
    { id: 'nav-today', label: 'Ga naar Vandaag (AI Dagoverzicht)', icon: LayoutDashboard, run: () => onNavigate('today') },
    { id: 'nav-tasks', label: 'Ga naar Schoolwerk', icon: CheckSquare, run: () => onNavigate('tasks') },
    { id: 'nav-grades', label: 'Ga naar Cijfers & AI Reflectie', icon: Award, run: () => onNavigate('grades') },
    { id: 'nav-exams', label: 'Ga naar Toetsweek Planner', icon: GraduationCap, run: () => onNavigate('exams') },
    { id: 'nav-timetable', label: 'Ga naar Schoolrooster', icon: Table, run: () => onNavigate('timetable') },
    { id: 'nav-focus', label: 'Ga naar Focus, Afleidingen & Inzichten', icon: ShieldAlert, run: () => onNavigate('focus') },
    { id: 'nav-chat', label: 'Open Studiehulp Chat', icon: MessageSquare, run: () => onNavigate('chat') },
    { id: 'nav-subjects', label: 'Vakken aanpassen', icon: BookOpen, run: () => onNavigate('subjects') },
    { id: 'nav-resources', label: 'Hulpmiddelen & PDF\'s beheren', icon: FolderOpen, run: () => onNavigate('resources') },
    { id: 'nav-calendar', label: 'Sport, Vakanties & Eigen Tijden', icon: Calendar, run: () => onNavigate('calendar') },
    { id: 'act-afterschool', label: 'Start Na-school check-in ("Heb je nog huiswerk?")', icon: Sparkles, run: () => onAction('afterschool') },
    { id: 'act-eod', label: 'Open Einde-van-de-dag overzicht', icon: Sparkles, run: () => onAction('eod') },
    {
      id: 'act-theme',
      label: theme === 'dark' ? 'Schakel naar Lichte modus' : 'Schakel naar Donkere modus (Obsidian)',
      icon: theme === 'dark' ? Sun : Moon,
      run: () => onAction('toggleTheme'),
    },
  ];

  const q = query.trim().toLowerCase();
  const filtered = q ? commands.filter((c) => c.label.toLowerCase().includes(q)) : commands;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="cmd-palette" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="cmd-input"
          placeholder="Zoek een pagina of actie... (bijv. Toetsweek, Donkere modus, Rooster)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Enter' && filtered[0]) {
              filtered[0].run();
              onClose();
            }
          }}
        />
        <div className="cmd-list">
          {filtered.length === 0 ? (
            <div style={{ padding: 16, textAlign: 'center', fontSize: 13, color: 'var(--ink-muted)' }}>
              Geen resultaten gevonden.
            </div>
          ) : (
            filtered.map((cmd) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  className="cmd-item"
                  onClick={() => {
                    cmd.run();
                    onClose();
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Icon size={15} style={{ color: 'var(--ink-muted)' }} />
                    {cmd.label}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

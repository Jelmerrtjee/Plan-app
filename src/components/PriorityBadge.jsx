const LABELS = {
  high: 'Hoog',
  medium: 'Midden',
  low: 'Laag',
};

export default function PriorityBadge({ priority = 'medium' }) {
  const key = ['high', 'medium', 'low'].includes(priority) ? priority : 'medium';
  return (
    <span className={`prio-badge prio-${key}`}>
      <span className="prio-dot" />
      {LABELS[key]}
    </span>
  );
}

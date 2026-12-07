import { useState } from 'react';
import { Award, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../api';
import PriorityBadge from './PriorityBadge';

function todayYMD() {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export default function GradesManager({ state, onStateChange, onToast }) {
  const { subjects = [], grades = [], schedule } = state;
  const gradeInsights = schedule?.gradeInsights || { bySubject: {}, failingSubjects: [], overallAverage: null };

  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [title, setTitle] = useState('');
  const [grade, setGrade] = useState('6.5');
  const [weight, setWeight] = useState('2');
  const [date, setDate] = useState(todayYMD());
  const [whatWentWrong, setWhatWentWrong] = useState('');
  const [whatWentWell, setWhatWentWell] = useState('');
  const [whatCanBeBetter, setWhatCanBeBetter] = useState('');
  const [saving, setSaving] = useState(false);

  const numGrade = Number(String(grade).replace(',', '.'));
  const isFailing = Number.isFinite(numGrade) && numGrade < 5.5;

  async function handleAdd(e) {
    e.preventDefault();
    if (!Number.isFinite(numGrade) || numGrade < 1 || numGrade > 10) return;
    setSaving(true);
    try {
      const next = await api.addGrade({
        subjectId: subjectId || subjects[0]?.id,
        title: title.trim() || 'Toets',
        grade: numGrade,
        weight: Number(weight || 1),
        date,
        whatWentWrong: isFailing ? whatWentWrong : '',
        whatWentWell: !isFailing ? whatWentWell : '',
        whatCanBeBetter: !isFailing ? whatCanBeBetter : '',
      });
      onStateChange(next);
      setTitle('');
      setWhatWentWrong('');
      setWhatWentWell('');
      setWhatCanBeBetter('');
      onToast(
        isFailing
          ? 'Cijfer opgeslagen — AI heeft dit vak automatisch prioriteit Hoog gegeven!'
          : 'Cijfer & reflectie opgeslagen — AI neemt dit mee in je planning.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeGrade(id) {
    onStateChange(await api.deleteGrade(id));
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Cijfers & AI Reflectie</h1>
          <p className="page-subtitle">
            Vul cijfers met weging in. Onder een 5,5 verhoogt de AI automatisch de prioriteit van dat vak en gebruikt je reflectie als leerpunt.
          </p>
        </div>
        {gradeInsights.overallAverage !== null && (
          <div className="metric-box" style={{ padding: '10px 16px' }}>
            <div className="metric-label">Totaal gemiddelde</div>
            <div className="metric-value" style={{ fontSize: 20 }}>
              {gradeInsights.overallAverage.toFixed(1).replace('.', ',')}
            </div>
          </div>
        )}
      </div>

      {/* Overzicht per vak */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Award size={16} /> Gewogen gemiddelde per vak
          </h2>
          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            Vakken onder 5,5 krijgen automatisch AI-prioriteit Hoog
          </span>
        </div>

        <div className="grid-3">
          {subjects.map((sub) => {
            const info = gradeInsights.bySubject?.[sub.id];
            const avg = info?.average;
            const status = info?.status || 'none';
            return (
              <div
                key={sub.id}
                style={{
                  padding: '13px 15px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 14 }}>{sub.name}</strong>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18 }}>
                    {avg !== null && avg !== undefined ? avg.toFixed(1).replace('.', ',') : '—'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    {info?.count || 0} {info?.count === 1 ? 'cijfer' : 'cijfers'}
                  </span>
                  {status === 'failing' && <PriorityBadge priority="high" />}
                  {status === 'borderline' && <PriorityBadge priority="medium" />}
                  {status === 'strong' && <PriorityBadge priority="low" />}
                </div>
                {status === 'failing' && (
                  <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                    <Sparkles size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                    AI geeft dit vak extra tijd & voorrang
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* V4: AI "Wat moet ik halen?" Calculator */}
      <TargetGradeCalculator subjects={subjects} grades={grades} />

      {/* Nieuw cijfer + dynamische reflectie */}
      <form onSubmit={handleAdd} className="card stack-sm">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Nieuw cijfer invoeren</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10 }}>
          <div className="field">
            <label htmlFor="grd-sub">Vak</label>
            <select id="grd-sub" className="select" value={subjectId || subjects[0]?.id || ''} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="grd-title">Toets / Onderdeel</label>
            <input
              id="grd-title"
              className="input"
              placeholder="Bijv. Repetitie H4"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="grd-val">Cijfer (1,0 – 10,0)</label>
            <input
              id="grd-val"
              type="number"
              step="0.1"
              min="1"
              max="10"
              className="input"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="grd-weight">Weging (×)</label>
            <input
              id="grd-weight"
              type="number"
              step="0.5"
              min="0.5"
              max="10"
              className="input"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="grd-date">Datum</label>
            <input id="grd-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>

        {/* Dynamische reflectie op basis van < 5.5 of >= 5.5 */}
        {isFailing ? (
          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
            className="field"
          >
            <label htmlFor="grd-wrong" style={{ color: 'var(--ink)', fontWeight: 600 }}>
              Onder een 5,5 — Wat ging er fout?
            </label>
            <textarea
              id="grd-wrong"
              className="textarea"
              placeholder="Bijv. Te laat begonnen, formules door elkaar gehaald, te weinig geoefend met oude toetsen..."
              value={whatWentWrong}
              onChange={(e) => setWhatWentWrong(e.target.value)}
              required
            />
          </div>
        ) : (
          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
            className="grid-2"
          >
            <div className="field">
              <label htmlFor="grd-well" style={{ color: 'var(--ink)', fontWeight: 600 }}>
                5,5 of hoger — Wat ging er goed?
              </label>
              <textarea
                id="grd-well"
                className="textarea"
                placeholder="Bijv. Op tijd begonnen, samenvatting hielp goed, oefenopgaven gemaakt..."
                value={whatWentWell}
                onChange={(e) => setWhatWentWell(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="grd-better" style={{ color: 'var(--ink)', fontWeight: 600 }}>
                Wat kan er de volgende keer nog beter?
              </label>
              <textarea
                id="grd-better"
                className="textarea"
                placeholder="Bijv. Meer aandacht voor inzichtvragen, rustiger lezen..."
                value={whatCanBeBetter}
                onChange={(e) => setWhatCanBeBetter(e.target.value)}
              />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button id="grd-add-btn" type="submit" className="btn btn-primary" disabled={saving}>
            <Plus size={15} /> {saving ? 'Opslaan...' : 'Cijfer opslaan & AI bijwerken'}
          </button>
        </div>
      </form>

      {/* Cijferlijst met reflecties */}
      <div className="stack-sm">
        {grades.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 28 }}>
            Nog geen cijfers ingevuld. Voeg je eerste cijfer toe zodat de AI direct kan meesturen op je resultaten!
          </div>
        ) : (
          grades.map((g) => (
            <div key={g.id} className="task-row" style={{ alignItems: 'flex-start' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: 16 }}>
                    {Number(g.grade).toFixed(1).replace('.', ',')}
                  </strong>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{g.subjectName}</span>
                  <span>— {g.title}</span>
                  <span className="tag">Weging {g.weight}×</span>
                  <span className="tag">{g.date}</span>
                  <PriorityBadge priority={g.grade < 5.5 ? 'high' : g.grade < 6.5 ? 'medium' : 'low'} />
                </div>
                {g.whatWentWrong && (
                  <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 6 }}>
                    <strong>Wat ging fout:</strong> {g.whatWentWrong}
                  </div>
                )}
                {g.whatWentWell && (
                  <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 6 }}>
                    <strong>Wat ging goed:</strong> {g.whatWentWell}
                  </div>
                )}
                {g.whatCanBeBetter && (
                  <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 3 }}>
                    <strong>Wat kan beter:</strong> {g.whatCanBeBetter}
                  </div>
                )}
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeGrade(g.id)}>
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function TargetGradeCalculator({ subjects, grades }) {
  const [subId, setSubId] = useState(subjects[0]?.id || '');
  const [target, setTarget] = useState('5.5');
  const [nextWeight, setNextWeight] = useState('2');

  const activeSub = subjects.find((s) => s.id === subId) || subjects[0];
  const subGrades = grades.filter((g) => g.subjectId === (activeSub?.id || ''));
  let wSum = 0;
  let wTotal = 0;
  for (const g of subGrades) {
    const w = Math.max(0.5, Number(g.weight || 1));
    wSum += Number(g.grade || 0) * w;
    wTotal += w;
  }
  const nw = Math.max(0.5, Number(nextWeight || 1));
  const tgt = Number(String(target).replace(',', '.')) || 5.5;
  const needed = (tgt * (wTotal + nw) - wSum) / nw;
  const neededText = needed <= 1 ? '1,0 (al veilig!)' : needed > 10 ? `${needed.toFixed(1).replace('.', ',')} (niet haalbaar in 1 toets)` : needed.toFixed(1).replace('.', ',');

  return (
    <section className="card stack-sm" style={{ background: 'var(--surface-subtle)' }}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>
        <Sparkles size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
        AI Cijfer-Calculator — Wat moet ik halen?
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, alignItems: 'end' }}>
        <div className="field">
          <label>Vak</label>
          <select className="select" value={activeSub?.id || ''} onChange={(e) => setSubId(e.target.value)}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Gewenst gemiddelde</label>
          <input type="number" step="0.1" min="1" max="10" className="input" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <div className="field">
          <label>Weging volgende toets</label>
          <input type="number" step="0.5" min="0.5" max="10" className="input" value={nextWeight} onChange={(e) => setNextWeight(e.target.value)} />
        </div>
        <div style={{ padding: '9px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>Minimaal halen voor {activeSub?.name}</div>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{neededText}</div>
        </div>
      </div>
    </section>
  );
}

import { useState } from 'react';
import { Brain, Check, Plus, RotateCw, Trash2 } from 'lucide-react';
import { api } from '../api';

export default function StudyQuizCoach({ state, onStateChange, onToast }) {
  const { subjects = [], flashcards = [] } = state;
  const [filterSub, setFilterSub] = useState('all');
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');

  // Actieve overhoor-modus
  const [quizIndex, setQuizIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const filtered = flashcards
    .filter((c) => filterSub === 'all' || c.subjectId === filterSub)
    .sort((a, b) => (a.box || 1) - (b.box || 1)); // Laagste Leitner-box eerst!

  const currentCard = filtered[quizIndex % Math.max(1, filtered.length)] || null;
  const masteredCount = flashcards.filter((c) => (c.box || 1) >= 4).length;

  async function handleAdd(e) {
    e.preventDefault();
    if (!question.trim() || !answer.trim()) return;
    const next = await api.addFlashcard({
      subjectId: subjectId || subjects[0]?.id,
      question: question.trim(),
      answer: answer.trim(),
    });
    onStateChange(next);
    setQuestion('');
    setAnswer('');
    onToast('Overhoorkaart toegevoegd aan jouw AI Leitner-systeem.');
  }

  async function rateCard(rating) {
    if (!currentCard) return;
    const next = await api.reviewFlashcard(currentCard.id, rating);
    onStateChange(next);
    setFlipped(false);
    setQuizIndex((i) => i + 1);
  }

  async function removeCard(id) {
    onStateChange(await api.deleteFlashcard(id));
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>AI Overhoor-Coach</h1>
          <p className="page-subtitle">
            Oefen actief met het Leitner Spaced-Repetition algoritme: kaarten die je lastig vindt komen automatisch vaker terug.
          </p>
        </div>
        <div className="metric-box" style={{ padding: '10px 16px' }}>
          <div className="metric-label">Beheerst</div>
          <div className="metric-value" style={{ fontSize: 19 }}>
            {masteredCount} / {flashcards.length}
          </div>
        </div>
      </div>

      {/* Vak filter */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="chip-btn"
          style={filterSub === 'all' ? { background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' } : undefined}
          onClick={() => { setFilterSub('all'); setQuizIndex(0); setFlipped(false); }}
        >
          Alle vakken ({flashcards.length})
        </button>
        {subjects.map((s) => (
          <button
            key={s.id}
            type="button"
            className="chip-btn"
            style={filterSub === s.id ? { background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' } : undefined}
            onClick={() => { setFilterSub(s.id); setQuizIndex(0); setFlipped(false); }}
          >
            {s.name}
          </button>
        ))}
      </div>

      {/* Interactieve Overhoorkaart */}
      {currentCard ? (
        <section className="card" style={{ padding: 28, textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 14 }}>
            <span className="tag">{currentCard.subjectName}</span>
            <span className="tag">Leitner Box {currentCard.box || 1}/5</span>
          </div>

          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 18, maxWidth: 620, margin: '0 auto 18px' }}>
            {currentCard.question}
          </div>

          {!flipped ? (
            <button type="button" className="btn btn-primary" onClick={() => setFlipped(true)}>
              <RotateCw size={14} /> Toon antwoord
            </button>
          ) : (
            <div className="stack-sm" style={{ maxWidth: 560, margin: '0 auto' }}>
              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                  fontSize: 15,
                  fontWeight: 500,
                }}
              >
                {currentCard.answer}
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>Hoe goed wist je dit?</div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => rateCard('again')}>
                  Wist ik niet (terug naar Box 1)
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => rateCard('hard')}>
                  Twijfel (blijf in Box {currentCard.box || 1})
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => rateCard('easy')}>
                  <Check size={14} /> Makkelijk (Box +1)
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="card" style={{ textAlign: 'center', padding: 30, color: 'var(--ink-muted)' }}>
          <Brain size={24} style={{ marginBottom: 8 }} />
          <div>Nog geen overhoorkaarten in deze selectie. Maak er hieronder eentje aan!</div>
        </div>
      )}

      {/* Nieuwe kaart toevoegen */}
      <form onSubmit={handleAdd} className="card stack-sm">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Nieuwe overhoorkaart toevoegen</div>
        <div className="grid-3">
          <div className="field">
            <label>Vak</label>
            <select className="select" value={subjectId || subjects[0]?.id || ''} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Vraag / Begrip</label>
            <input className="input" placeholder="Bijv. Wat is de formule voor kracht?" value={question} onChange={(e) => setQuestion(e.target.value)} required />
          </div>
          <div className="field">
            <label>Antwoord / Uitleg</label>
            <input className="input" placeholder="Bijv. F = m × a (Newton)" value={answer} onChange={(e) => setAnswer(e.target.value)} required />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Kaart toevoegen
          </button>
        </div>
      </form>

      {/* Overzicht alle kaarten */}
      {filtered.length > 0 && (
        <div className="stack-sm">
          {filtered.map((c) => (
            <div key={c.id} className="task-row" style={{ padding: '10px 14px' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{c.question}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  {c.answer} • {c.subjectName} • Box {c.box || 1}/5
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeCard(c.id)}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useRef, useState } from 'react';
import { BookOpen, ExternalLink, FileText, Globe, Send, Sparkles } from 'lucide-react';
import { api } from '../api';

function formatMessageText(text) {
  // Simpele bold formatting (**tekst**) voor nette weergave
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function StudyChat({ state }) {
  const { subjects, profile } = state;
  const firstSub = subjects[0]?.name || 'Natuurkunde';
  const secondSub = subjects[1]?.name || 'Wiskunde';

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: `Hoi ${profile?.name || ''}! Ik ben jouw gratis AI Studiehulp. Zeg bijvoorbeeld "Ik snap ${firstSub} niet" of "Wat moet ik vandaag doen?", dan zoek ik direct de juiste PDF's, websites en tips uit jouw opgeslagen hulpmiddelen erbij.`,
      resources: [],
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  const suggestions = [
    `Ik snap ${firstSub} niet`,
    `Welke hulpmiddelen heb ik voor ${secondSub}?`,
    'Wat moet ik vandaag sowieso doen?',
    'Hoe gaat mijn tempo en concentratie?',
  ];

  async function send(textToSend) {
    const clean = (textToSend ?? input).trim();
    if (!clean || loading) return;
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    setLoading(true);
    try {
      const res = await api.sendChat(clean);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.reply, resources: res.resources || [] },
      ]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Fout bij ophalen antwoord: ${err.message}`, resources: [] },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="stack">
      <div className="page-header" style={{ marginBottom: 8 }}>
        <div>
          <h1>Studiehulp Chat</h1>
          <p className="page-subtitle">
            Vraag hulp bij een vak of onderwerp — de AI koppelt je direct aan jouw eigen PDF&apos;s en websites.
          </p>
        </div>
      </div>

      <div className="chat-container">
        <div className="chat-messages">
          {messages.map((msg, idx) => (
            <div key={idx} className={`chat-bubble ${msg.role}`}>
              {msg.role === 'assistant' && (
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'var(--ink-muted)',
                    marginBottom: 4,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Sparkles size={11} /> PlanWerk AI
                </div>
              )}
              <div>{formatMessageText(msg.text)}</div>

              {msg.resources && msg.resources.length > 0 && (
                <div className="chat-resources">
                  {msg.resources.map((res) => {
                    const href = res.url
                      ? res.url.startsWith('/') || res.url.startsWith('http')
                        ? res.url
                        : `https://${res.url}`
                      : null;
                    const Icon =
                      res.type === 'pdf' ? FileText : res.type === 'note' || res.type === 'book' ? BookOpen : Globe;

                    return href ? (
                      <a
                        key={res.id}
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="chat-resource-link"
                      >
                        <Icon size={14} />
                        <span>{res.title}</span>
                        <ExternalLink size={12} style={{ color: 'var(--ink-muted)' }} />
                      </a>
                    ) : (
                      <span key={res.id} className="chat-resource-link">
                        <Icon size={14} />
                        <span>{res.title}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <div className="chat-suggestions">
          {suggestions.map((s) => (
            <button key={s} type="button" className="chip-btn" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>

        <form
          className="chat-input-bar"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            id="chat-input"
            className="input"
            placeholder="Typ bijv. 'Ik snap Natuurkunde niet'..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button id="chat-send-btn" type="submit" className="btn btn-primary" disabled={loading || !input.trim()}>
            <Send size={15} /> Stuur
          </button>
        </form>
      </div>
    </div>
  );
}

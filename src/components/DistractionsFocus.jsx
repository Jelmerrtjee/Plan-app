import { useEffect, useRef, useState } from 'react';
import { Flame, Plus, ShieldAlert, StickyNote, Trash2, Volume2, VolumeX } from 'lucide-react';
import { api } from '../api';

/**
 * Ingebouwde 100% gratis Ambient Focus Soundscape (Web Audio API):
 * - Bruine ruis (diepe rustige ruis tegen afleiding)
 * - Zachte regen (gefilterde roze ruis)
 * - 40Hz Focus Binaural (subtiele concentratietoon)
 */
function createSoundscape(type) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const gain = ctx.createGain();
  gain.gain.value = 0.08;
  gain.connect(ctx.destination);

  if (type === 'binaural') {
    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();
    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    oscL.frequency.value = 200;
    oscR.frequency.value = 240; // 40Hz gamma focus beat
    panL.pan.value = -0.8;
    panR.pan.value = 0.8;
    gain.gain.value = 0.04;
    oscL.connect(panL).connect(gain);
    oscR.connect(panR).connect(gain);
    oscL.start();
    oscR.start();
    return () => {
      oscL.stop();
      oscR.stop();
      ctx.close();
    };
  }

  const bufferSize = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    if (type === 'brown') {
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.2;
    } else {
      // zachte regen / pink-like
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
      data[i] *= 1.8;
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = type === 'brown' ? 420 : 1200;
  source.connect(filter).connect(gain);
  source.start();
  return () => {
    source.stop();
    ctx.close();
  };
}

export default function DistractionsFocus({ state, onStateChange, onToast }) {
  const { distractions = [], scratchpadNotes = [], analytics = {} } = state;

  const [name, setName] = useState('');
  const [fix, setFix] = useState('');
  const [noteText, setNoteText] = useState('');
  const [activeSound, setActiveSound] = useState(null);
  const stopAudioRef = useRef(null);

  useEffect(() => {
    return () => {
      if (stopAudioRef.current) stopAudioRef.current();
    };
  }, []);

  function toggleSound(type) {
    if (stopAudioRef.current) {
      stopAudioRef.current();
      stopAudioRef.current = null;
    }
    if (activeSound === type) {
      setActiveSound(null);
      return;
    }
    stopAudioRef.current = createSoundscape(type);
    setActiveSound(type);
  }

  async function addDistraction(e) {
    e.preventDefault();
    if (!name.trim()) return;
    const next = await api.addDistraction({ name: name.trim(), fix: fix.trim() });
    onStateChange(next);
    setName('');
    setFix('');
    onToast('Afleidingspunt toegevoegd aan jouw Focus-Schild.');
  }

  async function logHit(id) {
    const next = await api.logDistraction(id);
    onStateChange(next);
    onToast('Afleiding gelogd — de AI verwerkt dit in je Focus-Score.');
  }

  async function removeDistraction(id) {
    const next = await api.deleteDistraction(id);
    onStateChange(next);
  }

  async function addNote(e) {
    e.preventDefault();
    if (!noteText.trim()) return;
    const next = await api.addScratchpadNote(noteText.trim());
    onStateChange(next);
    setNoteText('');
  }

  async function removeNote(id) {
    const next = await api.deleteScratchpadNote(id);
    onStateChange(next);
  }

  const maxBar = Math.max(30, ...(analytics.last7Days || []).map((d) => d.minutes));

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Focus, Afleidingen & Inzichten</h1>
          <p className="page-subtitle">
            Breng precies in kaart wat jou afleidt, zet rustgevende Focus-geluiden aan en bekijk je studie-streak en weekgrafiek.
          </p>
        </div>
      </div>

      {/* Top Metrics */}
      <div className="metrics-row">
        <div className="metric-box">
          <div className="metric-label">Studie-streak</div>
          <div className="metric-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Flame size={20} /> {analytics.streak || 0} dgn
          </div>
          <div className="metric-sub">Opeenvolgende studiedagen</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Focus-Score</div>
          <div className="metric-value">{analytics.focusScore ?? 100}%</div>
          <div className="metric-sub">{analytics.totalDistractions || 0}× afgeleid totaal</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Totaal geleerd</div>
          <div className="metric-value">{analytics.totalStudyMinutesAllTime || 0} min</div>
          <div className="metric-sub">{analytics.totalSessions || 0} afgeronde sessies</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Concentratieblok</div>
          <div className="metric-value">{state.profile?.concentrationMinutes || 30} min</div>
          <div className="metric-sub">Geleerd door AI</div>
        </div>
      </div>

      {/* Weekgrafiek + Ambient Focus Soundscape */}
      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Laatste 7 dagen (minuten)</h2>
          </div>
          <div className="bar-chart">
            {(analytics.last7Days || []).map((day) => (
              <div key={day.date} className="bar-col" title={`${day.date}: ${day.minutes} min`}>
                <span style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
                  {day.minutes > 0 ? `${day.minutes}m` : ''}
                </span>
                <div
                  className="bar-fill"
                  style={{ height: `${Math.max(4, Math.round((day.minutes / maxBar) * 100))}%` }}
                />
                <span className="bar-label">{day.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card stack-sm">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <h2 className="card-title">
              {activeSound ? <Volume2 size={16} /> : <VolumeX size={16} />} Focus Soundscapes
            </h2>
            <span className="tag">100% gratis ingebouwd</span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
            Filter omgevingsgeluid en prikkels weg tijdens het leren met live gegenereerd focusgeluid.
          </p>
          <div className="stack-sm" style={{ marginTop: 6 }}>
            {[
              { id: 'brown', label: 'Bruine ruis (Diepe focus)', sub: 'Warm, laag geluid tegen gepraat' },
              { id: 'rain', label: 'Zachte regen', sub: 'Rustig achtergrondgeluid' },
              { id: 'binaural', label: '40Hz Focus Binaural', sub: 'Subtiele gamma-concentratietoon (koptelefoon)' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                className={`task-row`}
                style={{
                  cursor: 'pointer',
                  textAlign: 'left',
                  borderColor: activeSound === s.id ? 'var(--ink)' : undefined,
                  background: activeSound === s.id ? 'var(--surface-subtle)' : undefined,
                }}
                onClick={() => toggleSound(s.id)}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{s.label}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{s.sub}</div>
                </div>
                <span className="tag">{activeSound === s.id ? 'Speelt' : 'Start'}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Afleidingspunten beheren */}
      <section className="card stack-sm">
        <div className="card-header" style={{ marginBottom: 4 }}>
          <h2 className="card-title">
            <ShieldAlert size={16} /> Mijn Afleidingspunten & Tegenmaatregelen
          </h2>
        </div>
        <p style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
          Geef alles op wat jou afleidt (apps, telefoon, lawaai, gamen). Tijdens het leren kun je ze met 1 klik loggen zodat de AI jouw grootste stoorzenders laat zien.
        </p>

        <form onSubmit={addDistraction} style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr auto', gap: 10 }}>
          <input
            id="dis-name"
            className="input"
            placeholder="Wat leidt je af? (bijv. PlayStation / Instagram)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            id="dis-fix"
            className="input"
            placeholder="Tegenmaatregel (bijv. Controller in kast leggen)"
            value={fix}
            onChange={(e) => setFix(e.target.value)}
          />
          <button id="dis-add-btn" type="submit" className="btn btn-primary btn-sm">
            <Plus size={14} /> Toevoegen
          </button>
        </form>

        <div className="stack-sm" style={{ marginTop: 6 }}>
          {distractions.map((d) => (
            <div key={d.id} className="task-row">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14 }}>{d.name}</strong>
                  <span className="tag">{d.hits || 0}× afgeleid</span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                  Tegenmaatregel: {d.fix}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => logHit(d.id)}>
                  +1 Afgeleid
                </button>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeDistraction(d.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Brain Dump / Snel-notities */}
      <section className="card stack-sm">
        <h2 className="card-title">
          <StickyNote size={16} /> Brain Dump (Gedachten parkeren tijdens leren)
        </h2>
        <form onSubmit={addNote} style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            placeholder="Schiet je iets te binnen? Parkeer het hier zodat je gefocust blijft..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
          />
          <button type="submit" className="btn btn-secondary btn-sm">Bewaar</button>
        </form>
        {scratchpadNotes.length > 0 && (
          <div className="stack-sm">
            {scratchpadNotes.map((n) => (
              <div key={n.id} className="task-row" style={{ padding: '8px 12px' }}>
                <span style={{ fontSize: 13.5 }}>{n.text}</span>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeNote(n.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

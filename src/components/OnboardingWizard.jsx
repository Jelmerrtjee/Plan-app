import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus, Trash2, Upload } from 'lucide-react';
import { api } from '../api';

const DAYS = [
  { id: 1, label: 'Ma' },
  { id: 2, label: 'Di' },
  { id: 3, label: 'Wo' },
  { id: 4, label: 'Do' },
  { id: 5, label: 'Vr' },
  { id: 6, label: 'Za' },
  { id: 0, label: 'Zo' },
];

export default function OnboardingWizard({ initialState, onComplete }) {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Stap 1: Tijden & AI-concentratieprofiel
  const [profile, setProfile] = useState({
    name: initialState.profile?.name || '',
    schoolEndTime: initialState.profile?.schoolEndTime || '15:30',
    studyEndTime: initialState.profile?.studyEndTime || '21:30',
    eveningReviewTime: initialState.profile?.eveningReviewTime || '20:00',
    concentrationMinutes: initialState.profile?.concentrationMinutes || 30,
    breakShortMinutes: initialState.profile?.breakShortMinutes || 5,
    breakLongMinutes: initialState.profile?.breakLongMinutes || 15,
    sportBufferMinutes: initialState.profile?.sportBufferMinutes || 30,
  });

  // Stap 2: Vakken + standaard moeilijkheid & grootte
  const [subjects, setSubjects] = useState(initialState.subjects || []);
  const [newSubjectName, setNewSubjectName] = useState('');

  // Stap 3: Sport & Google Agenda
  const [googleIcsUrl, setGoogleIcsUrl] = useState('');
  const [sports, setSports] = useState([]);
  const [sportTitle, setSportTitle] = useState('');
  const [sportDays, setSportDays] = useState([2, 4]);
  const [sportStart, setSportStart] = useState('18:30');
  const [sportEnd, setSportEnd] = useState('20:00');

  // Stap 4: Hulpmiddelen (Websites, PDF's, aantekeningen)
  const [resources, setResources] = useState([]);
  const [resSubjectId, setResSubjectId] = useState(initialState.subjects?.[0]?.id || '');
  const [resTitle, setResTitle] = useState('');
  const [resType, setResType] = useState('website');
  const [resUrl, setResUrl] = useState('');
  const [resTags, setResTags] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);

  function addSubject() {
    const clean = newSubjectName.trim();
    if (!clean) return;
    const id = `sub-${Date.now()}`;
    setSubjects((prev) => [
      ...prev,
      { id, name: clean, defaultDifficulty: 3, defaultSize: 'medium', speedMultiplier: 1.0 },
    ]);
    if (!resSubjectId) setResSubjectId(id);
    setNewSubjectName('');
  }

  function updateSub(id, patch) {
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function removeSub(id) {
    setSubjects((prev) => prev.filter((s) => s.id !== id));
  }

  function toggleSportDay(dayId) {
    setSportDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  }

  function addSport() {
    if (!sportTitle.trim() || sportDays.length === 0) return;
    setSports((prev) => [
      ...prev,
      {
        id: `sp-${Date.now()}`,
        title: sportTitle.trim(),
        daysOfWeek: [...sportDays].sort(),
        startTime: sportStart,
        endTime: sportEnd,
        isSport: true,
      },
    ]);
    setSportTitle('');
  }

  function addResourceLink() {
    if (!resTitle.trim()) return;
    setResources((prev) => [
      ...prev,
      {
        id: `res-${Date.now()}`,
        subjectId: resSubjectId || subjects[0]?.id || '',
        title: resTitle.trim(),
        type: resType,
        url: resUrl.trim(),
        tags: resTags.trim(),
      },
    ]);
    setResTitle('');
    setResUrl('');
    setResTags('');
  }

  async function handlePdfUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPdf(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('subjectId', resSubjectId || subjects[0]?.id || '');
      fd.append('title', resTitle.trim() || file.name.replace(/\.pdf$/i, ''));
      fd.append('tags', resTags.trim());
      const state = await api.uploadResourcePdf(fd);
      const newest = state.resources[0];
      if (newest) {
        setResources((prev) => [newest, ...prev]);
      }
      setResTitle('');
      setResTags('');
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingPdf(false);
      e.target.value = '';
    }
  }

  async function finishOnboarding() {
    setSaving(true);
    setError('');
    try {
      const updatedState = await api.completeOnboarding({
        profile,
        subjects,
        manualEvents: sports,
        googleIcsUrl,
        resources,
      });
      onComplete(updatedState);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="onboarding-page">
      <div className="onboarding-card">
        <div className="step-bar">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className={`step-seg ${step >= n ? 'active' : ''}`} />
          ))}
        </div>

        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)', marginBottom: 6 }}>
          STAP {step} VAN 4 — AI-MODEL INSTELLEN
        </div>

        {error && (
          <div className="error-box" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="stack">
            <div>
              <h1 style={{ fontSize: 22 }}>Jouw ritme & concentratie</h1>
              <p className="page-subtitle">
                Ons eigen AI-model gebruikt deze startwaarden voor je planning en pauzes, en leert daarna automatisch mee met jouw echte tempo.
              </p>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="ob-school-end">Hoe laat ben je meestal uit school?</label>
                <input
                  id="ob-school-end"
                  type="time"
                  className="input"
                  value={profile.schoolEndTime}
                  onChange={(e) => setProfile({ ...profile, schoolEndTime: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-study-end">Tot hoe laat wil je maximaal leren?</label>
                <input
                  id="ob-study-end"
                  type="time"
                  className="input"
                  value={profile.studyEndTime}
                  onChange={(e) => setProfile({ ...profile, studyEndTime: e.target.value })}
                />
              </div>
            </div>

            <div className="grid-3">
              <div className="field">
                <label htmlFor="ob-conc">Concentratie (min)</label>
                <input
                  id="ob-conc"
                  type="number"
                  min={15}
                  max={60}
                  className="input"
                  value={profile.concentrationMinutes}
                  onChange={(e) =>
                    setProfile({ ...profile, concentrationMinutes: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="ob-short-break">Korte pauze (min)</label>
                <input
                  id="ob-short-break"
                  type="number"
                  min={3}
                  max={15}
                  className="input"
                  value={profile.breakShortMinutes}
                  onChange={(e) =>
                    setProfile({ ...profile, breakShortMinutes: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="ob-long-break">Lange pauze (min)</label>
                <input
                  id="ob-long-break"
                  type="number"
                  min={10}
                  max={30}
                  className="input"
                  value={profile.breakLongMinutes}
                  onChange={(e) =>
                    setProfile({ ...profile, breakLongMinutes: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="stack">
            <div>
              <h1 style={{ fontSize: 22 }}>Jouw vakken, moeilijkheid & grootte</h1>
              <p className="page-subtitle">
                Geef per vak aan hoe moeilijk je het vindt (1 = makkelijk, 5 = lastig) en hoe groot het huiswerk meestal is. Je kunt dit later altijd aanpassen.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="ob-new-subject"
                className="input"
                placeholder="Nieuw vak toevoegen (bijv. Scheikunde, Frans...)"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSubject())}
              />
              <button type="button" className="btn btn-secondary" onClick={addSubject}>
                <Plus size={16} /> Toevoegen
              </button>
            </div>

            <div className="stack-sm" style={{ maxHeight: 320, overflowY: 'auto', paddingRight: 4 }}>
              {subjects.map((sub) => (
                <div
                  key={sub.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 120px 125px 34px',
                    gap: 8,
                    alignItems: 'center',
                    padding: '10px 12px',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <input
                    className="input"
                    style={{ padding: '6px 9px' }}
                    value={sub.name}
                    onChange={(e) => updateSub(sub.id, { name: e.target.value })}
                  />
                  <select
                    className="select"
                    style={{ padding: '6px 8px' }}
                    value={sub.defaultDifficulty}
                    onChange={(e) =>
                      updateSub(sub.id, { defaultDifficulty: Number(e.target.value) })
                    }
                  >
                    <option value={1}>Moeilijkh. 1/5</option>
                    <option value={2}>Moeilijkh. 2/5</option>
                    <option value={3}>Moeilijkh. 3/5</option>
                    <option value={4}>Moeilijkh. 4/5</option>
                    <option value={5}>Moeilijkh. 5/5</option>
                  </select>
                  <select
                    className="select"
                    style={{ padding: '6px 8px' }}
                    value={sub.defaultSize}
                    onChange={(e) => updateSub(sub.id, { defaultSize: e.target.value })}
                  >
                    <option value="small">Klein (~20m)</option>
                    <option value="medium">Normaal (~40m)</option>
                    <option value="large">Groot (~75m)</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => removeSub(sub.id)}
                    title="Verwijder vak"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="stack">
            <div>
              <h1 style={{ fontSize: 22 }}>Sport & Google Agenda</h1>
              <p className="page-subtitle">
                De AI plant nooit huiswerk tijdens je sport (inclusief reistijd/douchen). Koppel je Google Agenda of voeg je vaste sportdagen toe.
              </p>
            </div>

            <div className="field">
              <label htmlFor="ob-ics">Google Agenda iCal-link (.ics) — optioneel</label>
              <input
                id="ob-ics"
                className="input"
                placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                value={googleIcsUrl}
                onChange={(e) => setGoogleIcsUrl(e.target.value)}
              />
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                Vind je gratis in Google Agenda → Instellingen → Agenda integreren → Geheim adres in iCal-indeling.
              </span>
            </div>

            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: 14,
              }}
              className="stack-sm"
            >
              <div style={{ fontWeight: 600, fontSize: 14 }}>Vaste sportmomenten toevoegen</div>
              <div className="grid-3">
                <input
                  className="input"
                  placeholder="Bijv. Voetbaltraining"
                  value={sportTitle}
                  onChange={(e) => setSportTitle(e.target.value)}
                />
                <input
                  type="time"
                  className="input"
                  value={sportStart}
                  onChange={(e) => setSportStart(e.target.value)}
                />
                <input
                  type="time"
                  className="input"
                  value={sportEnd}
                  onChange={(e) => setSportEnd(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className="day-pills">
                  {DAYS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={`day-pill ${sportDays.includes(d.id) ? 'selected' : ''}`}
                      onClick={() => toggleSportDay(d.id)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addSport}>
                  <Plus size={14} /> Sport toevoegen
                </button>
              </div>
            </div>

            {sports.length > 0 && (
              <div className="stack-sm">
                {sports.map((sp) => (
                  <div key={sp.id} className="task-row" style={{ padding: '9px 12px' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{sp.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {sp.daysOfWeek.map((d) => DAYS.find((x) => x.id === d)?.label).join(', ')} • {sp.startTime}–{sp.endTime}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => setSports((prev) => prev.filter((x) => x.id !== sp.id))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="stack">
            <div>
              <h1 style={{ fontSize: 22 }}>Hulpmiddelen voor de AI Studiehulp</h1>
              <p className="page-subtitle">
                Voeg je handigste websites of PDF-samenvattingen per vak toe. Als je later in de chat zegt <em>"Ik snap Natuurkunde niet"</em>, geeft de AI direct jouw PDF en website terug.
              </p>
            </div>

            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: 14,
              }}
              className="stack-sm"
            >
              <div className="grid-2">
                <div className="field">
                  <label>Vak</label>
                  <select
                    className="select"
                    value={resSubjectId || subjects[0]?.id || ''}
                    onChange={(e) => setResSubjectId(e.target.value)}
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Type</label>
                  <select
                    className="select"
                    value={resType}
                    onChange={(e) => setResType(e.target.value)}
                  >
                    <option value="website">Website / Uitlegsite</option>
                    <option value="video">YouTube / Video</option>
                    <option value="pdf">PDF Link</option>
                    <option value="note">Boek / Aantekening</option>
                  </select>
                </div>
              </div>

              <div className="grid-2">
                <input
                  className="input"
                  placeholder="Titel (bijv. NatuurkundeUitgelegd of Formuleblad)"
                  value={resTitle}
                  onChange={(e) => setResTitle(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="Link (https://...)"
                  value={resUrl}
                  onChange={(e) => setResUrl(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="Onderwerpen/tags (bijv. krachten, formules, hoofdstuk 4)"
                  value={resTags}
                  onChange={(e) => setResTags(e.target.value)}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={addResourceLink}>
                  <Plus size={14} /> Link toevoegen
                </button>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> {uploadingPdf ? 'Uploaden...' : 'PDF uploaden'}
                  <input
                    type="file"
                    accept="application/pdf"
                    hidden
                    onChange={handlePdfUpload}
                    disabled={uploadingPdf}
                  />
                </label>
              </div>
            </div>

            {resources.length > 0 && (
              <div className="stack-sm" style={{ maxHeight: 190, overflowY: 'auto' }}>
                {resources.map((r) => {
                  const subName = subjects.find((s) => s.id === r.subjectId)?.name || 'Algemeen';
                  return (
                    <div key={r.id} className="task-row" style={{ padding: '8px 12px' }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{r.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          {subName} • {r.type.toUpperCase()} {r.tags ? `• ${r.tags}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => setResources((prev) => prev.filter((x) => x.id !== r.id))}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <div>
            {step > 1 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setStep((s) => s - 1)}
              >
                <ArrowLeft size={15} /> Terug
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {step < 4 ? (
              <button
                id="ob-next-btn"
                type="button"
                className="btn btn-primary"
                onClick={() => setStep((s) => s + 1)}
              >
                Volgende <ArrowRight size={15} />
              </button>
            ) : (
              <button
                id="ob-finish-btn"
                type="button"
                className="btn btn-primary"
                onClick={finishOnboarding}
                disabled={saving}
              >
                <Check size={15} /> {saving ? 'Opslaan...' : 'Start met PlanWerk'}
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

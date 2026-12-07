import { useState } from 'react';
import { BookOpen, ExternalLink, FileText, Globe, Plus, Trash2, Upload } from 'lucide-react';
import { api } from '../api';

export default function ResourcesManager({ state, onStateChange }) {
  const { subjects, resources } = state;
  const [filterSub, setFilterSub] = useState('all');

  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [title, setTitle] = useState('');
  const [type, setType] = useState('website');
  const [url, setUrl] = useState('');
  const [tags, setTags] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleAddLink(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setError('');
    try {
      const next = await api.addResource({
        subjectId: subjectId || subjects[0]?.id,
        title: title.trim(),
        type,
        url: url.trim(),
        tags: tags.trim(),
      });
      onStateChange(next);
      setTitle('');
      setUrl('');
      setTags('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUploadPdf(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('subjectId', subjectId || subjects[0]?.id || '');
      fd.append('title', title.trim() || file.name.replace(/\.pdf$/i, ''));
      fd.append('tags', tags.trim());
      const next = await api.uploadResourcePdf(fd);
      onStateChange(next);
      setTitle('');
      setTags('');
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function removeResource(id) {
    const next = await api.deleteResource(id);
    onStateChange(next);
  }

  const filtered = resources.filter((r) => filterSub === 'all' || r.subjectId === filterSub);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Hulpmiddelen</h1>
          <p className="page-subtitle">
            Upload PDF&apos;s of sla uitlegwebsites op per vak. De Studiehulp Chat beveelt deze automatisch aan zodra je iets niet snapt.
          </p>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      <form onSubmit={handleAddLink} className="card stack-sm">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Hulpmiddel toevoegen</div>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="res-sub">Vak</label>
            <select
              id="res-sub"
              className="select"
              value={subjectId || subjects[0]?.id || ''}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="res-type">Type</label>
            <select
              id="res-type"
              className="select"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="website">Website / Uitlegsite</option>
              <option value="video">YouTube / Video</option>
              <option value="pdf">PDF Link</option>
              <option value="note">Boek / Samenvatting</option>
            </select>
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="res-title">Titel</label>
            <input
              id="res-title"
              className="input"
              placeholder="Bijv. Natuurkunde Formuleblad H4"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="res-url">Website-link (of upload hieronder een PDF)</label>
            <input
              id="res-url"
              className="input"
              placeholder="https://www.natuurkundeuitgelegd.nl"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 200 }}
            placeholder="Onderwerpen/tags (bijv. krachten, elektriciteit, toetsweek)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
          <button id="res-add-btn" type="submit" className="btn btn-primary">
            <Plus size={15} /> Opslaan
          </button>
          <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
            <Upload size={15} /> {uploading ? 'Uploaden...' : 'PDF uploaden'}
            <input
              type="file"
              accept="application/pdf"
              hidden
              onChange={handleUploadPdf}
              disabled={uploading}
            />
          </label>
        </div>
      </form>

      {/* Filter op vak */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="chip-btn"
          style={
            filterSub === 'all'
              ? { background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' }
              : undefined
          }
          onClick={() => setFilterSub('all')}
        >
          Alle vakken ({resources.length})
        </button>
        {subjects.map((s) => (
          <button
            key={s.id}
            type="button"
            className="chip-btn"
            style={
              filterSub === s.id
                ? { background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' }
                : undefined
            }
            onClick={() => setFilterSub(s.id)}
          >
            {s.name}
          </button>
        ))}
      </div>

      {/* Lijst */}
      <div className="stack-sm">
        {filtered.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: 32 }}>
            Nog geen hulpmiddelen opgeslagen voor deze selectie.
          </div>
        ) : (
          filtered.map((res) => {
            const subName = subjects.find((s) => s.id === res.subjectId)?.name || 'Algemeen';
            const href = res.url
              ? res.url.startsWith('/') || res.url.startsWith('http')
                ? res.url
                : `https://${res.url}`
              : null;
            const Icon =
              res.type === 'pdf' ? FileText : res.type === 'note' || res.type === 'book' ? BookOpen : Globe;

            return (
              <div key={res.id} className="task-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <Icon size={18} style={{ color: 'var(--ink-secondary)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{res.title}</span>
                      <span className="tag">{subName}</span>
                      <span className="tag">{res.type.toUpperCase()}</span>
                    </div>
                    <div className="task-meta">
                      {res.tags && <span>Tags: {res.tags}</span>}
                      {res.fileName && <span>Bestand: {res.fileName}</span>}
                    </div>
                  </div>
                </div>
                <div className="task-actions">
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      Open <ExternalLink size={13} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => removeResource(res.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

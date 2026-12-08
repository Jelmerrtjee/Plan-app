import { useState } from 'react';
import { Download, KeyRound, LogOut, Save, Shield, Trash2, User } from 'lucide-react';
import { api, setStoredToken } from '../api';

export default function AccountSettings({ state, onStateChange, onLogout, onToast }) {
  const { user } = state;

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState('');

  async function handleSaveAccount(e) {
    e.preventDefault();
    setError('');
    setSavingProfile(true);
    try {
      const res = await api.updateAccount({ name, email });
      if (res.token) setStoredToken(res.token);
      onStateChange(res.state);
      onToast('Accountgegevens bijgewerkt!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Nieuwe wachtwoorden komen niet overeen.');
      return;
    }
    setSavingPass(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast('Wachtwoord succesvol gewijzigd!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPass(false);
    }
  }

  async function handleDeleteAccount(e) {
    e.preventDefault();
    setError('');
    setDeleting(true);
    try {
      await api.deleteAccount({ password: deletePassword });
      onLogout();
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  function downloadBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `planwerk-account-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Account & Beveiliging</h1>
          <p className="page-subtitle">
            Beheer je persoonlijke PlanWerk-account, wijzig je wachtwoord of download een backup van al je studiegegevens.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={downloadBackup}>
            <Download size={14} /> Backup (JSON)
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
            <LogOut size={14} /> Uitloggen
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      {/* Account Overzicht */}
      <div className="grid-3">
        <div className="metric-box">
          <div className="metric-label">Ingelogd als</div>
          <div className="metric-value" style={{ fontSize: 18 }}>{user?.name}</div>
          <div className="metric-sub">{user?.email}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Account sinds</div>
          <div className="metric-value" style={{ fontSize: 18 }}>
            {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('nl-NL') : 'Vandaag'}
          </div>
          <div className="metric-sub">Gratis persoonlijk account</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Beveiliging</div>
          <div className="metric-value" style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Shield size={18} /> Scrypt + JWT
          </div>
          <div className="metric-sub">Eigen afgeschermde opslag</div>
        </div>
      </div>

      {/* Profielgegevens aanpassen */}
      <form onSubmit={handleSaveAccount} className="card stack-sm">
        <h2 className="card-title">
          <User size={16} /> Profielgegevens
        </h2>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="acc-name">Voornaam</label>
            <input id="acc-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="acc-email">E-mailadres</label>
            <input id="acc-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary btn-sm" disabled={savingProfile}>
            <Save size={14} /> {savingProfile ? 'Opslaan...' : 'Gegevens opslaan'}
          </button>
        </div>
      </form>

      {/* Wachtwoord wijzigen */}
      <form onSubmit={handleChangePassword} className="card stack-sm">
        <h2 className="card-title">
          <KeyRound size={16} /> Wachtwoord wijzigen
        </h2>
        <div className="grid-3">
          <div className="field">
            <label htmlFor="acc-cur-pw">Huidig wachtwoord</label>
            <input
              id="acc-cur-pw"
              type="password"
              className="input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="acc-new-pw">Nieuw wachtwoord (min. 6)</label>
            <input
              id="acc-new-pw"
              type="password"
              className="input"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="acc-conf-pw">Herhaal nieuw wachtwoord</label>
            <input
              id="acc-conf-pw"
              type="password"
              className="input"
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={savingPass}>
            <KeyRound size={14} /> {savingPass ? 'Bijwerken...' : 'Wachtwoord bijwerken'}
          </button>
        </div>
      </form>

      {/* Account verwijderen */}
      <section className="card stack-sm">
        <h2 className="card-title">
          <Trash2 size={16} /> Account verwijderen
        </h2>
        <p style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
          Als je je account verwijdert, worden al je taken, cijfers, roosters en geüploade PDF&apos;s permanent gewist.
        </p>
        {!confirmDelete ? (
          <div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmDelete(true)}>
              Account definitief verwijderen...
            </button>
          </div>
        ) : (
          <form onSubmit={handleDeleteAccount} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="password"
              className="input"
              style={{ maxWidth: 260 }}
              placeholder="Bevestig met je wachtwoord"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={deleting}>
              {deleting ? 'Verwijderen...' : 'Definitief verwijderen'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>
              Annuleren
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

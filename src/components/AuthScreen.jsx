import { useState } from 'react';
import { ArrowRight, Lock, Mail, User } from 'lucide-react';
import { api, setStoredToken } from '../api';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({ name, email, password })
          : await api.login({ email, password });
      setStoredToken(res.token);
      onAuthenticated(res.state);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="brand" style={{ padding: 0, marginBottom: 22 }}>
          <div className="brand-mark">P</div>
          <div>
            <div className="brand-title">PlanWerk</div>
            <div className="brand-sub">Slimme AI schoolwerkplanner — 100% gratis</div>
          </div>
        </div>

        <h1 style={{ fontSize: 22, marginBottom: 6 }}>
          {mode === 'login' ? 'Welkom terug' : 'Maak je gratis account'}
        </h1>
        <p style={{ fontSize: 14, color: 'var(--ink-secondary)', marginBottom: 22 }}>
          {mode === 'login'
            ? 'Log in om je persoonlijke planning, AI-tempo en hulpmiddelen te openen.'
            : 'Stel in 2 minuten je vakken, sport en AI-profiel in.'}
        </p>

        {error && (
          <div className="error-box" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack-sm">
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Voornaam</label>
              <div style={{ position: 'relative' }}>
                <User
                  size={16}
                  style={{ position: 'absolute', left: 12, top: 12, color: 'var(--ink-muted)' }}
                />
                <input
                  id="auth-name"
                  className="input"
                  style={{ paddingLeft: 36 }}
                  placeholder="Bijv. Jelmer"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-email">E-mailadres</label>
            <div style={{ position: 'relative' }}>
              <Mail
                size={16}
                style={{ position: 'absolute', left: 12, top: 12, color: 'var(--ink-muted)' }}
              />
              <input
                id="auth-email"
                type="email"
                className="input"
                style={{ paddingLeft: 36 }}
                placeholder="naam@school.nl"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="auth-password">Wachtwoord</label>
            <div style={{ position: 'relative' }}>
              <Lock
                size={16}
                style={{ position: 'absolute', left: 12, top: 12, color: 'var(--ink-muted)' }}
              />
              <input
                id="auth-password"
                type="password"
                className="input"
                style={{ paddingLeft: 36 }}
                placeholder="Minimaal 6 tekens"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
          </div>

          <button
            id="auth-submit-btn"
            type="submit"
            className="btn btn-primary"
            disabled={loading}
            style={{ width: '100%', marginTop: 8, padding: '11px 16px' }}
          >
            {loading
              ? 'Bezig...'
              : mode === 'login'
              ? 'Inloggen'
              : 'Account aanmaken'}
            <ArrowRight size={16} />
          </button>
        </form>

        <div
          style={{
            marginTop: 20,
            paddingTop: 16,
            borderTop: '1px solid var(--border)',
            textAlign: 'center',
            fontSize: 13,
            color: 'var(--ink-secondary)',
          }}
        >
          {mode === 'login' ? (
            <>
              Nog geen account?{' '}
              <button
                id="switch-to-register"
                type="button"
                className="btn-ghost"
                style={{
                  border: 'none',
                  padding: '2px 4px',
                  fontWeight: 600,
                  color: 'var(--ink)',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
              >
                Gratis registreren
              </button>
            </>
          ) : (
            <>
              Heb je al een account?{' '}
              <button
                id="switch-to-login"
                type="button"
                className="btn-ghost"
                style={{
                  border: 'none',
                  padding: '2px 4px',
                  fontWeight: 600,
                  color: 'var(--ink)',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
              >
                Inloggen
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

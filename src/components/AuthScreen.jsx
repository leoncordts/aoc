import React, { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { supabase } from '../logic/supabase';
import { Button, TextField } from '../ui';
import './AuthScreen.css';

export default function Auth({ onGuestLogin, onQuickStart, backgroundImage, onBackgroundError }) {
  const [mode, setMode] = useState(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const resetFeedback = () => {
    setError('');
    setMessage('');
  };

  const handleLogin = async () => {
    if (!username.trim() || !password) {
      setError('Bitte Namen und Code eingeben.');
      return;
    }
    resetFeedback();
    setLoading(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: `${username.trim().toLowerCase()}@aoc.local`,
      password,
    });
    if (authError) setError('Name oder Code stimmt nicht.');
    setLoading(false);
  };

  const handleRegister = async () => {
    if (!username.trim() || !password) {
      setError('Bitte Namen und Code eingeben.');
      return;
    }
    if (password.length < 6) {
      setError('Der Code braucht mindestens sechs Zeichen.');
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username.trim())) {
      setError('Der Name darf nur Buchstaben, Zahlen und Unterstriche enthalten.');
      return;
    }
    if (username.trim().length > 24) {
      setError('Der Name darf höchstens 24 Zeichen lang sein.');
      return;
    }

    resetFeedback();
    setLoading(true);
    const email = `${username.trim().toLowerCase()}@aoc.local`;
    const { error: registerError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username: username.trim().toUpperCase() } },
    });

    if (registerError) {
      const duplicate = /already registered|already exists/i.test(registerError.message);
      setError(duplicate ? 'Dieser Name ist bereits vergeben.' : registerError.message);
      setLoading(false);
      return;
    }

    setMessage('Account erstellt. Du wirst angemeldet.');
    const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
    if (loginError) {
      setMessage('');
      setError('Account erstellt. Bitte jetzt anmelden.');
      setMode('login');
    }
    setLoading(false);
  };

  const submit = mode === 'register' ? handleRegister : handleLogin;
  const handleKeyDown = event => {
    if (event.key === 'Enter') submit();
  };

  return (
    <main className="auth-screen">
      <div className="auth-screen__art" aria-hidden="true">
        <img src={backgroundImage} alt="" onError={onBackgroundError} />
      </div>
      <div className="auth-screen__veil" aria-hidden="true" />

      <header className="auth-screen__brand">
        <span>AOC</span>
        <strong>Architects of Chaos</strong>
      </header>

      <section className="auth-screen__content">
        <p className="auth-screen__kicker">Rogue-lite card tactics</p>
        <h1>Ghost<br /><span>Node</span></h1>

        {!mode ? (
          <div className="auth-screen__actions">
            <Button variant="primary" icon={<ArrowRight size={18} />} onClick={onQuickStart || onGuestLogin}>
              Sofort spielen
            </Button>
            <Button variant="ghost" onClick={() => setMode('login')}>Anmelden</Button>
          </div>
        ) : (
          <div className="auth-screen__panel">
            <div className="auth-screen__panel-head">
              <button type="button" onClick={() => { setMode(null); resetFeedback(); }} aria-label="Zurück">
                <ArrowLeft size={18} />
              </button>
              <div className="auth-screen__tabs" role="tablist" aria-label="Account">
                <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); resetFeedback(); }}>Anmelden</button>
                <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); resetFeedback(); }}>Account erstellen</button>
              </div>
            </div>

            <div className="auth-screen__form">
              <TextField
                label="Agentenname"
                placeholder="NAME"
                value={username}
                onChange={event => setUsername(event.target.value.toUpperCase())}
                onKeyDown={handleKeyDown}
                maxLength={24}
                autoComplete="username"
                spellCheck="false"
              />
              <TextField
                label="Zugangscode"
                type="password"
                placeholder="Mindestens 6 Zeichen"
                value={password}
                onChange={event => setPassword(event.target.value)}
                onKeyDown={handleKeyDown}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              />
              {error && <p className="auth-screen__error" role="alert">{error}</p>}
              {message && <p className="auth-screen__message" role="status">{message}</p>}
              <Button variant="primary" disabled={loading} onClick={submit} icon={<ArrowRight size={18} />}>
                {loading ? 'Bitte warten' : mode === 'register' ? 'Account erstellen' : 'Anmelden'}
              </Button>
            </div>
          </div>
        )}
      </section>

      <footer className="auth-screen__footer">
        <span>Desktop preview</span>
        <button type="button" onClick={onGuestLogin}>Ohne Prolog ins Menü</button>
      </footer>
    </main>
  );
}


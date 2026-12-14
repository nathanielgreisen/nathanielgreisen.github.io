import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../auth';
import { errorMessage } from '../api';

export default function AuthPanel() {
  const { session, authenticate, signOut } = useAuth();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const signedIn = await authenticate(mode, email, password, username);
      setPassword('');
      setMessage(signedIn ? '' : 'Check your email to confirm your account, then sign in.');
    }
    catch (error: unknown) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true);
    try { await signOut(); setMessage('Signed out.'); }
    catch (error: unknown) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <section className="account" aria-label="Account">
    {session ? <div className="account-session"><p>Signed in as <strong>{session.username}</strong>.</p>
      <button disabled={busy} onClick={() => void logout()}>Sign out</button></div> :
      <form onSubmit={event => void submit(event)}>
        <label>Email <input type="email" required autoComplete="email" value={email}
          onChange={e => setEmail(e.target.value)} /></label>
        {mode === 'register' && <label>Username <input required maxLength={150}
          autoComplete="username" pattern="[a-zA-Z0-9_.@+\-]+" value={username}
          onChange={e => setUsername(e.target.value)} /></label>}
        <label>Password <input type="password" required minLength={mode === 'register' ? 8 : undefined} value={password}
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          onChange={e => setPassword(e.target.value)} /></label>
        <label>Action <select value={mode} onChange={e =>
          setMode(e.target.value === 'register' ? 'register' : 'login')}>
          <option value="login">Sign in</option><option value="register">Register</option>
        </select></label>
        <button disabled={busy}>{busy ? 'Working…' : mode === 'login' ? 'Sign in' : 'Register'}</button>
      </form>}
    <p className="account-message" role="status">{message}</p>
  </section>;
}

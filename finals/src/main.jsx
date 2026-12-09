import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { EdgeGrid } from './EdgeGrid';
import { supabase } from './backend';
import './style.css';

const Study = lazy(() => import('./Study.jsx'));

function Access({ sessionError }) {
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const formRef = useRef(null);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: form.get('email').trim(), password: form.get('password') };
    setPending(true);
    setError('');
    setNotice('');
    try {
      const result = creating
        ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin } })
        : await supabase.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      if (!result.data.session && creating) {
        setCreating(false);
        setNotice('Check your email to confirm your account.');
        formRef.current.elements.password.value = '';
      }
    } catch (problem) {
      setError(problem.message || 'Unable to connect. Try again.');
    } finally {
      setPending(false);
    }
  }

  function changeMode() {
    setCreating(!creating);
    setError('');
    setNotice('');
    formRef.current.elements.password.value = '';
  }

  return (
    <main className="shell shell--access">
      <form className="access" aria-label={creating ? 'Create an account' : 'Sign in'} ref={formRef} onSubmit={submit}>
        <label className="visually-hidden" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" placeholder="Email" autoComplete="username" maxLength={254} required />
        <label className="visually-hidden" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" placeholder="Password" required
          minLength={creating ? 8 : undefined} autoComplete={creating ? 'new-password' : 'current-password'} />
        {(error || sessionError) && <p className="message" role="alert">{error || sessionError}</p>}
        {notice && <p className="message" role="status">{notice}</p>}
        <div className="access-actions">
          <button className="primary" type="submit" disabled={pending}>
            {pending ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
          </button>
          <button className="text-button" type="button" onClick={changeMode} disabled={pending}>
            {creating ? 'Back to sign in' : 'Create account'}
          </button>
        </div>
      </form>
    </main>
  );
}

function App() {
  const [session, setSession] = useState(undefined);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    const parameters = new URLSearchParams(location.hash.slice(1));
    if (parameters.has('error')) {
      setSessionError('This confirmation link is invalid or expired.');
      history.replaceState(null, '', location.pathname + location.search);
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'SIGNED_OUT') history.replaceState(null, '', location.pathname);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (session === undefined) return <main className="shell"><p role="status">Checking session…</p></main>;
  if (!session) return <Access sessionError={sessionError} />;
  return (
    <Suspense fallback={<main className="shell"><p role="status">Loading courses…</p></main>}>
      <Study key={session.user.id} session={session} signOut={() => supabase.auth.signOut({ scope: 'local' })} />
    </Suspense>
  );
}

createRoot(document.getElementById('root')).render(<><EdgeGrid /><App /></>);

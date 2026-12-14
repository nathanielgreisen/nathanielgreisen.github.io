import AuthPanel from './components/AuthPanel';
import Board from './components/Board';
import { useAuth } from './auth';
import { backendConfigured } from './deployment';

function CanvasPage() {
  const { session } = useAuth();
  return <div className="project-content page-width">
    {backendConfigured ? <>
      <AuthPanel />
      <Board key={session?.token ?? 'guest'} />
    </> : <p role="status">This canvas is not connected to its server yet. Please check back soon.</p>}
  </div>;
}

export default function App({ settings }: { settings: boolean }) {
  return <>
    <header className="site-header page-width">
      <a className="site-home" href="https://greisen.dev/">Nathaniel Greisen</a>
      <nav aria-label="Main navigation">
        <a href="https://greisen.dev/projects/">Projects</a>
        <a href="https://greisen.dev/notes/">Notes</a>
        <a href="https://github.com/nathanielgreisen">GitHub</a>
      </nav>
    </header>
    <main>
      <section className="project-intro" aria-labelledby="page-title">
        <div className="page-width">
          <h1 id="page-title">{settings ? 'Settings' : 'Pixel War'}</h1>
          <p>{settings ? <a href={import.meta.env.BASE_URL}>Back to Pixel War</a> : 'CSCI 3210 final project'}</p>
        </div>
      </section>
      {!settings && <CanvasPage />}
    </main>
    <footer className="site-footer page-width">
      <a href="mailto:nathaniel@greisen.dev">nathaniel@greisen.dev</a>
      <a href="https://www.linkedin.com/in/nathanielgreisen/">LinkedIn</a>
    </footer>
  </>;
}

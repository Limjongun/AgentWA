import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, Compass } from 'lucide-react';
import { AccountPage } from './account';
import { LandingPage } from './landing';
import { Brand } from './brand';
import './style.css';

const requestedPath = location.pathname.replace(/\/+$/, '') || '/';
const retiredDemo = requestedPath === '/demo' || requestedPath === '/c/sablon-jaya' ||
  requestedPath === '/app/sablon-jaya' || requestedPath.startsWith('/app/sablon-jaya/');
const path = retiredDemo ? '/' : requestedPath;
if (retiredDemo) history.replaceState(null, '', '/');

const accountPath = path === '/app' ? '/workspaces' : path;
const page = path === '/' ? <LandingPage />
  : ['/login', '/register', '/join', '/workspaces'].includes(accountPath) || accountPath.startsWith('/app/') ? <AccountPage path={accountPath} />
  : <div className="public-shell account-surface">
    <header className="public-header"><div><Brand /></div></header>
    <main className="account-centered"><section className="panel account-card">
      <span className="account-glyph"><Compass size={24} aria-hidden="true" /></span>
      <h1>Halaman tidak ditemukan</h1><p>Buka beranda untuk kembali menjelajahi AgentWA.</p>
      <a className="button button-primary" href="/">Kembali ke beranda <ArrowRight size={16} aria-hidden="true" /></a>
    </section></main>
  </div>;

createRoot(document.getElementById('root')!).render(<StrictMode>{page}</StrictMode>);

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountPage } from './account';
import { LandingPage } from './landing';
import './style.css';

const requestedPath = location.pathname.replace(/\/+$/, '') || '/';
const retiredDemo = requestedPath === '/demo' || requestedPath === '/c/sablon-jaya' ||
  requestedPath === '/app/sablon-jaya' || requestedPath.startsWith('/app/sablon-jaya/');
const path = retiredDemo ? '/' : requestedPath;
if (retiredDemo) history.replaceState(null, '', '/');

const accountPath = path === '/app' ? '/workspaces' : path;
const page = path === '/' ? <LandingPage />
  : ['/login', '/register', '/join', '/workspaces'].includes(accountPath) || accountPath.startsWith('/app/') ? <AccountPage path={accountPath} />
  : <main className="not-found"><h1>Halaman tidak ditemukan</h1><a className="button button-primary" href="/">Kembali ke beranda</a></main>;

createRoot(document.getElementById('root')!).render(<StrictMode>{page}</StrictMode>);

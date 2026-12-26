import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight, BookOpen, Boxes, Building2, Check, ChevronRight, FlaskConical, LayoutDashboard, LogOut, Plus, Users,
} from 'lucide-react';
import { Alert, api, errorText, RequestError, useApi } from './account-api';
import { CatalogEditor, FaqEditor } from './editors';
import { Brand } from './brand';
import type { CatalogReply } from '../shared/catalog';
import './account.css';
import './access.css';

type Role = 'owner' | 'agent';
type Workspace = { id: string; slug: string; name: string; status: 'active' | 'draft'; role: Role };
type Account = { identity: { id: string; email: string }; workspaces: Workspace[] };
type Profile = { name: string; description: string; contact: string; hours: string };
type Member = { id: string; email: string; role: Role };
const inviteKey = 'agentwa.pendingInvite';

function AccountHeader({ account }: { account?: Account }) {
  const [error, setError] = useState('');
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      sessionStorage.removeItem(inviteKey);
      location.assign('/login');
    } catch (failure) {
      setError(errorText(failure));
    }
  }
  return <header className="public-header account-header"><div><Brand />
    {account ? <div className="account-actions"><span>{account.identity.email}</span>
      <button className="button button-secondary" onClick={() => void logout()}><LogOut size={16} /> Keluar</button></div>
      : null}
    </div><Alert>{error}</Alert></header>;
}

function GoogleAccess({ registering }: { registering: boolean }) {
  const { data, error } = useApi<{ googleEnabled: boolean }>('/auth/status');
  useEffect(() => {
    const controller = new AbortController();
    api<Account>('/me', { signal: controller.signal }).then(() => {
      if (!controller.signal.aborted) location.replace(sessionStorage.getItem(inviteKey) ? '/join' : '/workspaces');
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  const accessError = new URLSearchParams(location.search).has('error') ? 'Login gagal atau kedaluwarsa. Coba masuk lagi.' : error;
  return <div className="access-shell"><div className="access-frame">
    <header className="access-header"><Brand /></header>
    <main className="access-layout">
      <div className="access-scene">
        <img className="access-photo" src="/images/agentwa-sablon.webp" width="1150" height="767" alt="" fetchPriority="high" />
        <p className="access-caption">Ruang kerja untuk <strong>jawaban pelanggan.</strong></p>
      </div>
      <section className="access-panel" aria-labelledby="access-title">
        <div className="access-content">
          <nav className="access-nav" aria-label="Akses akun">
            <a href="/login" aria-current={!registering ? 'page' : undefined}>Masuk</a>
            <a href="/register" aria-current={registering ? 'page' : undefined}>Daftar</a>
          </nav>
          <div className="access-intro">
            <h1 id="access-title">{registering ? 'Daftar AgentWA' : 'Masuk ke AgentWA'}</h1>
            <p>{registering
              ? 'Akun AgentWA dibuat saat pertama kali Anda masuk dengan Google.'
              : 'Buka workspace bisnis Anda dengan akun Google.'}</p>
          </div>
          <Alert>{accessError}</Alert>
          <div className="access-provider">
            {data?.googleEnabled
              ? <a className="google-access-button" href="/api/v1/auth/google">
                <img src="/images/google-g.png" width="18" height="18" alt="" />
                {registering ? 'Daftar dengan Google' : 'Masuk dengan Google'}
              </a>
              : !error && <p className="access-status" role="status">{data ? 'Login Google belum tersedia.' : 'Memeriksa ketersediaan login…'}</p>}
          </div>
        </div>
      </section>
    </main>
  </div></div>;
}

function Join({ account }: { account: Account }) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const token = sessionStorage.getItem(inviteKey);
  async function accept() {
    if (!token || pending) return;
    setPending(true);
    try {
      const { workspaceId } = await api<{ workspaceId: string }>('/invites/accept', { method: 'POST', data: { token } });
      sessionStorage.removeItem(inviteKey);
      location.assign('/app/' + workspaceId);
    } catch (failure) {
      setError(failure instanceof RequestError && failure.status === 404
        ? 'Undangan sudah digunakan, kedaluwarsa, atau ditujukan ke email lain.'
        : errorText(failure));
    } finally {
      setPending(false);
    }
  }
  return <main className="account-centered"><section className="panel account-card">
    <h1>Undangan workspace</h1><p>{token ? `Terima sebagai ${account.identity.email}.` : 'Buka tautan undangan dari pemilik workspace.'}</p>
    <Alert>{error}</Alert>
    {token && <button className="button button-primary" disabled={pending} onClick={() => void accept()}>Terima undangan <ArrowRight size={16} /></button>}
    <a className="text-link" href="/workspaces">Lihat workspace saya</a>
  </section></main>;
}

function WorkspaceList({ account }: { account: Account }) {
  const [creating, setCreating] = useState(account.workspaces.length === 0);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [editedSlug, setEditedSlug] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const workspace = await api<Workspace>('/tenants', { method: 'POST', data: { name, slug } });
      location.assign('/app/' + workspace.id);
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }
  return <main className="account-layout">
    <div className="page-intro account-title"><h1>Workspace Anda</h1>
      {!creating && <button className="button button-primary" onClick={() => setCreating(true)}><Plus size={16} /> Buat workspace</button>}
    </div>
    <div className={creating && account.workspaces.length > 0 ? 'account-grid' : 'account-single'}>
      {account.workspaces.length > 0 && <section className="panel" aria-label="Workspace yang dapat diakses">
        {account.workspaces.map((workspace) => <a key={workspace.id} className="account-workspace" href={'/app/' + workspace.id}>
          <Building2 size={18} aria-hidden="true" /><strong>{workspace.name}</strong><small>{workspace.role === 'owner' ? 'Pemilik' : 'Agent'}</small><ChevronRight size={16} />
        </a>)}
      </section>}
      {creating && <section className="panel"><div className="panel-header"><h2>Workspace baru</h2></div>
        <form className="account-form" onSubmit={(event) => void create(event)}>
          <label>Nama bisnis<input required minLength={2} maxLength={100} value={name} onChange={(event) => {
            const value = event.target.value;
            setName(value);
            if (!editedSlug) setSlug(value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-+|-+$/g, ''));
          }} /></label>
          <label>Slug workspace<input required minLength={3} maxLength={48} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} onChange={(event) => { setEditedSlug(true); setSlug(event.target.value); }} /></label>
          <Alert>{error}</Alert>
          <div className="row-actions">
            <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Membuat…' : 'Buat workspace'}</button>
            {account.workspaces.length > 0 && <button className="button button-secondary" disabled={busy} type="button" onClick={() => setCreating(false)}>Batal</button>}
          </div>
        </form>
      </section>}
    </div>
  </main>;
}

function ProfileForm({ profile, root, onRename }: { profile: Profile; root: string; onRename: (name: string) => void }) {
  const [draft, setDraft] = useState(profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const updated = await api<Profile>(root + '/profile', { method: 'PATCH', data: draft });
      setDraft(updated);
      onRename(updated.name);
      setSaved(true);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }
  return <form className="account-form" onSubmit={(event) => void submit(event)}>
    <label>Nama bisnis<input required minLength={2} maxLength={100} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
    <label>Deskripsi bisnis<textarea maxLength={1000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
    <label>Kontak admin<input maxLength={120} value={draft.contact} onChange={(event) => setDraft({ ...draft, contact: event.target.value })} /></label>
    <label>Jam operasional<input maxLength={180} value={draft.hours} onChange={(event) => setDraft({ ...draft, hours: event.target.value })} /></label>
    <Alert>{error}</Alert>{saved && <p className="account-info" role="status">Profil tersimpan.</p>}
    <button className="button button-primary" disabled={busy} type="submit">Simpan profil</button>
  </form>;
}

function ProfileEditor({ root, onRename }: { root: string; onRename: (name: string) => void }) {
  const { data, error } = useApi<Profile>(root + '/profile');
  return <section className="panel"><div className="panel-header"><h2>Profil bisnis</h2></div>
    <Alert>{error}</Alert>{data ? <ProfileForm root={root} profile={data} onRename={onRename} /> : !error && <p className="account-body">Memuat profil…</p>}
  </section>;
}

function TeamEditor({ root }: { root: string }) {
  const { data, setData, error } = useApi<{ members: Member[] }>(root + '/team');
  const [email, setEmail] = useState('');
  const [invite, setInvite] = useState('');
  const [copied, setCopied] = useState(false);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFailure('');
    setInvite('');
    setCopied(false);
    try {
      const { url } = await api<{ url: string }>(root + '/invites', { method: 'POST', data: { email } });
      setInvite(url);
      setEmail('');
    } catch (error) { setFailure(errorText(error)); }
    finally { setBusy(false); }
  }
  async function remove(member: Member) {
    if (!confirm(`Cabut akses ${member.email}?`)) return;
    setBusy(true);
    setFailure('');
    try {
      await api(root + '/team/' + member.id, { method: 'DELETE' });
      setData((current) => current && { members: current.members.filter((item) => item.id !== member.id) });
    } catch (error) { setFailure(errorText(error)); }
    finally { setBusy(false); }
  }
  return <section className="panel"><div className="panel-header"><h2>Tim workspace</h2></div>
    <Alert>{error || failure}</Alert>
    {!data && !error && <p className="account-body" role="status">Memuat anggota…</p>}
    {data?.members.map((member) => <div className="team-row" key={member.id}>
      <div><strong>{member.email}</strong><small>{member.role === 'owner' ? 'Pemilik' : 'Agent'}</small></div>
      {member.role === 'agent' && <button className="button button-secondary" disabled={busy} onClick={() => void remove(member)}>Cabut akses</button>}
    </div>)}
    <details className="team-invite"><summary>Undang agent</summary>
      <form className="account-form" onSubmit={(event) => void send(event)}>
        <label>Email akun Google<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <button className="button button-primary" disabled={busy} type="submit">Buat tautan undangan</button>
        {invite && <><label>Tautan sekali pakai, berlaku 24 jam<input readOnly value={invite} onFocus={(event) => event.target.select()} /></label>
          <button type="button" className="button button-secondary" onClick={() => void navigator.clipboard.writeText(invite).then(() => setCopied(true)).catch(() => setFailure('Salin tautan dari kolom undangan.'))}>{copied ? 'Tersalin' : 'Salin tautan'}</button></>}
      </form></details>
  </section>;
}

const accountTabs = [
  { slug: '', label: 'Ringkasan', icon: LayoutDashboard },
  { slug: 'knowledge', label: 'FAQ', icon: BookOpen },
  { slug: 'products', label: 'Katalog', icon: Boxes },
  { slug: 'preview', label: 'Uji jawaban', icon: FlaskConical },
  { slug: 'profile', label: 'Profil', icon: Building2 },
  { slug: 'team', label: 'Tim', icon: Users },
];

function WorkspaceOverview({ root, path }: { root: string; path: string }) {
  const { data, error } = useApi<{ profileReady: boolean; activeProducts: number; publicFaqs: number }>(root + '/overview');
  return <section className="panel">
    <div className="panel-header"><h2>Kesiapan workspace</h2></div>
    <Alert>{error}</Alert>
    {!data && !error && <p className="account-body" role="status">Memuat ringkasan…</p>}
    {data && <ul className="setup-list">
      {[
        { name: 'Profil bisnis', link: '/profile', done: data.profileReady, detail: data.profileReady ? 'Kontak admin tersedia' : 'Tambahkan kontak admin' },
        { name: 'Katalog', link: '/products', done: data.activeProducts > 0, detail: data.activeProducts ? `${data.activeProducts} produk aktif` : 'Tambahkan atau aktifkan produk' },
        { name: 'FAQ', link: '/knowledge', done: data.publicFaqs > 0, detail: data.publicFaqs ? `${data.publicFaqs} FAQ terbit untuk pelanggan` : 'Terbitkan jawaban yang boleh dilihat pelanggan' },
      ].map((item) => <li key={item.link}><a href={path + item.link}>
        <span className={'setup-marker' + (item.done ? ' setup-done' : '')} aria-hidden="true">{item.done && <Check size={14} />}</span>
        <span><strong>{item.name}</strong><small>{item.detail}</small></span><ChevronRight size={16} aria-hidden="true" />
      </a></li>)}
    </ul>}
  </section>;
}

function WorkspacePreview({ root, path }: { root: string; path: string }) {
  const { data: preview, error: previewError } = useApi<{ model: string | null }>(root + '/preview');
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<CatalogReply>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || busy || !question.trim()) return;
    setBusy(true);
    setError('');
    setReply(undefined);
    try {
      setReply(await api<CatalogReply>(root + '/preview', {
        method: 'POST',
        data: { question, ...(preview.model ? { engine: 'deepseek' } : {}) },
      }));
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  return <div className="account-single"><section className="panel">
    <div className="panel-header"><h2>Uji jawaban</h2></div>
    <form className="account-form" onSubmit={(event) => void submit(event)}>
      {preview?.model && <p className="account-info">Uji draf dengan DeepSeek V4.1 Flash. Pertanyaan dan judul sumber dikirim ke OpenCode.</p>}
      <label>Pertanyaan pelanggan<textarea required maxLength={400} value={question} onChange={(event) => { setQuestion(event.target.value); setReply(undefined); }} disabled={busy} /></label>
      <button type="submit" className="button button-primary" disabled={!preview || busy || !question.trim()}>
        {busy ? 'Memeriksa…' : preview?.model ? 'Uji dengan DeepSeek' : 'Uji pertanyaan'}
      </button>
      <Alert>{previewError || error}</Alert>
    </form>
    {reply && <div className="answer-result" role="status"><p>{reply.text}</p>
      {reply.source && <a className="text-link" href={path + (reply.source.type === 'faq' ? '/knowledge' : '/products')}>
        {reply.source.type === 'faq' ? 'Lihat di FAQ' : 'Lihat di katalog'} <ArrowRight size={14} />
      </a>}
    </div>}
  </section></div>;
}

function WorkspaceHome({ workspace, section, onRename }: { workspace: Workspace; section: string; onRename: (name: string) => void }) {
  const path = '/app/' + workspace.id;
  const root = '/tenants/' + workspace.id;
  const canManage = workspace.role === 'owner';
  const found = accountTabs.some((tab) => tab.slug === section);
  return <main className="account-layout">
    <a className="text-link account-back" href="/workspaces">Workspace Anda <ChevronRight size={15} /></a>
    <div className="page-intro"><h1>{workspace.name}</h1></div>
    {canManage && <nav className="account-tabs" aria-label="Menu workspace">{accountTabs.map(({ slug, label, icon: Icon }) =>
      <a key={slug} href={path + (slug ? '/' + slug : '')} aria-current={section === slug ? 'page' : undefined}><Icon size={16} />{label}</a>)}</nav>}
    {!found && <section className="panel account-body">Halaman tidak ditemukan.</section>}
    {!canManage && found && section !== '' && <section className="panel account-body">Halaman ini hanya tersedia untuk pemilik workspace.</section>}
    {section === '' && (canManage ? <WorkspaceOverview root={root} path={path} />
      : <section className="panel account-body">Anda bergabung sebagai agent.</section>)}
    {canManage && section === 'knowledge' && <FaqEditor root={root} />}
    {canManage && section === 'products' && <CatalogEditor root={root} />}
    {canManage && section === 'preview' && <WorkspacePreview root={root} path={path} />}
    {canManage && section === 'profile' && <ProfileEditor root={root} onRename={onRename} />}
    {canManage && section === 'team' && <TeamEditor root={root} />}
  </main>;
}

function AccountArea({ path }: { path: string }) {
  const [account, setAccount] = useState<Account>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    if (path === '/join' && /^[\w-]{43}$/.test(location.hash.slice(1))) {
      sessionStorage.setItem(inviteKey, location.hash.slice(1));
      history.replaceState(null, '', '/join');
    }
    api<Account>('/me', { signal: controller.signal }).then((value) => {
      if (controller.signal.aborted) return;
      if (path === '/workspaces' && new URLSearchParams(location.search).has('login')) {
        if (sessionStorage.getItem(inviteKey)) { location.replace('/join'); return; }
        history.replaceState(null, '', '/workspaces');
      }
      setAccount(value);
    }).catch((failure) => {
      if (controller.signal.aborted) return;
      if (failure instanceof RequestError && failure.status === 401) location.replace('/login');
      else setError(errorText(failure));
    });
    return () => controller.abort();
  }, [path]);
  const [, , id, ...segments] = path.split('/');
  const workspace = account?.workspaces.find((item) => item.id === id || item.slug === id);
  return <div className="public-shell"><AccountHeader account={account} />
    {!account ? <main className="account-layout">{error ? <Alert>{error}</Alert> : <p role="status">Memuat workspace…</p>}</main>
      : path === '/workspaces' ? <WorkspaceList account={account} />
      : path === '/join' ? <Join account={account} />
      : workspace ? <WorkspaceHome workspace={workspace} section={segments.join('/')} onRename={(name) => {
        setAccount((current) => current && { ...current, workspaces: current.workspaces.map((entry) => entry.id === workspace.id ? { ...entry, name } : entry) });
      }} />
      : <main className="account-layout"><h1>Workspace tidak ditemukan</h1><a className="text-link account-back" href="/workspaces">Lihat workspace Anda</a></main>}
  </div>;
}

export function AccountPage({ path }: { path: string }) {
  return path === '/login' || path === '/register' ? <GoogleAccess registering={path === '/register'} /> : <AccountArea path={path} />;
}

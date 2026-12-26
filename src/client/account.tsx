import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight, BookOpen, Boxes, Building2, Check, ChevronRight, FlaskConical, LayoutDashboard, LogOut, MailCheck,
  MessageSquareText, Plus, Users,
} from 'lucide-react';
import { Alert, api, errorText, RequestError, useApi } from './account-api';
import { CatalogEditor, FaqEditor } from './editors';
import { Brand } from './brand';
import { WhatsAppConnection } from './whatsapp';
import type { CatalogReply, PreviewConfiguration } from '../shared/catalog';
import './account.css';
import './access.css';

type Role = 'owner' | 'agent';
type Workspace = { id: string; slug: string; name: string; status: 'active' | 'draft'; role: Role };
type Account = { identity: { id: string; email: string }; workspaces: Workspace[] };
type Profile = { name: string; description: string; contact: string; hours: string };
type Member = { id: string; email: string; role: Role };
type Overview = {
  profileFields: { description: boolean; contact: boolean; hours: boolean };
  totalProducts: number; activeProducts: number; totalFaqs: number; draftFaqs: number;
  publicFaqs: number; teamSize: number; previewModel: string | null;
};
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
              ? 'Masuk dengan Google untuk membuat akun AgentWA dan menyiapkan workspace pertama Anda.'
              : 'Buka workspace bisnis Anda atau terima undangan tim dengan akun Google.'}</p>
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
    <span className="account-glyph"><MailCheck size={23} aria-hidden="true" /></span>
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
    <div className="page-intro account-title directory-title"><div><h1>Workspace Anda</h1>
      <p>{account.workspaces.length ? 'Pilih bisnis yang ingin Anda kelola.' : 'Mulai dengan membuat ruang kerja untuk bisnis Anda.'}</p>
    </div>
      {!creating && <button className="button button-primary" onClick={() => setCreating(true)}><Plus size={16} /> Buat workspace</button>}
    </div>
    <div className={creating ? (account.workspaces.length > 0 ? 'account-grid' : 'account-single') : undefined}>
      {account.workspaces.length > 0 && <section className={'workspace-directory' + (creating ? ' directory-with-form' : '')} aria-label="Workspace yang dapat diakses">
        {account.workspaces.map((workspace) => <a key={workspace.id} className="account-workspace panel" href={'/app/' + workspace.id}>
          <span className="account-glyph"><Building2 size={21} aria-hidden="true" /></span>
          <span className="directory-name"><strong>{workspace.name}</strong><small>{workspace.role === 'owner' ? 'Pemilik' : 'Agent'}</small></span>
          <span className={'state-label' + (workspace.status === 'active' ? ' state-active' : '')}>{workspace.status === 'active' ? 'Aktif' : 'Draf'}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </a>)}
      </section>}
      {creating && <section className="panel"><div className="panel-header"><h2>Workspace baru</h2></div>
        <form className="account-form" onSubmit={(event) => void create(event)}>
          <label>Nama bisnis<input required minLength={2} maxLength={100} value={name} onChange={(event) => {
            const value = event.target.value;
            setName(value);
            if (!editedSlug) setSlug(value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-+|-+$/g, ''));
          }} /></label>
          <label>Slug workspace<input required minLength={3} maxLength={48} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} onChange={(event) => { setEditedSlug(true); setSlug(event.target.value); }} />
            <small className="field-help">Pakai huruf kecil, angka, dan tanda hubung.</small></label>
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
    <div className="profile-contact-fields">
      <label>Kontak admin<input maxLength={120} value={draft.contact} onChange={(event) => setDraft({ ...draft, contact: event.target.value })} />
        <small className="field-help">Isi email atau nomor yang dipakai untuk melayani pelanggan.</small></label>
      <label>Jam operasional<input maxLength={180} value={draft.hours} onChange={(event) => setDraft({ ...draft, hours: event.target.value })} />
        <small className="field-help">Sertakan hari layanan dan zona waktu.</small></label>
    </div>
    <Alert>{error}</Alert>{saved && <p className="account-info" role="status">Profil tersimpan.</p>}
    <button className="button button-primary" disabled={busy} type="submit">Simpan profil</button>
  </form>;
}

function ProfileEditor({ root, onRename }: { root: string; onRename: (name: string) => void }) {
  const { data, error } = useApi<Profile>(root + '/profile');
  return <section className="panel"><div className="panel-header"><div><h2>Profil bisnis</h2><p>Informasi dasar usaha yang dikelola di workspace ini.</p></div></div>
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
  return <section className="panel"><div className="panel-header"><div><h2>Tim workspace</h2><p>Kelola anggota dan undangan dengan akun Google.</p></div>
    {data && <span className="state-label">{data.members.length} anggota</span>}</div>
    <Alert>{error || failure}</Alert>
    {!data && !error && <p className="account-body" role="status">Memuat anggota…</p>}
    {data?.members.map((member) => <div className="team-row" key={member.id}>
      <div className="member-details"><span className="account-glyph" aria-hidden="true">{member.email.slice(0, 1).toUpperCase()}</span>
        <div><strong>{member.email}</strong><small>{member.role === 'owner' ? 'Pemilik' : 'Agent'}</small></div></div>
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
  { slug: 'whatsapp', label: 'WhatsApp', icon: MessageSquareText },
  { slug: 'profile', label: 'Profil', icon: Building2 },
  { slug: 'team', label: 'Tim', icon: Users },
];

function WorkspaceOverview({ root, path }: { root: string; path: string }) {
  const { data, error } = useApi<Overview>(root + '/overview');
  if (!data) return <section className="panel">{error ? <Alert>{error}</Alert> : <p className="account-body" role="status">Memuat ringkasan…</p>}</section>;

  const privateFaqs = data.totalFaqs - data.publicFaqs - data.draftFaqs;
  const stats = [
    { name: 'Produk', count: data.totalProducts, subtitle: `${data.activeProducts} aktif · ${data.totalProducts - data.activeProducts} draf`, link: 'products', icon: Boxes },
    { name: 'FAQ', count: data.totalFaqs, subtitle: `${data.publicFaqs} publik terbit · ${data.draftFaqs} draf` + (privateFaqs ? ` · ${privateFaqs} terbatas` : ''), link: 'knowledge', icon: BookOpen },
    { name: 'Anggota', count: data.teamSize, subtitle: 'Pemilik dan agent', link: 'team', icon: Users },
  ];
  const fields = [
    { name: 'Deskripsi bisnis', done: data.profileFields.description },
    { name: 'Kontak admin', done: data.profileFields.contact },
    { name: 'Jam operasional', done: data.profileFields.hours },
  ];
  const complete = fields.filter(({ done }) => done).length;
  return <div className="workspace-overview">
    <section aria-labelledby="workspace-summary-title">
      <h2 id="workspace-summary-title" className="workspace-section-heading">Ringkasan data</h2>
      <div className="summary-grid">{stats.map(({ name, count, subtitle, link, icon: Icon }) => <a className="panel summary-tile" href={path + '/' + link} key={link}>
        <span className="summary-tile-head"><span className="account-glyph"><Icon size={20} aria-hidden="true" /></span>
          <ArrowRight size={17} aria-hidden="true" /></span>
        <strong>{count} <span>{name}</span></strong><small>{subtitle}</small>
      </a>)}</div>
    </section>
    <div className="overview-panels">
      <section className="panel">
        <div className="panel-header"><div><h2>Kelengkapan profil</h2><p>{complete} dari {fields.length} bagian terisi</p></div></div>
        <div className="profile-progress"><progress aria-label="Bagian profil yang terisi" value={complete} max={fields.length} /></div>
        <ul className="profile-checklist">{fields.map(({ name, done }) => <li key={name}>
          <span className={'setup-marker' + (done ? ' setup-done' : '')} aria-hidden="true">{done && <Check size={14} />}</span>
          <strong>{name}</strong><small>{done ? 'Terisi' : 'Belum diisi'}</small>
        </li>)}</ul>
        <a className="text-link panel-link" href={path + '/profile'}>Buka profil <ArrowRight size={15} aria-hidden="true" /></a>
      </section>
      <section className="panel overview-preview">
        <span className="account-glyph"><FlaskConical size={22} aria-hidden="true" /></span>
        <h2>Periksa jawaban pelanggan</h2>
        <p>{data.previewModel
          ? 'Uji pertanyaan dari data draf dan lihat sumber jawaban yang dipilih model.'
          : 'Coba pertanyaan dari katalog aktif atau FAQ publik yang terbit, lalu periksa sumbernya.'}</p>
        <a className="button button-primary" href={path + '/preview'}>Buka uji jawaban <ArrowRight size={16} aria-hidden="true" /></a>
      </section>
    </div>
  </div>;
}

function WorkspacePreview({ root, path }: { root: string; path: string }) {
  const { data: preview, error: previewError } = useApi<PreviewConfiguration>(root + '/preview');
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
        data: { question, ...(preview.engine ? { engine: preview.engine } : {}) },
      }));
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  return <div className="preview-layout">
    <section className="panel">
      <div className="panel-header"><div><h2>Uji jawaban</h2><p>Ajukan pertanyaan seperti yang ditulis pelanggan.</p></div></div>
      <form className="account-form" onSubmit={(event) => void submit(event)}>
        {preview?.engine === 'workers-ai' && <p className="account-info">AgentWA membalas sapaan langsung dan memakai Gemma 4 26B untuk mencari jawaban dari katalog dan FAQ draf.</p>}
        {preview?.engine === 'deepseek' && <p className="account-info">Uji draf dengan DeepSeek V4.1 Flash. Pertanyaan, judul sumber, dan kata pencarian dikirim ke OpenCode.</p>}
        {preview && !preview.model && <p className="field-help">Gunakan pertanyaan FAQ yang sudah terbit, atau sertakan nama produk dan jumlah untuk mengecek harga.</p>}
        <label>Pertanyaan pelanggan<textarea required maxLength={400} value={question} onChange={(event) => { setQuestion(event.target.value); setReply(undefined); }} disabled={busy} />
          <small className="field-help preview-counter">{question.length}/400 karakter</small></label>
        <button type="submit" className="button button-primary" disabled={!preview || busy || !question.trim()}>
          {busy ? 'Memeriksa…' : preview?.engine === 'workers-ai' ? 'Uji dengan Workers AI' : preview?.engine === 'deepseek' ? 'Uji dengan DeepSeek' : 'Uji pertanyaan'}
        </button>
        <Alert>{previewError || error}</Alert>
      </form>
    </section>
    <section className="panel preview-output" aria-busy={busy}>
      <div className="panel-header"><h2>Hasil pengujian</h2></div>
      {reply ? <div className="answer-result" role="status"><p>{reply.text}</p>
        {reply.source && <div className="answer-source"><small>{reply.source.type === 'faq' ? 'Sumber FAQ' : 'Sumber katalog'}</small>
          <a className="text-link" href={path + (reply.source.type === 'faq' ? '/knowledge' : '/products')}>
            {reply.source.name} <ArrowRight size={14} aria-hidden="true" />
          </a></div>}
      </div> : <div className="preview-empty"><span className="account-glyph"><MessageSquareText size={22} aria-hidden="true" /></span>
        <p role="status">{busy ? 'Menyiapkan jawaban…' : 'Jawaban dan sumbernya akan muncul di sini.'}</p>
      </div>}
    </section>
  </div>;
}

function WorkspaceHome({ workspace, section, onRename }: { workspace: Workspace; section: string; onRename: (name: string) => void }) {
  const path = '/app/' + workspace.id;
  const root = '/tenants/' + workspace.id;
  const canManage = workspace.role === 'owner';
  const found = accountTabs.some((tab) => tab.slug === section);
  return <main className="account-layout workspace-shell">
    <div className="workspace-hero">
      <a className="workspace-back" href="/workspaces">Workspace Anda <ChevronRight size={15} aria-hidden="true" /></a>
      <div className="workspace-hero-title"><h1>{workspace.name}</h1>
        <span className={'state-label' + (workspace.status === 'active' ? ' state-active' : '')}>{workspace.status === 'active' ? 'Aktif' : 'Draf'}</span>
      </div>
    </div>
    <div className={canManage ? 'workspace-body' : undefined}>
      {canManage && <nav className="panel account-tabs" aria-label="Menu workspace">{accountTabs.map(({ slug, label, icon: Icon }) =>
        <a key={slug} href={path + (slug ? '/' + slug : '')} aria-current={section === slug ? 'page' : undefined}><Icon size={18} aria-hidden="true" />{label}</a>)}</nav>}
      <div className="workspace-content">
        {!found && <section className="panel account-body"><h2>Halaman tidak ditemukan</h2><a className="text-link panel-link" href={path}>Kembali ke ringkasan</a></section>}
        {!canManage && found && section !== '' && <section className="panel account-body">Halaman ini hanya tersedia untuk pemilik workspace.</section>}
        {section === '' && (canManage ? <WorkspaceOverview root={root} path={path} />
          : <section className="panel account-body">Anda bergabung sebagai agent.</section>)}
        {canManage && section === 'knowledge' && <FaqEditor root={root} />}
        {canManage && section === 'products' && <CatalogEditor root={root} />}
        {canManage && section === 'preview' && <WorkspacePreview root={root} path={path} />}
        {canManage && section === 'whatsapp' && <WhatsAppConnection root={root} />}
        {canManage && section === 'profile' && <ProfileEditor root={root} onRename={onRename} />}
        {canManage && section === 'team' && <TeamEditor root={root} />}
      </div>
    </div>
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
  return <div className="public-shell account-surface"><AccountHeader account={account} />
    {!account ? <main className="account-layout account-single"><section className="panel">
      {error ? <Alert>{error}</Alert> : <p className="account-body account-loading" role="status">Memuat workspace…</p>}
    </section></main>
      : path === '/workspaces' ? <WorkspaceList account={account} />
      : path === '/join' ? <Join account={account} />
      : workspace ? <WorkspaceHome workspace={workspace} section={segments.join('/')} onRename={(name) => {
        setAccount((current) => current && { ...current, workspaces: current.workspaces.map((entry) => entry.id === workspace.id ? { ...entry, name } : entry) });
      }} />
      : <main className="account-centered"><section className="panel account-card">
        <span className="account-glyph"><Building2 size={23} aria-hidden="true" /></span>
        <h1>Workspace tidak ditemukan</h1><p>Cek daftar workspace yang bisa Anda akses.</p>
        <a className="button button-primary" href="/workspaces">Lihat workspace Anda <ArrowRight size={16} aria-hidden="true" /></a>
      </section></main>}
  </div>;
}

export function AccountPage({ path }: { path: string }) {
  return path === '/login' || path === '/register' ? <GoogleAccess registering={path === '/register'} /> : <AccountArea path={path} />;
}

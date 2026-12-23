import { StrictMode, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, BookOpen, Boxes, ChevronRight,
  CircleHelp, FlaskConical, Globe2, LayoutDashboard, Menu, MessageCircle, MessagesSquare,
  Plug, Send, Settings, Sparkles, X,
} from 'lucide-react';
import { demoQuestions, rupiah, type DemoData, type DemoReply } from '../shared/demo';
import './style.css';
import { AccountPage } from './account';

const base = '/app/sablon-jaya';
const navigation = [
  { label: 'Ringkasan', slug: '', icon: LayoutDashboard },
  { label: 'Inbox', slug: '/inbox', icon: MessagesSquare },
  { label: 'Pengetahuan', slug: '/knowledge', icon: BookOpen },
  { label: 'Katalog', slug: '/products', icon: Boxes },
  { label: 'Playground', slug: '/playground', icon: FlaskConical },
  { label: 'Kanal', slug: '/channels', icon: Plug },
  { label: 'Pengaturan AI', slug: '/ai-settings', icon: Settings },
];

const samples = [
  { name: 'Dina', initials: 'DI', message: 'Berapa harga 25 kaos 30s?', time: '10.42', status: 'Dijawab otomatis', source: 'Web Chat', color: 'lilac' },
  { name: 'Reza', initials: 'RE', message: 'Apakah bisa minta diskon khusus?', time: '10.18', status: 'Perlu admin', source: 'Web Chat', color: 'peach' },
  { name: 'Farah', initials: 'FA', message: 'Berapa lama pengerjaannya?', time: '09.36', status: 'Dijawab otomatis', source: 'Web Chat', color: 'mint' },
];

function Brand() {
  return <a className="brand" href="/"><span className="brand-icon"><MessageCircle size={21} /></span><span>AgentWA</span></a>;
}

function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'success' | 'warning' | 'purple' }) {
  return <span className={'badge badge-' + tone}><span aria-hidden="true" />{children}</span>;
}

function ButtonLink({ href, children, secondary = false }: { href: string; children: ReactNode; secondary?: boolean }) {
  return <a href={href} className={'button ' + (secondary ? 'button-secondary' : 'button-primary')}>{children}</a>;
}

function useDemoData() {
  const [data, setData] = useState<DemoData>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/demo', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Demo belum tersedia');
        return await response.json() as DemoData;
      })
      .then(setData)
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, []);
  return { data, error };
}

function Sidebar({ page, close }: { page: string; close: () => void }) {
  return (
    <aside className="sidebar" id="workspace-nav">
      <div className="sidebar-brand"><Brand /><button className="icon-button menu-close" onClick={close} aria-label="Tutup menu"><X size={20} /></button></div>
      <a className="workspace-switch" href={base}><span className="workspace-avatar">SJ</span><span><strong>Sablon Jaya</strong><small>Workspace demo</small></span><ChevronRight size={15} className="workspace-chevron" /></a>
      <nav aria-label="Navigasi workspace">
        <p className="nav-label">WORKSPACE</p>
        {navigation.map(({ label, slug, icon: Icon }) => (
          <a key={slug} aria-current={page === slug ? 'page' : undefined} href={base + slug}>
            <Icon size={18} strokeWidth={1.75} /><span>{label}</span>
          </a>
        ))}
      </nav>
      <div className="sidebar-foot"><a href="/c/sablon-jaya"><Globe2 size={17} /> Web Chat publik <ArrowUpRight size={14} /></a></div>
    </aside>
  );
}

function ConversationList({ full = false }: { full?: boolean }) {
  const [filter, setFilter] = useState<'all' | 'handoff'>('all');
  const [open, setOpen] = useState('');
  const rows = filter === 'handoff' ? samples.filter((item) => item.status === 'Perlu admin') : samples;
  return <section className="panel conversations">
    <div className="panel-header">
      <div><h2>{full ? 'Inbox demo' : 'Percakapan terbaru'}</h2><p>Contoh pesan masuk di Web Chat</p></div>
      {full ? <select aria-label="Filter percakapan" value={filter} onChange={(e) => setFilter(e.target.value === 'handoff' ? 'handoff' : 'all')}><option value="all">Semua status</option><option value="handoff">Perlu admin</option></select>
        : <a className="text-link" href={base + '/inbox'}>Lihat inbox <ArrowRight size={15} /></a>}
    </div>
    <div className="conversation-list">
      {rows.map((row) => {
        const content = <><span className={'person-avatar ' + row.color}>{row.initials}</span>
          <span className="person"><strong>{row.name}</strong><small>{row.message}</small></span>
          <Badge tone={row.status === 'Perlu admin' ? 'warning' : 'success'}>{row.status}</Badge><time>{row.time}</time></>;
        return <div key={row.name}>
          {full ? <button className="conversation interactive-row" aria-expanded={open === row.name} onClick={() => setOpen(open === row.name ? '' : row.name)}>{content}</button>
            : <div className="conversation">{content}</div>}
          {full && open === row.name && <div className="conversation-detail"><p><strong>Pesan pelanggan</strong></p><p>{row.message}</p><small>Kanal {row.source} · data sintetis</small></div>}
        </div>;
      })}
    </div>
  </section>;
}

function Channels({ full = false }: { full?: boolean }) {
  return <section className="panel channels">
    <div className="panel-header"><div><h2>{full ? 'Kanal percakapan' : 'Status kanal'}</h2><p>Pantau kanal yang tersedia</p></div><Plug size={19} className="muted-icon" /></div>
    <div className="channel-row"><span className="channel-icon lilac"><Globe2 size={20} /></span><div><strong>Web Chat</strong><small>Halaman demo publik</small></div><Badge tone="success">Aktif</Badge></div>
    <div className="channel-row"><span className="channel-icon mint"><MessageCircle size={20} /></span><div><strong>WhatsApp Business</strong><small>Integrasi Meta</small></div><Badge>Belum terhubung</Badge></div>
    <div className="channel-footer">{full ? <a className="text-link" href="/c/sablon-jaya">Buka Web Chat <ArrowUpRight size={15} /></a>
      : <a className="text-link" href={base + '/channels'}>Lihat kanal <ArrowRight size={15} /></a>}</div>
  </section>;
}

function Dashboard() {
  const metrics = [
    { label: 'Percakapan', number: '3', detail: 'Contoh percakapan masuk', icon: MessagesSquare, color: 'lilac' },
    { label: 'Balasan otomatis', number: '2', detail: 'Dari katalog dan FAQ', icon: Sparkles, color: 'mint' },
    { label: 'Perlu admin', number: '1', detail: 'Contoh permintaan diskon', icon: ArrowDownLeft, color: 'peach' },
    { label: 'Kanal aktif', number: '1', detail: 'Web Chat tersedia', icon: Activity, color: 'blue' },
  ];
  return <>
    <div className="page-intro"><div><h1>Ringkasan workspace</h1><p>Kelola pertanyaan pelanggan Sablon Jaya dari satu tempat.</p></div><Badge tone="purple">Data demo</Badge></div>
    <section className="dashboard-hero">
      <div className="hero-copy"><span className="hero-icon"><Sparkles size={20} /></span><h2>Uji jawaban asisten Anda</h2>
        <p>Coba pertanyaan pelanggan tentang harga kaos, minimum pesanan, atau estimasi pengerjaan.</p>
        <ButtonLink href={base + '/playground'}>Buka playground <ArrowRight size={17} /></ButtonLink>
      </div>
      <div className="hero-chat" aria-hidden="true">
        <div className="hero-chat-head"><span><MessageCircle size={17} /></span><div><strong>Sablon Jaya</strong><small>Web Chat</small></div></div>
        <div className="hero-customer">Berapa harga 25 kaos 30s?</div>
        <div className="hero-response"><Sparkles size={14} /><span>Totalnya <strong>Rp1.625.000</strong>, Kak.</span></div>
      </div>
    </section>
    <div className="metrics">{metrics.map(({ label, number, detail, icon: Icon, color }) =>
      <section className="panel metric" key={label}><span className={'metric-icon ' + color}><Icon size={19} /></span>
        <h2>{label}</h2><strong>{number}</strong><p>{detail}</p></section>)}</div>
    <div className="dashboard-grid"><ConversationList /><Channels /></div>
  </>;
}

function Catalog({ faq = false }: { faq?: boolean }) {
  const { data, error } = useDemoData();
  return <>
    <div className="page-intro"><div><h1>{faq ? 'Pengetahuan bisnis' : 'Katalog produk'}</h1>
      <p>{faq ? 'Pertanyaan dan jawaban yang digunakan asisten demo.' : 'Harga dan minimum pesanan untuk bisnis demo.'}</p></div><Badge tone="purple">Data demo</Badge></div>
    <section className="panel data-panel">
      <div className="panel-header"><div><h2>{faq ? 'FAQ terpublikasi' : 'Produk aktif'}</h2><p>Sablon Jaya</p></div></div>
      {error ? <p className="data-message" role="alert">Data demo gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p> :
        !data ? <p className="data-message" role="status">Memuat data…</p> :
        faq ? data.faqs.map(({ id, title, body }) => <details key={id}><summary>{title}</summary><p>{body}</p></details>) :
        <div className="table-scroll"><table><thead><tr><th>Produk</th><th>SKU</th><th>Harga dasar</th><th>Min. pesanan</th></tr></thead>
          <tbody>{data.products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong></td><td>{product.sku}</td><td>{product.basePrice === null ? 'Hubungi admin' : rupiah(product.basePrice)}</td><td>{product.minOrder} pcs</td></tr>)}</tbody></table></div>}
    </section>
  </>;
}

type ChatMessage = { id: number; question: string; reply?: DemoReply };
const sourceLabels = { faq: 'FAQ', catalog: 'Katalog', clarification: 'Klarifikasi', handoff: 'Perlu admin' };

function Chat({ playground = false }: { playground?: boolean }) {
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [lastReply, setLastReply] = useState<DemoReply>();
  async function send(question: string) {
    const input = question.trim();
    if (!input || pending) return;
    const id = Date.now();
    setPending(true);
    setError('');
    setMessage('');
    setMessages((current) => [...current, { id, question: input }]);
    try {
      const response = await fetch('/api/demo/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input }),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error('Demo belum tersedia');
      const reply = await response.json() as DemoReply;
      setMessages((current) => current.map((entry) => entry.id === id ? { ...entry, reply } : entry));
      setLastReply(reply);
    } catch {
      setMessages((current) => current.filter((entry) => entry.id !== id));
      setMessage(input);
      setError('Balasan gagal dimuat. Coba kirim kembali.');
    } finally {
      setPending(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(message);
  }
  return <div className={playground ? 'playground-grid' : 'public-chat-grid'}>
    <section className="panel chat-panel">
      <div className="panel-header"><div className="chat-business"><span className="workspace-avatar">SJ</span><div><h2>Sablon Jaya</h2><p>Asisten demo · Web Chat</p></div></div><Badge tone="purple">Demo</Badge></div>
      <div className="chat-messages" aria-live="polite" tabIndex={0} aria-label="Pesan chat">
        <div className="chat-assistant">Halo, Kak! Mau tanya harga kaos, minimum pesanan, atau estimasi pengerjaan?</div>
        {messages.map(({ id, question, reply }) => <div className="chat-exchange" key={id}>
          <div className="chat-user">{question}</div>
          {reply && <div className="chat-assistant">{reply.text}</div>}
        </div>)}
        {pending && <small className="chat-status" role="status">Menyiapkan balasan…</small>}
      </div>
      <div className="quick-questions">{demoQuestions.map((question) =>
        <button key={question} disabled={pending} onClick={() => void send(question)}>{question}</button>)}</div>
      {error && <p className="chat-error" role="alert">{error}</p>}
      <form className="chat-form" onSubmit={submit}><label className="sr-only" htmlFor="message">Pertanyaan</label>
        <input autoComplete="off" id="message" maxLength={400} value={message} onChange={(e) => setMessage(e.target.value)} disabled={pending} placeholder="Tulis pertanyaan…" />
        <button className="button button-primary" disabled={pending || !message.trim()} type="submit" aria-label="Kirim pertanyaan"><Send size={17} /></button>
      </form>
    </section>
    {playground && <section className="panel trace-panel"><div className="panel-header"><div><h2>Sumber jawaban</h2><p>Balasan terakhir</p></div><FlaskConical className="muted-icon" size={19} /></div>
      <div className="trace-body">{lastReply ? <><Badge tone="purple">{sourceLabels[lastReply.source]}</Badge>
        {lastReply.evidenceId && <p>Referensi <code>{lastReply.evidenceId}</code></p>}</> : <p>Kirim satu pertanyaan untuk melihat sumber jawaban.</p>}
        <small>Pertanyaan demo diproses dengan aturan dan data sintetis di D1.</small></div></section>}
  </div>;
}

function Workspace({ page }: { page: string }) {
  const [menu, setMenu] = useState(false);
  const current = navigation.find(({ slug }) => slug === page);
  return <div className={'workspace-shell' + (menu ? ' menu-open' : '')}>
    {menu && <button className="mobile-shade" aria-label="Tutup navigasi" onClick={() => setMenu(false)} />}
    <Sidebar page={page} close={() => setMenu(false)} />
    <div className="workspace-main"><header className="topbar">
      <button className="icon-button menu-toggle" aria-label="Buka navigasi" aria-controls="workspace-nav" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={23} /></button>
      <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{current?.label ?? 'Halaman'}</strong></div>
      <a className="topbar-link" href="/c/sablon-jaya"><Globe2 size={16} /><span>Web Chat</span><ArrowUpRight size={14} /></a>
    </header><main className="workspace-content">
      {page === '' && <Dashboard />}
      {page === '/inbox' && <><div className="page-intro"><div><h1>Inbox</h1><p>Lihat contoh percakapan dan status tindak lanjut.</p></div></div><ConversationList full /></>}
      {page === '/knowledge' && <Catalog faq />}
      {page === '/products' && <Catalog />}
      {page === '/playground' && <><div className="page-intro"><div><h1>Playground</h1><p>Uji bagaimana asisten menanggapi pertanyaan pelanggan.</p></div></div><Chat playground /></>}
      {page === '/channels' && <><div className="page-intro"><div><h1>Kanal</h1><p>Lihat ketersediaan Web Chat dan WhatsApp Business.</p></div></div><Channels full /></>}
      {page === '/ai-settings' && <><div className="page-intro"><div><h1>Pengaturan AI</h1><p>Konfigurasi demo Sablon Jaya.</p></div></div>
        <section className="panel data-panel"><div className="panel-header"><div><h2>Profil asisten</h2><p>Konfigurasi bawaan demo</p></div><Badge tone="purple">Mock</Badge></div>
          <dl className="settings-list"><div><dt>Bahasa</dt><dd>Indonesia</dd></div><div><dt>Nada</dt><dd>Ramah dan profesional</dd></div><div><dt>Sapaan</dt><dd>Kak</dd></div><div><dt>Balasan</dt><dd>Katalog dan FAQ</dd></div><div><dt>Model eksternal</dt><dd>Nonaktif</dd></div></dl>
        </section></>}
      {!current && <NotFound />}
    </main></div>
  </div>;
}

function PublicHeader() {
  return <header className="public-header"><div><Brand /><a className="text-link" href="/login">Masuk <ArrowRight size={16} /></a></div></header>;
}

function Landing() {
  return <div className="public-shell"><PublicHeader /><main>
    <section className="landing-hero"><div className="landing-copy"><div className="landing-label"><span />LAYANAN PELANGGAN UNTUK UMKM</div>
      <h1>Pertanyaan pelanggan, terjawab dari satu tempat.</h1>
      <p>Kelola katalog dan FAQ bisnis Anda. Bantu pelanggan menemukan jawaban harga dan pemesanan melalui Web Chat.</p>
      <div className="landing-actions"><ButtonLink href={base}>Buka workspace demo <ArrowRight size={18} /></ButtonLink>
        <ButtonLink href="/c/sablon-jaya" secondary>Coba Web Chat</ButtonLink></div></div>
      <div className="landing-preview" aria-label="Contoh balasan Sablon Jaya"><div className="landing-preview-head">
        <span className="workspace-avatar">SJ</span><div><strong>Sablon Jaya</strong><small>Asisten demo</small></div><Badge tone="success">Web Chat</Badge></div>
        <div className="landing-preview-chat"><div className="chat-user">Berapa harga 25 kaos 30s?</div>
          <div className="chat-assistant">Untuk 25 pcs Kaos Cotton Combed 30s, harganya Rp65.000/pcs. Totalnya <strong>Rp1.625.000</strong>, Kak.</div>
          <small><BookOpen size={13} /> Sumber jawaban · Katalog Sablon Jaya</small></div>
      </div></section>
    <section className="landing-steps" aria-label="Fitur AgentWA">
      <article><BookOpen size={23} /><h2>Siapkan informasi bisnis</h2><p>Susun FAQ, harga, dan minimum pesanan di workspace.</p></article>
      <article><FlaskConical size={23} /><h2>Uji jawaban di playground</h2><p>Lihat sumber balasan untuk setiap pertanyaan yang Anda coba.</p></article>
      <article><Globe2 size={23} /><h2>Coba alur pelanggan</h2><p>Buka Web Chat dari HP atau desktop untuk melihat pengalaman pelanggan.</p></article>
    </section>
  </main><footer className="public-footer"><Brand /><small>Demo AgentWA · Sablon Jaya menggunakan data sintetis.</small></footer></div>;
}

function NotFound() {
  return <div className="not-found"><CircleHelp size={27} /><h1>Halaman tidak ditemukan</h1><ButtonLink href="/">Kembali ke beranda</ButtonLink></div>;
}

const path = location.pathname.replace(/\/+$/, '') || '/';
let page = <div className="public-shell"><PublicHeader /><NotFound /></div>;
if (path === '/') page = <Landing />;
else if (path === '/demo' || path === '/c/sablon-jaya') page = <div className="public-shell"><PublicHeader /><main className="public-chat"><h1>Web Chat Sablon Jaya</h1><p>Gunakan contoh pertanyaan tanpa memasukkan data pribadi.</p><Chat /></main></div>;
else if (path === base || path.startsWith(base + '/')) page = <Workspace page={path.slice(base.length)} />;
else if (['/login', '/join', '/workspaces', '/app'].includes(path) || path.startsWith('/app/')) page = <AccountPage path={path === '/app' ? '/workspaces' : path} />;

createRoot(document.getElementById('root')!).render(<StrictMode>{page}</StrictMode>);

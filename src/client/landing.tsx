import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Boxes, Building2, Check, ChevronDown,
  CircleHelp, FlaskConical, Globe2, Menu, MessageCircle, MessagesSquare, Package,
  Pause, Play, Plus, RotateCcw, Search, Send, Shirt, Sparkles, X,
} from 'lucide-react';
import './landing.css';

const workspace = '/app/sablon-jaya';
const webChat = '/c/sablon-jaya';
const sections = [
  { name: 'Produk', path: '#produk' },
  { name: 'Cara kerja', path: '#cara-kerja' },
  { name: 'Untuk bisnis', path: '#untuk-bisnis' },
  { name: 'FAQ', path: '#faq' },
];
const demoStages = [
  { name: 'Pertanyaan', icon: MessageCircle },
  { name: 'Cek katalog', icon: Search },
  { name: 'Balasan', icon: Check },
];
const capabilities = [
  { name: 'Web Chat', icon: MessagesSquare, href: webChat },
  { name: 'Katalog produk', icon: Boxes, href: workspace + '/products' },
  { name: 'FAQ bisnis', icon: BookOpen, href: workspace + '/knowledge' },
  { name: 'Playground', icon: FlaskConical, href: workspace + '/playground' },
  { name: 'Multi-workspace', icon: Building2, href: '/workspaces' },
];
const workflow = [
  {
    title: 'Siapkan informasi bisnis',
    description: 'Simpan harga, varian, minimum pesanan, dan pertanyaan yang sering diajukan pelanggan.',
    field: 'Katalog Sablon Jaya',
    detail: 'Kaos Cotton Combed 30s',
    value: 'Rp65.000 / pcs',
    note: 'Minimum pesanan 12 pcs',
    icon: Boxes,
    href: workspace + '/products',
  },
  {
    title: 'Uji jawaban sebelum mencoba',
    description: 'Kirim pertanyaan di playground dan lihat katalog atau FAQ yang dirujuk asisten.',
    field: 'Uji pertanyaan pelanggan',
    detail: 'Berapa harga 25 kaos 30s?',
    value: 'Rp1.625.000',
    note: '25 pcs × Rp65.000',
    icon: FlaskConical,
    href: workspace + '/playground',
  },
  {
    title: 'Lihat pengalaman pelanggan',
    description: 'Buka Web Chat demo dan coba alur yang dilihat pelanggan dari HP atau desktop.',
    field: 'Web Chat Sablon Jaya',
    detail: 'Berapa lama pengerjaannya?',
    value: '5–7 hari kerja',
    note: 'FAQ Sablon Jaya',
    icon: Globe2,
    href: webChat,
  },
];
const productTour = [
  {
    id: 'katalog', label: 'Katalog', icon: Boxes, heading: 'Harga yang bisa dirujuk asisten.',
    description: 'Kelola produk, varian, stok, dan harga bertingkat dari workspace bisnis.',
    href: workspace + '/products',
    entries: [
      ['Kaos Cotton Combed 30s', 'TS-30S', 'Rp65.000'],
      ['Kaos Cotton Combed 24s', 'TS-24S', 'Rp72.000'],
      ['Totebag Kanvas', 'TB-CANVAS', 'Rp38.000'],
    ],
  },
  {
    id: 'pengetahuan', label: 'FAQ', icon: BookOpen, heading: 'Jawaban dari informasi bisnis.',
    description: 'Atur pertanyaan umum, jam operasional, dan ketentuan pemesanan untuk tim Anda.',
    href: workspace + '/knowledge',
    entries: [
      ['Berapa lama pengerjaannya?', 'Estimasi', 'Terpublikasi'],
      ['Kapan jam operasionalnya?', 'Jam buka', 'Terpublikasi'],
      ['Bagaimana cara memesan?', 'Pemesanan', 'Terpublikasi'],
    ],
  },
  {
    id: 'playground', label: 'Playground', icon: FlaskConical, heading: 'Lihat apa yang dijawab asisten.',
    description: 'Ujilah pertanyaan seputar harga atau pesanan dan periksa sumber jawabannya.',
    href: workspace + '/playground',
    entries: [
      ['Berapa harga 25 kaos 30s?', 'Katalog', 'Dijawab'],
      ['Berapa lama pengerjaannya?', 'FAQ', 'Dijawab'],
      ['Apakah bisa minta diskon khusus?', 'Tindak lanjut', 'Perlu admin'],
    ],
  },
];
const lorem = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nunc vitae neque ac nulla tincidunt placerat.',
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec odio praesent libero.',
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed cursus ante dapibus diam.',
];
const commonQuestions = [
  { question: 'Apa yang bisa dicoba di demo?', answer: 'Buka workspace Sablon Jaya untuk melihat katalog, FAQ, dan playground. Di Web Chat, Anda bisa mencoba pertanyaan yang biasa diajukan pelanggan.' },
  { question: 'Dari mana asisten mengambil harga?', answer: 'Jawaban harga pada demo mengacu ke katalog Sablon Jaya. Harga dihitung dari jumlah pesanan dan tier harga yang cocok.' },
  { question: 'Apakah WhatsApp Business sudah tersedia?', answer: 'Integrasi WhatsApp Business masih dalam pengembangan. Anda bisa mencoba alur percakapan melalui Web Chat.' },
];

function LandingBrand() {
  return <a className="agent-brand" href="/" aria-label="AgentWA beranda">
    <span className="agent-brand-icon"><MessageCircle size={23} strokeWidth={2.1} /></span><span>Agent<span>WA</span></span>
  </a>;
}

function LandingLink({ href, children, style = 'primary' }: { href: string; children: ReactNode; style?: 'primary' | 'outline' | 'dark' }) {
  return <a className={'agent-cta agent-cta-' + style} href={href}>{children}<ArrowUpRight size={17} /></a>;
}

function LandingHeader() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [open]);
  return <header className="agent-header">
    <div className="agent-container agent-nav">
      <LandingBrand />
      <nav className={'agent-nav-links' + (open ? ' is-open' : '')} id="agent-main-nav" aria-label="Navigasi utama">
        {sections.map(({ name, path }) => <a href={path} key={path} onClick={() => setOpen(false)}>{name}</a>)}
        <a className="agent-mobile-login" href="/login">Masuk <ArrowRight size={15} /></a>
      </nav>
      <div className="agent-nav-actions">
        <a className="agent-desktop-login" href="/login">Masuk</a>
        <LandingLink href={workspace}>Coba demo</LandingLink>
        <button ref={button} type="button" className="agent-icon-button agent-menu" aria-expanded={open}
          aria-label={open ? 'Tutup menu' : 'Buka menu'} aria-controls="agent-main-nav" onClick={() => setOpen(!open)}>
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </div>
  </header>;
}

function useMotionPreference() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}

function useLandingReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        (entry.target as HTMLElement).dataset.reveal = 'visible';
        observer.unobserve(entry.target);
      }
    }, { threshold: .12 });
    for (const item of root.current.querySelectorAll<HTMLElement>('[data-reveal]')) {
      if (item.getBoundingClientRect().top > innerHeight) item.dataset.reveal = 'waiting';
      observer.observe(item);
    }
    return () => observer.disconnect();
  }, []);
  return root;
}

function HeroDemo() {
  const [stage, setStage] = useState(0);
  const [replay, setReplay] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const frame = useRef<HTMLDivElement>(null);
  const reduced = useMotionPreference();
  const play = !paused && !reduced && inView;

  useEffect(() => {
    if (!frame.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: .15 });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  function choose(index: number) {
    setStage(index);
    setPaused(true);
  }
  return <div className="agent-hero-demo" ref={frame}>
    <div className="agent-orbit" aria-hidden="true" />
    <section className="agent-preview" aria-label="Simulasi percakapan AgentWA" data-paused={!play}>
      <div className="agent-preview-top">
        <div className="agent-preview-name"><span><MessageCircle size={17} /></span><div><strong>Sablon Jaya</strong><small>Simulasi Web Chat</small></div></div>
        <div className="agent-preview-controls">
          <button className="agent-icon-button" type="button" aria-label="Ulangi simulasi"
            onClick={() => { setStage(0); setReplay((value) => value + 1); setPaused(false); }}><RotateCcw size={16} /></button>
          {!reduced && <button className="agent-icon-button" type="button" aria-label={paused ? 'Putar simulasi' : 'Jeda simulasi'}
            onClick={() => setPaused(!paused)}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>}
        </div>
      </div>
      <div className="agent-preview-stage">
        <div className="agent-stage-content" key={stage + '-' + replay}>
          <div className="agent-preview-visitor"><span className="agent-visitor-avatar">D</span><div><small>Pelanggan</small><p>Berapa harga 25 kaos 30s?</p></div></div>
          {stage === 0 && <div className="agent-step-card agent-waiting">
            <span className="agent-step-glyph"><MessageCircle size={19} /></span>
            <div><strong>Pertanyaan masuk</strong><small>AgentWA menyiapkan balasan</small></div>
            <span className="agent-typing" aria-hidden="true"><i /><i /><i /></span>
          </div>}
          {stage === 1 && <div className="agent-step-card agent-searching">
            <span className="agent-step-glyph"><Package size={19} /></span>
            <div><strong>Kaos Cotton Combed 30s</strong><small>Produk ditemukan di katalog</small></div>
            <strong className="agent-preview-price">Rp65.000<small>/ pcs</small></strong>
          </div>}
          {stage === 2 && <div className="agent-step-card agent-response">
            <span className="agent-step-glyph"><Sparkles size={19} /></span>
            <div><strong>Rp1.625.000</strong><small>25 pcs × Rp65.000 · Sumber katalog</small></div>
            <span className="agent-step-verified"><Check size={17} /></span>
          </div>}
        </div>
      </div>
      <div className="agent-preview-timeline" aria-label="Tahap simulasi">
        {demoStages.map(({ name, icon: Icon }, index) => <button key={name} className="agent-preview-step" type="button"
          aria-pressed={stage === index} onClick={() => choose(index)}>
          <span className="agent-track"><i key={index === stage ? replay : undefined}
            onAnimationEnd={(event) => { if (play && index === stage && event.animationName === 'agent-progress') setStage((stage + 1) % demoStages.length); }} /></span><Icon size={15} />{name}
        </button>)}
      </div>
    </section>
    <a className="agent-hero-callout" href={webChat}><span><Send size={17} /></span><span><strong>Coba sendiri</strong><small>Buka Web Chat</small></span><ArrowUpRight size={15} /></a>
  </div>;
}

function CapabilityRibbon() {
  const [paused, setPaused] = useState(false);
  const reduced = useMotionPreference();
  return <div className="agent-ribbon">
    <div className="agent-container agent-ribbon-inner">
      <span className="agent-ribbon-label">Jelajahi AgentWA</span>
      <div className="agent-ribbon-window"><div className="agent-ribbon-track" data-paused={paused}>
        <div className="agent-ribbon-group">{capabilities.map(({ name, icon: Icon, href }) =>
          <a key={name} href={href}><Icon size={18} />{name}</a>)}</div>
        {!reduced && <div className="agent-ribbon-group agent-ribbon-copy" aria-hidden="true">{capabilities.map(({ name, icon: Icon }) =>
          <span key={name}><Icon size={18} />{name}</span>)}</div>}
      </div></div>
      {!reduced && <button type="button" className="agent-icon-button" aria-label={paused ? 'Putar daftar fitur' : 'Jeda daftar fitur'}
        onClick={() => setPaused(!paused)}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>}
    </div>
  </div>;
}

function Workflow() {
  const [selected, setSelected] = useState(0);
  const step = workflow[selected];
  const Icon = step.icon;
  return <section className="agent-container agent-section agent-workflow" id="cara-kerja">
    <div className="agent-workflow-copy" data-reveal="">
      <p className="agent-kicker">Cara kerja</p>
      <h2>Dari katalog<br />ke percakapan.</h2>
      <div className="agent-workflow-list">
        {workflow.map((item, index) => <div className="agent-workflow-item" key={item.title} data-open={index === selected}>
          <h3><button type="button" aria-expanded={index === selected} aria-controls={'agent-flow-' + index} onClick={() => setSelected(index)}>
            <span>0{index + 1}</span>{item.title}<ChevronDown size={18} />
          </button></h3>
          <div className="agent-flow-detail" id={'agent-flow-' + index} inert={index !== selected} aria-hidden={index !== selected}>
            <div><p>{item.description}</p></div>
          </div>
        </div>)}
      </div>
    </div>
    <div className="agent-workflow-visual" data-reveal="">
      <div className="agent-workflow-demo" key={step.title}>
        <div className="agent-flow-top"><span><Icon size={22} /></span><p>{step.field}</p></div>
        <div className="agent-flow-card"><p>{step.detail}</p><strong>{step.value}</strong><small><Check size={15} />{step.note}</small></div>
        <a href={step.href} className="agent-inline-link">Lihat di demo <ArrowUpRight size={15} /></a>
      </div>
    </div>
  </section>;
}

function ProductTour() {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = productTour.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setSelected(next);
    tabs.current[next]?.focus();
  }
  return <section className="agent-product-section" id="produk">
    <div className="agent-container agent-section">
      <div className="agent-section-heading" data-reveal=""><div><p className="agent-kicker">Tur produk</p><h2>Kenali workspace AgentWA.</h2></div>
        <p>Jelajahi katalog, FAQ bisnis, dan playground dengan data demo Sablon Jaya.</p></div>
      <div className="agent-tour" data-reveal="">
        <div className="agent-tour-tabs" role="tablist" aria-label="Fitur workspace">
          {productTour.map(({ id, label, icon: Icon }, index) => <button key={id} ref={(element) => { tabs.current[index] = element; }}
            id={'agent-tab-' + id} type="button" role="tab" aria-selected={selected === index} tabIndex={selected === index ? 0 : -1}
            aria-controls={'agent-tour-' + id} onClick={() => setSelected(index)} onKeyDown={(event) => onTabKey(event, index)}>
            <Icon size={18} />{label}
          </button>)}
        </div>
        {productTour.map((item, index) => <div key={item.id} className="agent-tour-panel" id={'agent-tour-' + item.id} role="tabpanel"
          aria-labelledby={'agent-tab-' + item.id} hidden={selected !== index} tabIndex={0}>
          <div className="agent-tour-copy"><h3>{item.heading}</h3><p>{item.description}</p>
            <LandingLink href={item.href} style="dark">Buka {item.label}</LandingLink></div>
          <div className="agent-tour-preview">
            <div className="agent-tour-preview-head"><span><item.icon size={18} /></span><div><strong>{item.label}</strong><small>Sablon Jaya</small></div></div>
            <ul>{item.entries.map(([name, meta, value]) => <li key={name}><div><strong>{name}</strong><small>{meta}</small></div><span>{value}</span></li>)}</ul>
          </div>
        </div>)}
      </div>
    </div>
  </section>;
}

function UseCases() {
  return <section id="untuk-bisnis" className="agent-container agent-section">
    <div className="agent-section-heading" data-reveal=""><div><p className="agent-kicker">Untuk bisnis</p><h2>Sesuaikan dengan cara Anda melayani.</h2></div>
      <p>{lorem[0]}</p></div>
    <div className="agent-use-cases" data-reveal="">
      <article className="agent-use-photo"><div><span><Shirt size={19} /></span><h3>Sablon & konveksi</h3>
        <p>Contoh pertanyaan tentang bahan, jumlah pesanan, dan estimasi pengerjaan.</p>
        <a href={webChat} className="agent-inline-link">Coba contoh percakapan <ArrowUpRight size={15} /></a></div></article>
      <article className="agent-use-card"><span><Package size={22} /></span><h3>Toko online</h3><p>{lorem[1]}</p></article>
      <article className="agent-use-card"><span><CircleHelp size={22} /></span><h3>Bisnis jasa</h3><p>{lorem[2]}</p></article>
    </div>
  </section>;
}

function LandingFaq() {
  return <section className="agent-faq-section" id="faq"><div className="agent-container agent-section agent-faq">
    <div data-reveal=""><p className="agent-kicker">FAQ</p><h2>Pertanyaan umum.</h2></div>
    <div className="agent-faq-list" data-reveal="">{commonQuestions.map(({ question, answer }) => <details key={question}>
      <summary>{question}<Plus size={21} /></summary><p>{answer}</p>
    </details>)}</div>
  </div></section>;
}

export function LandingPage() {
  const root = useLandingReveal();
  return <div className="agent-landing" id="agent-top" ref={root}>
    <a className="agent-skip" href="#agent-main">Lewati ke konten</a>
    <LandingHeader />
    <main id="agent-main">
      <section className="agent-hero">
        <div className="agent-container agent-hero-inner">
          <div className="agent-hero-copy">
            <p className="agent-kicker"><span />Layanan pelanggan untuk UMKM</p>
            <h1>Pertanyaan pelanggan,<br /><em>terjawab dari satu tempat.</em></h1>
            <p className="agent-hero-description">Kelola katalog dan FAQ bisnis Anda. Bantu pelanggan menemukan jawaban harga dan pemesanan melalui Web Chat.</p>
            <div className="agent-hero-links"><LandingLink href={workspace}>Buka workspace demo</LandingLink>
              <a href="#produk" className="agent-cta agent-cta-outline">Jelajahi produk <ArrowDown size={17} /></a></div>
          </div>
          <HeroDemo />
        </div>
      </section>
      <CapabilityRibbon />
      <Workflow />
      <ProductTour />
      <UseCases />
      <LandingFaq />
      <section className="agent-close"><div className="agent-container agent-close-inner" data-reveal="">
        <div><h2>Coba alur AgentWA.</h2><p>Lihat bagaimana asisten menjawab pertanyaan menggunakan katalog dan FAQ Sablon Jaya.</p></div>
        <LandingLink href={webChat}>Coba Web Chat</LandingLink>
      </div></section>
    </main>
    <footer className="agent-footer"><div className="agent-container"><LandingBrand />
      <nav aria-label="Navigasi footer"><a href="#produk">Produk</a><a href="#faq">FAQ</a><a href="/login">Masuk</a></nav>
      <a className="agent-inline-link" href="#agent-top">Kembali ke atas <ArrowUpRight size={16} /></a></div></footer>
  </div>;
}

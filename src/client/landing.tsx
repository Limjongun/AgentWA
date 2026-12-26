import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowDown, ArrowUp, ArrowUpRight, BookOpen, Boxes, ChevronDown, ClipboardCheck, FlaskConical,
  Package, Shirt, Wrench,
} from 'lucide-react';
import { rupiah } from '../shared/catalog';
import { Brand } from './brand';
import './landing.css';

const tour = [
  {
    id: 'catalog', label: 'Katalog', icon: Boxes, title: 'Simpan harga sampai ke tingkat grosir.',
    description: 'Atur harga dasar dan minimum pemesanan per produk. Tambahkan harga bertingkat saat jumlah pesanan memengaruhi harga satuan.',
    details: [
      ['Nama, SKU, dan varian', 'Bedakan produk yang mirip dan mudahkan pencarian.'],
      ['Harga dan batas pesanan', 'Tetapkan satuan harga dan jumlah minimum.'],
      ['Harga bertingkat', 'Atur harga satuan yang berlaku mulai jumlah tertentu.'],
    ],
  },
  {
    id: 'knowledge', label: 'FAQ', icon: BookOpen, title: 'Siapkan jawaban yang bisa ditinjau tim.',
    description: 'Tulis jawaban soal cara pesan, pengiriman, atau kebijakan usaha. Tentukan siapa yang boleh melihat isinya.',
    details: [
      ['Draf', 'Siapkan jawaban dan cek kembali isinya.'],
      ['Publik dan terbit', 'Bisa dipakai saat uji jawaban standar.'],
      ['Internal atau rahasia', 'Visibilitas untuk materi dengan akses terbatas.'],
    ],
  },
  {
    id: 'preview', label: 'Uji jawaban', icon: FlaskConical, title: 'Periksa harga dan sumber sebelum dipakai.',
    description: 'Ajukan pertanyaan di workspace untuk melihat jawaban dan sumbernya. Kalkulator ini memperlihatkan cara total dihitung setelah harga satuan ditentukan.',
    details: [],
  },
];

const steps = [
  { icon: Boxes, title: 'Buat workspace', detail: 'Masuk dengan Google dan beri workspace nama bisnis Anda.' },
  { icon: BookOpen, title: 'Isi data bisnis', detail: 'Tambahkan produk, ketentuan pemesanan, dan jawaban FAQ yang sering dibutuhkan.' },
  { icon: ClipboardCheck, title: 'Periksa jawaban', detail: 'Coba pertanyaan pelanggan dan cocokkan hasilnya dengan sumber di workspace.' },
];

const useCases = [
  { icon: Shirt, name: 'Sablon & konveksi', detail: 'Simpan varian bahan, minimum pesanan, dan harga per jumlah.' },
  { icon: Package, name: 'Toko online', detail: 'Kelompokkan produk menurut SKU dan siapkan jawaban soal pemesanan atau pengiriman.' },
  { icon: Wrench, name: 'Bisnis jasa', detail: 'Catat paket layanan, ruang lingkup pekerjaan, dan jam operasional.' },
];

const questions = [
  ['Apakah WhatsApp sudah bisa disambungkan?', 'Integrasi WhatsApp sedang disiapkan. Saat ini, pemilik workspace dapat meninjau jawaban dari menu Uji jawaban.'],
  ['Bagaimana AgentWA menghitung harga grosir?', 'AgentWA memakai harga bertingkat yang sesuai dengan jumlah pesanan. Jika belum ada tingkat yang berlaku, sistem memakai harga dasar.'],
  ['FAQ mana yang dipakai untuk uji jawaban standar?', 'FAQ harus berstatus Publik dan terbit. Untuk katalog, produk harus berstatus Aktif.'],
  ['Siapa yang bisa mengelola data bisnis?', 'Pemilik workspace mengelola profil, katalog, FAQ, dan undangan. Agent mendapat akses ke workspace yang mengundangnya.'],
  ['Bisakah saya membuat workspace untuk bisnis lain?', 'Bisa. Satu akun Google bisa memiliki beberapa workspace, masing-masing dengan katalog, FAQ, dan anggota sendiri.'],
];

function QuoteCalculator() {
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const unitPrice = Number(price);
  const units = Number(quantity);
  const total = unitPrice * units;
  const ready = price !== '' && quantity !== '' && Number.isSafeInteger(unitPrice) && unitPrice >= 0 &&
    Number.isSafeInteger(units) && units > 0 && Number.isSafeInteger(total);
  return <div className="tour-calculator">
    <div className="tour-calculator-inputs">
      <label>Harga satuan (Rp)<input value={price} type="number" inputMode="numeric" min="0" step="1"
        onChange={(event) => setPrice(event.target.value)} /></label>
      <label>Jumlah pesanan<input value={quantity} type="number" inputMode="numeric" min="1" step="1"
        onChange={(event) => setQuantity(event.target.value)} /></label>
    </div>
    <div className="tour-total"><span>Total pesanan</span>
      <output aria-live="polite">{ready ? rupiah(total) : '—'}</output>
      {ready && <small>{units} × {rupiah(unitPrice)}</small>}
    </div>
  </div>;
}

function ProductTour() {
  const [selected, setSelected] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tour.length - 1;
    const next = { ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setSelected(next);
    buttons.current[next]?.focus();
  }

  return <section className="landing-tour landing-section" id="produk">
    <div className="landing-container" data-reveal="">
      <div className="landing-section-title"><h2>Kenali workspace AgentWA</h2>
        <p>Lihat cara katalog, FAQ, dan uji jawaban bekerja bersama.</p>
      </div>
      <div className="tour-card">
        <div className="tour-tabs" role="tablist" aria-label="Tur fitur">
          {tour.map(({ id, label, icon: Icon }, index) => <button type="button" role="tab" key={id}
            ref={(button) => { buttons.current[index] = button; }} id={'tour-tab-' + id}
            aria-selected={index === selected} aria-controls={'tour-panel-' + id} tabIndex={index === selected ? 0 : -1}
            onClick={() => setSelected(index)} onKeyDown={(event) => navigate(event, index)}>
            <Icon size={18} aria-hidden="true" />{label}
          </button>)}
        </div>
        {tour.map(({ id, title, description, details }, index) => <div key={id} id={'tour-panel-' + id}
          role="tabpanel" aria-labelledby={'tour-tab-' + id} tabIndex={0} className="tour-panel" hidden={index !== selected}>
          <div className="tour-copy"><h3>{title}</h3><p>{description}</p></div>
          {id === 'preview' ? <QuoteCalculator /> : <dl className="tour-details">
            {details.map(([name, detail]) => <div key={name}><dt>{name}</dt><dd>{detail}</dd></div>)}
          </dl>}
        </div>)}
      </div>
    </div>
  </section>;
}

export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current || !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.setAttribute('data-entered', '');
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: .12 });
    root.current.querySelectorAll('[data-reveal]').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return <div className="landing" id="atas" ref={root}>
    <a href="#konten" className="skip-link">Lewati ke konten</a>
    <header className="landing-header"><div className="landing-container landing-nav">
      <Brand />
      <nav aria-label="Navigasi utama">
        <a href="#produk">Produk</a><a href="#cara-kerja">Cara kerja</a><a href="#faq">FAQ</a>
      </nav>
      <a className="landing-login" href="/login">Masuk <ArrowUpRight size={16} aria-hidden="true" /></a>
    </div></header>
    <main id="konten">
      <section className="landing-hero">
        <div className="landing-container landing-hero-inner">
          <div className="landing-copy">
            <h1>Siapkan jawaban <em>dari data bisnis Anda.</em></h1>
            <p>Kelola harga, ketentuan pesanan, dan pertanyaan pelanggan di satu workspace. Periksa jawaban dan sumbernya sebelum Anda pakai untuk melayani.</p>
            <div className="landing-actions">
              <a className="button landing-primary" href="/workspaces">Buka workspace <ArrowUpRight size={17} aria-hidden="true" /></a>
              <a className="landing-secondary" href="#produk">Jelajahi fitur <ArrowDown size={17} aria-hidden="true" /></a>
            </div>
          </div>
          <div className="landing-hero-photo">
            <img src="/images/agentwa-sablon.webp" width="1150" height="767"
              alt="Ilustrasi pemilik usaha memeriksa kaus di ruang kerja sablon" fetchPriority="high" />
          </div>
        </div>
      </section>
      <section id="cara-kerja" className="landing-container landing-section landing-flow" data-reveal="">
        <div className="landing-section-title"><h2>Dari persiapan ke uji jawaban</h2></div>
        <ol>{steps.map(({ icon: Icon, title, detail }) => <li key={title}>
          <span className="flow-icon"><Icon size={23} aria-hidden="true" /></span>
          <div><h3>{title}</h3><p>{detail}</p></div>
        </li>)}</ol>
      </section>
      <ProductTour />
      <section id="untuk-bisnis" className="landing-container landing-section" data-reveal="">
        <div className="landing-section-title"><h2>Sesuaikan dengan bisnis Anda</h2></div>
        <div className="use-case-grid">{useCases.map(({ icon: Icon, name, detail }) => <article key={name}>
          <span className="flow-icon"><Icon size={23} aria-hidden="true" /></span><h3>{name}</h3><p>{detail}</p>
        </article>)}</div>
      </section>
      <section id="faq" className="landing-faq">
        <div className="landing-container landing-section landing-faq-inner" data-reveal="">
          <h2>Pertanyaan umum</h2>
          <div>{questions.map(([question, answer]) => <details key={question}>
            <summary>{question}<ChevronDown size={18} aria-hidden="true" /></summary><p>{answer}</p>
          </details>)}</div>
        </div>
      </section>
    </main>
    <footer className="landing-footer"><div className="landing-container">
      <Brand />
      <a href="#atas">Kembali ke atas <ArrowUp size={16} aria-hidden="true" /></a>
    </div></footer>
  </div>;
}

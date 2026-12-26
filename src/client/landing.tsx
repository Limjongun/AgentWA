import { ArrowUpRight, BookOpen, Boxes, ChevronDown, FlaskConical } from 'lucide-react';
import { Brand } from './brand';
import './landing.css';

export function LandingPage() {
  return <div className="landing">
    <a href="#konten" className="skip-link">Lewati ke konten</a>
    <header className="landing-header"><div className="landing-container landing-nav">
      <Brand />
      <nav aria-label="Navigasi utama">
        <a href="#cara-kerja">Cara kerja</a>
        <a href="#faq">FAQ</a>
      </nav>
    </div></header>
    <main id="konten">
      <section className="landing-hero">
        <div className="landing-container landing-hero-inner">
          <div className="landing-copy">
            <h1>Siapkan jawaban <em>dari data bisnis Anda.</em></h1>
            <p>Taruh harga, ketentuan pesanan, dan pertanyaan yang sering masuk di satu tempat. Uji jawabannya sebelum dipakai melayani pelanggan.</p>
            <a className="button landing-primary" href="/workspaces">Buka workspace <ArrowUpRight size={17} /></a>
          </div>
          <img src="/images/agentwa-sablon.webp" width="1150" height="767" alt="Ilustrasi pemilik usaha memeriksa kaus di ruang kerja sablon" fetchPriority="high" />
        </div>
      </section>
      <section id="cara-kerja" className="landing-container landing-flow">
        <h2>Mulai dari yang sering ditanya</h2>
        <ol>
          <li><span className="flow-icon"><Boxes size={23} aria-hidden="true" /></span>
            <h3>Masukkan produk</h3><p>Catat harga, minimum pesanan, dan harga grosir di katalog.</p></li>
          <li><span className="flow-icon"><BookOpen size={23} aria-hidden="true" /></span>
            <h3>Tambahkan FAQ</h3><p>Tulis jawaban untuk hal yang sering berulang, seperti jam operasional atau cara pesan.</p></li>
          <li><span className="flow-icon"><FlaskConical size={23} aria-hidden="true" /></span>
            <h3>Periksa sumber jawaban</h3><p>Ajukan pertanyaan dari workspace dan lihat produk atau FAQ yang dipakai.</p></li>
        </ol>
      </section>
      <section id="faq" className="landing-faq">
        <div className="landing-container landing-faq-inner">
          <h2>Pertanyaan umum</h2>
          <div>
            <details><summary>Apakah WhatsApp sudah bisa disambungkan?<ChevronDown size={17} /></summary>
              <p>Integrasi WhatsApp sedang disiapkan. Anda bisa menguji jawaban terlebih dahulu di workspace.</p></details>
            <details><summary>Siapa yang dapat mengubah isi workspace?<ChevronDown size={17} /></summary>
              <p>Pemilik workspace mengelola profil, katalog, FAQ, dan undangan. Agent hanya mendapat akses ke workspace yang mengundangnya.</p></details>
          </div>
        </div>
      </section>
    </main>
  </div>;
}

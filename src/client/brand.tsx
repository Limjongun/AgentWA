import { MessageCircle } from 'lucide-react';

export function Brand() {
  return <a className="brand" href="/" aria-label="Beranda AgentWA">
    <span className="brand-icon"><MessageCircle size={21} aria-hidden="true" /></span>
    <span>Agent<span className="brand-suffix">WA</span></span>
  </a>;
}

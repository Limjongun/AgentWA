export type Product = {
  id: string;
  sku: string;
  name: string;
  variant: string;
  basePrice: number | null;
  minOrder: number;
};

export type Faq = { id: string; title: string; body: string };
export type DemoData = {
  business: { name: string; slug: string; timezone: string };
  products: Product[];
  faqs: Faq[];
};

export type DemoReply = {
  text: string;
  source: 'catalog' | 'faq' | 'clarification' | 'handoff';
  evidenceId?: string;
};

export const demoQuestions = [
  'Berapa harga 25 kaos 30s?',
  'Berapa lama pengerjaannya?',
  'Kapan jam operasionalnya?',
  'Apakah bisa minta diskon khusus?',
];

export const rupiah = (amount: number) => 'Rp' + new Intl.NumberFormat('id-ID').format(amount);

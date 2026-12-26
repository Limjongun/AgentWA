export type CatalogReply = {
  text: string;
  source?: { type: 'faq' | 'product'; id: string; name: string };
};

export type PreviewConfiguration =
  | { engine: 'workers-ai' | 'deepseek'; model: string }
  | { engine: null; model: null };

const idr = new Intl.NumberFormat('id-ID');
export const rupiah = (amount: number) => 'Rp' + idr.format(amount);

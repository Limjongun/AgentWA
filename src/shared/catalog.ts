export type CatalogReply = {
  text: string;
  source?: { type: 'faq' | 'product'; id: string; name: string };
};

const idr = new Intl.NumberFormat('id-ID');
export const rupiah = (amount: number) => 'Rp' + idr.format(amount);

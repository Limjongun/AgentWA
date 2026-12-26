import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BookOpen, Boxes, Plus, Trash2 } from 'lucide-react';
import { rupiah } from '../shared/catalog';
import { Alert, api, errorText } from './account-api';

type Row = { id: string };
type Page<T> = { items: T[]; nextCursor: string | null };
type FaqDraft = { title: string; body: string; visibility: 'public' | 'internal' | 'secret'; published: boolean };
type ProductDraft = {
  sku: string; name: string; variant: string; description: string; basePrice: string; stockQty: string;
  minOrder: string; active: boolean; aliases: string; priceTiers: { minQty: string; unitPrice: string }[];
};
const visibilityLabel = { public: 'Publik', internal: 'Internal', secret: 'Rahasia' } as const;
type Faq = Row & FaqDraft;
type Product = Row & {
  sku: string; name: string; variant: string; description: string; basePrice: number | null; stockQty: number | null;
  minOrder: number; active: boolean; aliases: string[]; priceTiers: { minQty: number; unitPrice: number }[];
};
const emptyFaq: FaqDraft = { title: '', body: '', visibility: 'internal', published: false };
const emptyProduct: ProductDraft = {
  sku: '', name: '', variant: '', description: '', basePrice: '', stockQty: '', minOrder: '1', active: false, aliases: '', priceTiers: [],
};

function useRecords<T extends Row>(path: string) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api<Page<T>>(path, { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      setItems(data.items);
      setCursor(data.nextCursor);
      setLoading(false);
    }).catch((failure) => {
      if (controller.signal.aborted) return;
      setError(errorText(failure));
      setLoading(false);
    });
    return () => controller.abort();
  }, [path, version]);

  async function more() {
    if (!cursor || loading) return;
    setLoading(true);
    setError('');
    try {
      const data = await api<Page<T>>(path + '?cursor=' + encodeURIComponent(cursor));
      setItems((current) => [...current, ...data.items]);
      setCursor(data.nextCursor);
    } catch (failure) { setError(errorText(failure)); }
    finally { setLoading(false); }
  }
  return { items, cursor, loading, error, more, reload: () => setVersion((current) => current + 1) };
}

function EditorPanel({ heading, description, add, onAdd, children }: {
  heading: string; description: string; add: string; onAdd?: () => void; children: ReactNode;
}) {
  return <section className="panel">
    <div className="panel-header editor-header"><div><h2>{heading}</h2><p>{description}</p></div>
      {onAdd && <button className="button button-primary" onClick={onAdd}><Plus size={16} />{add}</button>}
    </div>
    {children}
  </section>;
}

function ListStatus({ loading, empty, error, cursor, more }: {
  loading: boolean; empty: string; error: string; cursor: string | null; more: () => void;
}) {
  return <>
    {error && <Alert>{error}</Alert>}
    {loading && <p className="account-body" role="status">Memuat data…</p>}
    {!loading && !error && empty && <p className="account-body">{empty}</p>}
    {cursor && <div className="account-body"><button className="button button-secondary" disabled={loading} onClick={more}>Muat lainnya</button></div>}
  </>;
}

function useSave(path: string, editing: string | undefined, reset: () => void, reload: () => void) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function save(data: unknown) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api(path + (editing ? '/' + editing : ''), { method: editing ? 'PATCH' : 'POST', data });
      reset();
      setNotice('Perubahan tersimpan.');
      reload();
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  async function remove(id: string, name: string, archive = false) {
    if (!confirm(`${archive ? 'Arsipkan' : 'Hapus'} ${name}?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(path + '/' + id, { method: 'DELETE' });
      if (editing === id) reset();
      setNotice(archive ? 'Produk diarsipkan.' : 'FAQ dihapus.');
      reload();
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  return { save, remove, error, busy, notice, clear: () => { setError(''); setNotice(''); } };
}

export function FaqEditor({ root }: { root: string }) {
  const path = root + '/knowledge';
  const list = useRecords<Faq>(path);
  const [draft, setDraft] = useState(emptyFaq);
  const [editing, setEditing] = useState<string>();
  const [open, setOpen] = useState(false);
  function reset() { setEditing(undefined); setDraft(emptyFaq); setOpen(false); }
  const state = useSave(path, editing, reset, list.reload);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void state.save(draft);
  }
  return <div className={open ? 'account-grid record-grid' : ''}>
    <EditorPanel heading="FAQ" description="Kelola pertanyaan, jawaban, dan visibilitas." add="Tambah FAQ"
      onAdd={open || state.busy ? undefined : () => { state.clear(); setOpen(true); }}>
      <Alert>{!open && state.error}</Alert>
      {state.notice && <p className="account-body" role="status">{state.notice}</p>}
      {list.items.map((item) => <div className="team-row record-row" key={item.id}>
        <div className="record-main"><span className="account-glyph record-glyph"><BookOpen size={19} aria-hidden="true" /></span>
          <div className="record-copy">
            <strong>{item.title}</strong><p className="record-excerpt">{item.body}</p>
            <span className={'state-label' + (item.published ? ' state-active' : '')}>{item.published ? 'Terbit' : 'Draf'} · {visibilityLabel[item.visibility]}</span>
          </div>
        </div>
        <div className="row-actions"><button className="button button-secondary" disabled={open || state.busy} onClick={() => {
          state.clear(); setEditing(item.id); setDraft({ title: item.title, body: item.body, visibility: item.visibility, published: item.published }); setOpen(true);
        }}>Edit</button>
          <button className="button button-secondary" disabled={open || state.busy} aria-label={'Hapus ' + item.title} onClick={() => void state.remove(item.id, item.title)}><Trash2 size={16} /></button></div>
      </div>)}
      <ListStatus loading={list.loading} empty={list.items.length ? '' : 'Belum ada FAQ.'} error={list.error} cursor={list.cursor} more={() => void list.more()} />
    </EditorPanel>
    {open && <section className="panel"><div className="panel-header"><h2>{editing ? 'Edit FAQ' : 'FAQ baru'}</h2></div>
      <form className="account-form" onSubmit={submit}>
        <label>Pertanyaan<input autoFocus required maxLength={180} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <label>Jawaban<textarea required maxLength={4000} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} /></label>
        <label>Visibilitas<select value={draft.visibility} onChange={(event) => setDraft({ ...draft, visibility: event.target.value as FaqDraft['visibility'] })}>
          <option value="internal">Internal</option><option value="public">Publik</option><option value="secret">Rahasia</option></select></label>
        <label className="check-label"><input type="checkbox" checked={draft.published} onChange={(event) => setDraft({ ...draft, published: event.target.checked })} /> Tandai terpublikasi</label>
        <Alert>{state.error}</Alert>
        <div className="row-actions"><button className="button button-primary" type="submit" disabled={state.busy}>Simpan FAQ</button>
          <button className="button button-secondary" type="button" disabled={state.busy} onClick={() => { state.clear(); reset(); }}>Batal</button></div>
      </form>
    </section>}
  </div>;
}

const asOptional = (value: string) => value === '' ? null : Number(value);
export function CatalogEditor({ root }: { root: string }) {
  const path = root + '/products';
  const list = useRecords<Product>(path);
  const [draft, setDraft] = useState(emptyProduct);
  const [editing, setEditing] = useState<string>();
  const [open, setOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');
  function reset() { setEditing(undefined); setDraft(emptyProduct); setOpen(false); }
  const state = useSave(path, editing, reset, list.reload);
  const disabled = editLoading || state.busy;
  function field<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  async function edit(id: string) {
    state.clear();
    setEditError('');
    setEditLoading(true);
    try {
      const item = await api<Product>(path + '/' + id);
      setEditing(item.id);
      setDraft({
        sku: item.sku, name: item.name, variant: item.variant, description: item.description,
        basePrice: item.basePrice?.toString() ?? '', stockQty: item.stockQty?.toString() ?? '',
        minOrder: String(item.minOrder), active: item.active, aliases: item.aliases.join(', '),
        priceTiers: item.priceTiers.map((tier) => ({ minQty: String(tier.minQty), unitPrice: String(tier.unitPrice) })),
      });
      setOpen(true);
    } catch (failure) { setEditError(errorText(failure)); }
    finally { setEditLoading(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEditError('');
    void state.save({
      ...draft, basePrice: asOptional(draft.basePrice), stockQty: asOptional(draft.stockQty), minOrder: Number(draft.minOrder),
      aliases: draft.aliases.split(',').map((alias) => alias.trim()).filter(Boolean),
      priceTiers: draft.priceTiers.map((tier) => ({ minQty: Number(tier.minQty), unitPrice: Number(tier.unitPrice) })),
    });
  }
  return <div className={open ? 'account-grid record-grid' : ''}>
    <EditorPanel heading="Katalog" description="Kelola harga, varian, stok, dan minimum pesanan." add="Tambah produk"
      onAdd={open || disabled ? undefined : () => { state.clear(); setEditError(''); setOpen(true); }}>
      <Alert>{editError || (!open && state.error)}</Alert>
      {state.notice && <p className="account-body" role="status">{state.notice}</p>}
      {list.items.map((item) => <div className="team-row record-row" key={item.id}>
        <div className="record-main"><span className="account-glyph record-glyph"><Boxes size={19} aria-hidden="true" /></span>
          <div className="record-copy"><strong>{item.name}</strong><small>{item.sku}{item.variant && ' · ' + item.variant}</small>
            <div className="record-meta">
              <span className={'state-label' + (item.active ? ' state-active' : '')}>{item.active ? 'Aktif' : 'Draf'}</span>
              <span>{item.basePrice === null ? 'Harga belum diisi' : rupiah(item.basePrice)}</span>
              <span>Min. {item.minOrder}</span>
              {item.stockQty !== null && <span>Stok {item.stockQty}</span>}
            </div>
          </div>
        </div>
        <div className="row-actions"><button className="button button-secondary" disabled={open || disabled} onClick={() => void edit(item.id)}>Edit</button>
          <button className="button button-secondary" disabled={open || disabled} aria-label={'Arsipkan ' + item.name} onClick={() => void state.remove(item.id, item.name, true)}><Trash2 size={16} /></button></div>
      </div>)}
      <ListStatus loading={list.loading} empty={list.items.length ? '' : 'Belum ada produk.'} error={list.error} cursor={list.cursor} more={() => void list.more()} />
    </EditorPanel>
    {open && <section className="panel"><div className="panel-header"><h2>{editing ? 'Edit produk' : 'Produk baru'}</h2></div>
      <form className="account-form" onSubmit={submit}>
        <label>Nama produk<input autoFocus required maxLength={150} value={draft.name} onChange={(event) => field('name', event.target.value)} /></label>
        <div className="form-grid"><label>SKU<input required maxLength={60} pattern="[A-Za-z0-9._\-]+" value={draft.sku} onChange={(event) => field('sku', event.target.value)} /></label>
          <label>Varian<input maxLength={100} value={draft.variant} onChange={(event) => field('variant', event.target.value)} /></label></div>
        <label>Deskripsi<textarea maxLength={2000} value={draft.description} onChange={(event) => field('description', event.target.value)} /></label>
        <div className="form-grid"><label>Harga (Rp)<input type="number" min="0" max="1000000000000" value={draft.basePrice} onChange={(event) => field('basePrice', event.target.value)} /></label>
          <label>Stok<input type="number" min="0" max="1000000" value={draft.stockQty} onChange={(event) => field('stockQty', event.target.value)} /></label>
          <label>Min. pesanan<input required type="number" min="1" max="1000000" value={draft.minOrder} onChange={(event) => field('minOrder', event.target.value)} /></label></div>
        <label>Kata pencarian, pisahkan dengan koma<input maxLength={1220} value={draft.aliases} onChange={(event) => field('aliases', event.target.value)} /></label>
        <fieldset className="tier-fieldset"><legend>Harga bertingkat</legend>
          {draft.priceTiers.map((tier, index) => <div className="tier-row" key={index}>
            <label>Min. jumlah<input required type="number" min="1" max="1000000" value={tier.minQty} onChange={(event) => field('priceTiers', draft.priceTiers.map((row, current) => current === index ? { ...row, minQty: event.target.value } : row))} /></label>
            <label>Harga/unit (Rp)<input required type="number" min="0" max="1000000000000" value={tier.unitPrice} onChange={(event) => field('priceTiers', draft.priceTiers.map((row, current) => current === index ? { ...row, unitPrice: event.target.value } : row))} /></label>
            <button className="button button-secondary" type="button" aria-label={'Hapus harga bertingkat ' + (index + 1)} onClick={() => field('priceTiers', draft.priceTiers.filter((_, current) => current !== index))}><Trash2 size={16} /></button></div>)}
          <button className="button button-secondary" type="button" disabled={draft.priceTiers.length >= 20 || disabled} onClick={() => field('priceTiers', [...draft.priceTiers, { minQty: '', unitPrice: '' }])}><Plus size={16} />Tambah harga bertingkat</button></fieldset>
        <label className="check-label"><input type="checkbox" checked={draft.active} onChange={(event) => field('active', event.target.checked)} /> Produk aktif</label>
        <Alert>{state.error}</Alert>
        <div className="row-actions"><button className="button button-primary" disabled={disabled} type="submit">Simpan produk</button>
          <button className="button button-secondary" disabled={disabled} type="button" onClick={() => { state.clear(); reset(); }}>Batal</button></div>
      </form>
    </section>}
  </div>;
}

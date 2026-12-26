import { useState } from 'react';
import { Alert, api, errorText, useApi } from './account-api';
import { whatsappWebhookPath, type WhatsAppConnectionStatus } from '../shared/whatsapp';

const receiptDate = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta',
});

export function WhatsAppConnection({ root }: { root: string }) {
  const path = root + '/whatsapp';
  const { data, error, setData } = useApi<WhatsAppConnectionStatus>(path);
  const [failure, setFailure] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const callback = new URL(whatsappWebhookPath, location.origin).href;

  async function refresh() {
    setRefreshing(true);
    setFailure('');
    try { setData(await api<WhatsAppConnectionStatus>(path)); }
    catch (cause) { setFailure(errorText(cause)); }
    finally { setRefreshing(false); }
  }

  return <section className="panel">
    <div className="panel-header"><div><h2>WhatsApp Business</h2><p>Uji penerimaan pesan dari satu nomor Meta.</p></div></div>
    <div className="account-form">
      {!data && !error && <p role="status">Memeriksa koneksi…</p>}
      {data && !data.available && <p role="status">Uji nomor WhatsApp belum tersedia untuk workspace ini.</p>}
      {data?.available && <>
        <label>Callback URL<input readOnly value={callback} onFocus={(event) => event.target.select()} /></label>
        <p className="field-help">Daftarkan URL dan Verify Token di Meta, lalu aktifkan langganan <code>messages</code>.</p>
        <p className="account-info" role="status">{data.lastReceiptAt
          ? `Pesan uji pertama diterima ${receiptDate.format(new Date(data.lastReceiptAt))} WIB.`
          : data.configured ? 'Menunggu pesan dari nomor uji yang terdaftar.' : 'Menunggu ID nomor dan pengaturan webhook Meta di Cloudflare.'}</p>
        <button type="button" className="button button-secondary" disabled={refreshing} onClick={() => void refresh()}>
          {refreshing ? 'Memeriksa…' : 'Periksa koneksi'}
        </button>
      </>}
      <Alert>{failure || (!data && error)}</Alert>
    </div>
  </section>;
}

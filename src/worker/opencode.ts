import { ApiError, type ApiEnv, type Workspace } from './api';
import { readReference, referenceMessages, type Candidate } from './draft-preview';

export const OPEN_CODE_MODEL = 'deepseek-v4.1-flash';
const endpoint = 'https://opencode.ai/inference/openai/v1/chat/completions';

export function openCodePreviewKey(env: ApiEnv['Bindings'], workspace: Workspace) {
  if (workspace.id === env.OPENCODE_PREVIEW_WORKSPACE_ID && workspace.status === 'draft' && workspace.role === 'owner') {
    return env.OPENCODE_API_KEY;
  }
}

export async function chooseReference(key: string, question: string, records: Candidate[], transport = fetch) {
  const offline = () => new ApiError(503, 'opencode_unavailable', 'DeepSeek sedang tidak dapat menjawab. Coba lagi nanti.');
  const response = await transport(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: OPEN_CODE_MODEL,
      messages: referenceMessages(question, records),
      response_format: { type: 'json_object' },
      thinking: { type: 'disabled' },
      max_tokens: 192,
      stream: false,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(12_000),
  }).catch(() => { throw offline(); });
  if (response.status === 402) throw new ApiError(503, 'opencode_balance_required', 'Saldo API OpenCode kosong. Uji DeepSeek tersedia setelah saldo diisi.');
  if (response.status === 429) throw new ApiError(503, 'opencode_limit', 'Batas penggunaan OpenCode tercapai. Coba lagi nanti.');
  if (response.status === 401 || response.status === 403) {
    throw new ApiError(503, 'opencode_access_denied', 'OpenCode tidak memberi akses ke model uji ini. Periksa konfigurasi akun OpenCode.');
  }
  if (!response.ok) throw offline();
  try {
    return readReference(await response.json());
  } catch {
    throw offline();
  }
}

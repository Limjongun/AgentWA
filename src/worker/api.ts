import type { Ai, D1Database } from '@cloudflare/workers-types';
import type { Context } from 'hono';
import { z } from 'zod';

export type Identity = { id: string; email: string };
export type TenantRole = 'owner' | 'agent';
export type Workspace = {
  id: string; slug: string; name: string; role: TenantRole; status: 'draft' | 'active';
};

export type ApiEnv = {
  Bindings: {
    DB: D1Database;
    AI?: Ai;
    OIDC_CLIENT_ID?: string;
    OIDC_CLIENT_SECRET?: string;
    OPENCODE_API_KEY?: string;
    OPENCODE_PREVIEW_WORKSPACE_ID?: string;
    WORKERS_AI_PREVIEW_WORKSPACE_ID?: string;
    META_WHATSAPP_TEST_WORKSPACE_ID?: string;
    META_WHATSAPP_BUSINESS_ACCOUNT_ID?: string;
    META_WHATSAPP_PHONE_NUMBER_ID?: string;
    META_WHATSAPP_VERIFY_TOKEN?: string;
    META_WHATSAPP_APP_SECRET?: string;
  };
  Variables: { requestId: string; identity: Identity; workspace: Workspace };
};
export type ApiContext = Context<ApiEnv>;

export class ApiError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 503, readonly code: string, message: string) {
    super(message);
  }
}

export async function input<T>(c: ApiContext, schema: z.ZodType<T>): Promise<T> {
  if (c.req.header('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'content_type', 'Gunakan application/json.');
  }
  const result = schema.safeParse(await c.req.json().catch(() => undefined));
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.join('.');
    throw new ApiError(400, 'invalid_input', field ? `${field}: ${issue.message}` : issue.message);
  }
  return result.data;
}

export function notFound(): never {
  throw new ApiError(404, 'not_found', 'Data tidak ditemukan.');
}

export function ownerOnly(c: ApiContext): void {
  if (c.get('workspace').role !== 'owner') {
    throw new ApiError(403, 'owner_required', 'Hanya owner workspace yang memiliki akses.');
  }
}

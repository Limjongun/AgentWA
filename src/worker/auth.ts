import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { ApiError, type ApiContext, type ApiEnv, type Identity } from './api';

const SESSION = '__Host-agentwa';
const OAUTH = '__Host-agentwa-oidc';
const CALLBACK = '/api/v1/auth/google/callback';
const GOOGLE_ISSUER = 'https://accounts.google.com';
const COOKIE_OPTIONS = { path: '/', secure: true, httpOnly: true, sameSite: 'Lax' } as const;
const SESSION_SECONDS = 60 * 60 * 12;
const OAUTH_SECONDS = 60 * 10;
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 5000 });

const base64url = (value: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(value)))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export const opaqueToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
export const expiry = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
export const hash = async (value: string) => base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
const isToken = (value: string | undefined): value is string => typeof value === 'string' && /^[\w-]{43}$/.test(value);

export async function verifyGoogleToken(token: string, clientId: string, nonce: string, keys: JWTVerifyGetKey = googleKeys) {
  const { payload } = await jwtVerify(token, keys, {
    issuer: [GOOGLE_ISSUER, 'accounts.google.com'],
    audience: clientId, algorithms: ['RS256'], requiredClaims: ['exp', 'iat', 'sub', 'nonce'],
    maxTokenAge: '10 minutes', clockTolerance: 30,
  });
  if (payload.nonce !== nonce || (payload.azp !== undefined && payload.azp !== clientId)
      || (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== clientId)
      || !payload.sub || typeof payload.email !== 'string' || payload.email.length > 254 || payload.email_verified !== true) {
    throw new Error('Identitas Google tidak valid.');
  }
  return { subject: payload.sub, email: payload.email.trim().toLowerCase() };
}

export async function readIdentity(c: ApiContext): Promise<Identity | null> {
  const token = getCookie(c, SESSION);
  if (!isToken(token)) return null;
  return c.env.DB.prepare(`SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND u.email IS NOT NULL`)
    .bind(await hash(token), new Date().toISOString()).first<Identity>();
}

async function beginSession(c: ApiContext, subject: string, email: string) {
  const token = opaqueToken();
  const previous = getCookie(c, SESSION);
  const now = new Date().toISOString();
  const statements = [
    c.env.DB.prepare(`INSERT INTO users (id, auth_issuer, auth_subject, email) VALUES (?, ?, ?, ?)
      ON CONFLICT(auth_issuer, auth_subject) DO UPDATE SET email = excluded.email`).bind(crypto.randomUUID(), GOOGLE_ISSUER, subject, email),
    c.env.DB.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at)
      SELECT ?, id, ? FROM users WHERE auth_issuer = ? AND auth_subject = ?`)
      .bind(await hash(token), expiry(SESSION_SECONDS), GOOGLE_ISSUER, subject),
    c.env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
  ];
  if (isToken(previous)) {
    statements.push(c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?').bind(now, await hash(previous)));
  }
  await c.env.DB.batch(statements);
  setCookie(c, SESSION, token, { ...COOKIE_OPTIONS, maxAge: SESSION_SECONDS });
}

const auth = new Hono<ApiEnv>();
auth.get('/status', (c) => c.json({ googleEnabled: Boolean(c.env.OIDC_CLIENT_ID && c.env.OIDC_CLIENT_SECRET) }));

auth.get('/google', async (c) => {
  const clientId = c.env.OIDC_CLIENT_ID;
  if (!clientId || !c.env.OIDC_CLIENT_SECRET) throw new ApiError(503, 'oidc_unconfigured', 'Login Google belum dikonfigurasi.');
  const state = opaqueToken();
  const nonce = opaqueToken();
  const verifier = opaqueToken();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM oidc_attempts WHERE expires_at <= ?').bind(new Date().toISOString()),
    c.env.DB.prepare('INSERT INTO oidc_attempts VALUES (?, ?, ?, ?)').bind(await hash(state), nonce, verifier, expiry(OAUTH_SECONDS)),
  ]);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId, redirect_uri: new URL(CALLBACK, c.req.url).href,
    response_type: 'code', scope: 'openid email', prompt: 'select_account', state, nonce,
    code_challenge: await hash(verifier), code_challenge_method: 'S256',
  }).toString();
  setCookie(c, OAUTH, state, { ...COOKIE_OPTIONS, maxAge: OAUTH_SECONDS });
  return c.redirect(url.href);
});

auth.get('/google/callback', async (c) => {
  c.header('Referrer-Policy', 'no-referrer');
  const cookie = getCookie(c, OAUTH);
  const state = c.req.query('state');
  if (!isToken(state) || state !== cookie) return c.redirect('/login?error=oauth');
  deleteCookie(c, OAUTH, COOKIE_OPTIONS);
  const attempt = await c.env.DB.prepare(`DELETE FROM oidc_attempts WHERE state_hash = ? AND expires_at > ?
    RETURNING nonce, verifier`).bind(await hash(state), new Date().toISOString()).first<{ nonce: string; verifier: string }>();
  const code = c.req.query('code');
  const { OIDC_CLIENT_ID: clientId, OIDC_CLIENT_SECRET: secret } = c.env;
  if (!attempt || !code || code.length > 2048 || c.req.query('error') || !clientId || !secret) {
    return c.redirect('/login?error=oauth');
  }
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code', code, code_verifier: attempt.verifier,
        client_id: clientId, client_secret: secret, redirect_uri: new URL(CALLBACK, c.req.url).href,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Google token exchange failed');
    const { id_token: token } = await response.json() as { id_token?: unknown };
    if (typeof token !== 'string') throw new Error('Invalid Google response');
    const identity = await verifyGoogleToken(token, clientId, attempt.nonce);
    await beginSession(c, identity.subject, identity.email);
    return c.redirect('/workspaces?login=1');
  } catch {
    return c.redirect('/login?error=oauth');
  }
});

auth.post('/logout', async (c) => {
  const token = getCookie(c, SESSION);
  if (isToken(token)) {
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?')
      .bind(new Date().toISOString(), await hash(token)).run();
  }
  deleteCookie(c, SESSION, COOKIE_OPTIONS);
  return c.json({ signedOut: true });
});

export default auth;

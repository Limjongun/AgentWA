import assert from 'node:assert/strict';
import test from 'node:test';
import { SignJWT, generateKeyPair } from 'jose';
import { hash, opaqueToken, verifyGoogleToken } from '../src/worker/auth';

test('opaque session tokens use 32 bytes and the database representation is hashed', async () => {
  const value = opaqueToken();
  assert.equal(Buffer.from(value, 'base64url').length, 32);
  assert.equal(await hash(value), await hash(value));
  assert.notEqual(value, await hash(value));
  assert.notEqual(value, opaqueToken());
});

test('Google login verifies signature, issuer, audience, nonce, email, and expiry', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = async () => publicKey;
  const client = 'unit-test.apps.googleusercontent.com';
  const nonce = 'expected-nonce';
  async function issue(options: {
    issuer?: string; audience?: string | string[]; nonce?: string; verified?: boolean; expires?: string | number; azp?: string;
  } = {}) {
    return new SignJWT({
      nonce: options.nonce ?? nonce, email: 'Unit@Test.Example', email_verified: options.verified ?? true, azp: options.azp,
    }).setProtectedHeader({ alg: 'RS256' })
      .setSubject('google-subject').setIssuer(options.issuer ?? 'https://accounts.google.com')
      .setAudience(options.audience ?? client)
      .setIssuedAt().setExpirationTime(options.expires ?? '5m').sign(privateKey);
  }
  const valid = await issue();
  assert.deepEqual(await verifyGoogleToken(valid, client, nonce, keys), { subject: 'google-subject', email: 'unit@test.example' });
  const other = await generateKeyPair('RS256');
  await assert.rejects(verifyGoogleToken(valid, client, nonce, async () => other.publicKey));
  for (const options of [
    { issuer: 'https://other.example' }, { audience: 'incorrect-client' }, { nonce: 'incorrect-nonce' },
    { verified: false }, { expires: 1 }, { azp: 'another-client' }, { audience: [client, 'another-client'] },
  ]) {
    await assert.rejects(verifyGoogleToken(await issue(options), client, nonce, keys));
  }
});

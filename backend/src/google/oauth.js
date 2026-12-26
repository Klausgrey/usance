// Google sign in, and the short lived access tokens we read calendars with.
import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { Problem } from '../problem.js';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.app.created'; // only calendars Usance made
const SCOPES = ['openid', 'email', CALENDAR_SCOPE].join(' ');
const REDIRECT = `${config.publicUrl}/api/auth/google/callback`;
const TIMEOUT_MS = 15_000;

/** Google no longer accepts what we have for this user, so they must sign in again. */
export class Disconnected extends Problem {
  constructor() { super('google_reconnect', { status: 409 }); }
}

async function tokens(params) {
  let response;
  try {
    response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ client_id: config.google.clientId, client_secret: config.google.clientSecret, ...params }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Problem('google_down', { status: 502 });
  }
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;
  if (data.error === 'invalid_grant') throw new Disconnected();
  console.error(`Google sign in: ${response.status} ${data.error}`); // never the tokens themselves
  throw new Problem('google_down', { status: 502 });
}

/** The values one sign in needs to remember until Google sends the person back. */
export const newAttempt = () => ({ state: randomBytes(24).toString('base64url'), verifier: randomBytes(48).toString('base64url') });

/** Where to send the person. `consent` makes Google ask again, the only way to get a new refresh token. */
export function signInUrl({ state, verifier }, { consent = false } = {}) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: REDIRECT,
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: consent ? 'consent' : 'select_account',
  });
  return url.href;
}

/** Swaps the code from Google for who the person is, and a refresh token if Google sent one. */
export async function finishSignIn(code, verifier) {
  const data = await tokens({ code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: REDIRECT });
  if (!data.scope?.split(' ').includes(CALENDAR_SCOPE)) throw new Problem('google_permission');
  // This came straight from Google over https, so its signature needs no second check.
  const who = JSON.parse(Buffer.from(data.id_token.split('.')[1], 'base64url'));
  if (who.aud !== config.google.clientId || !who.sub || !who.email || !who.email_verified) throw new Problem('google_failed');
  return { googleId: who.sub, email: who.email, refreshToken: data.refresh_token ?? null, accessToken: data.access_token };
}

/** A new access token, with the time it stops working. */
export async function refresh(refreshToken) {
  const data = await tokens({ refresh_token: refreshToken, grant_type: 'refresh_token' });
  return { token: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 };
}

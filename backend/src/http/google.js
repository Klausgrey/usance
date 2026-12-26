// The two pages of Google sign in: going there, and coming back.
import { config } from '../config.js';
import { finishSignIn, newAttempt, signInUrl } from '../google/oauth.js';
import { Problem } from '../problem.js';
import { startSession } from '../users/session.js';
import { hasGoogleToken, saveGoogleUser } from '../users/store.js';

const COOKIE = 'usance_google';
const options = { httpOnly: true, sameSite: 'lax', secure: config.publicUrl.startsWith('https:'), path: '/api/auth/google' };

function timeZone(name) {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: name }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

/** What we remembered in the browser when this sign in began. */
function readAttempt(req) {
  const text = req.headers.cookie?.match(/(?:^|;\s*)usance_google=([\w-]+)(?:;|$)/)?.[1];
  try {
    return JSON.parse(Buffer.from(text, 'base64url'));
  } catch {
    return null;
  }
}

export function googleRoutes(api, { tokenBox, google, sync }) {
  const go = (res, attempt, choices) => {
    res.cookie(COOKIE, Buffer.from(JSON.stringify(attempt)).toString('base64url'), { ...options, maxAge: 10 * 60_000 });
    res.redirect(signInUrl(attempt, choices));
  };

  api.get('/auth/google', (req, res) => {
    go(res, { ...newAttempt(), zone: timeZone(typeof req.query.zone === 'string' ? req.query.zone : 'UTC') });
  });

  api.get('/auth/google/callback', async (req, res) => {
    const attempt = readAttempt(req);
    res.clearCookie(COOKIE, options);
    try {
      if (req.query.error) throw new Problem('google_declined');
      if (!attempt?.state || attempt.state !== req.query.state || typeof req.query.code !== 'string') throw new Problem('google_failed');
      const person = await finishSignIn(req.query.code, attempt.verifier);
      // Google only gives a refresh token the first time, so ask again if we don't have one.
      if (!person.refreshToken && !await hasGoogleToken(person.googleId)) {
        if (attempt.asked) throw new Problem('google_failed');
        return go(res, { ...newAttempt(), zone: attempt.zone, asked: true }, { consent: true });
      }
      const user = await saveGoogleUser({ ...person, timeZone: timeZone(attempt.zone) }, tokenBox);
      google.forget(user.id);
      await startSession(res, user.id);
      // Not worth failing the sign in for: the calendar page tries again.
      await sync.refresh(user, { force: true }).catch((error) => console.error('First calendar read:', error.message));
      return res.redirect('/calendar');
    } catch (error) {
      if (!(error instanceof Problem)) console.error('Google sign in:', error);
      return res.redirect(`/calendar?problem=${error instanceof Problem ? error.code : 'google_failed'}`);
    }
  });
}

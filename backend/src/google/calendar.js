// The few Google Calendar requests we use, on the "Payments" calendar only.
import { pool } from '../db.js';
import { Problem } from '../problem.js';
import { Disconnected, refresh } from './oauth.js';

const API = 'https://www.googleapis.com/calendar/v3/';
const TIMEOUT_MS = 15_000;
const path = (...parts) => parts.map(encodeURIComponent).join('/');

export function createGoogleCalendar(tokenBox) {
  const access = new Map(); // user id -> { token, until }

  async function tokenFor(user) {
    const known = access.get(user.id);
    if (known?.until > Date.now()) return known.token;
    const { rows: [saved] } = await pool.query('SELECT google_token FROM users WHERE id = $1', [user.id]);
    if (!saved?.google_token) throw new Disconnected();
    try {
      const fresh = await refresh(tokenBox.open(saved.google_token, user.id));
      access.set(user.id, fresh);
      return fresh.token;
    } catch (error) {
      if (error instanceof Disconnected) {
        // Only if it is still the same one: the person may have just signed in again.
        await pool.query('UPDATE users SET google_token = NULL WHERE id = $1 AND google_token = $2', [user.id, saved.google_token]);
      }
      throw error;
    }
  }

  /** Answers the JSON, or null if Google says it isn't there. */
  async function request(user, method, url, body, isRetry = false) {
    const token = await tokenFor(user);
    let response;
    try {
      response = await fetch(API + url, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new Problem('google_down', { status: 502 });
    }
    if (response.status === 404 || response.status === 410) return null;
    if (response.status === 401 && !isRetry) {
      access.delete(user.id);
      return request(user, method, url, body, true);
    }
    if (response.status === 204) return {}; // done, with nothing to say
    const data = await response.json().catch(() => null);
    if (response.ok && data) return data;
    console.error(`Google Calendar ${method}: ${response.status} ${data?.error?.message ?? ''}`);
    throw new Problem('google_down', { status: 502 });
  }

  return {
    /** Call after a sign in, so an old token isn't used. */
    forget: (userId) => access.delete(userId),

    /** Finds the calendar we made, or makes it. */
    async ensureCalendar(user) {
      if (user.calendar_id && await request(user, 'GET', `calendars/${path(user.calendar_id)}`)) return user.calendar_id;
      const { id } = await request(user, 'POST', 'calendars', {
        summary: 'Payments',
        description: 'Write payments here, like “Pay Bola 20 USDC”. Usance reads only this calendar.',
        timeZone: user.time_zone,
      });
      await pool.query('UPDATE users SET calendar_id = $2 WHERE id = $1', [user.id, id]);
      return id;
    },

    /** Every event between two dates, or null if the calendar was deleted. */
    async events(user, from, to) {
      const found = [];
      let pageToken;
      do {
        const query = new URLSearchParams({ singleEvents: 'true', maxResults: '2500', timeMin: from.toISOString(), timeMax: to.toISOString(), ...(pageToken && { pageToken }) });
        const page = await request(user, 'GET', `${path('calendars', user.calendar_id, 'events')}?${query}`);
        if (!page) return null;
        found.push(...page.items);
        pageToken = page.nextPageToken;
      } while (pageToken);
      return found;
    },

    /** One event, or null if it was deleted. */
    async event(user, eventId) {
      const event = await request(user, 'GET', path('calendars', user.calendar_id, 'events', eventId));
      return event?.status === 'cancelled' ? null : event;
    },

    addEvent: (user, event) => request(user, 'POST', path('calendars', user.calendar_id, 'events'), event),
    changeEvent: (user, eventId, change) => request(user, 'PATCH', path('calendars', user.calendar_id, 'events', eventId), change),
    removeEvent: (user, eventId) => request(user, 'DELETE', path('calendars', user.calendar_id, 'events', eventId)),
  };
}

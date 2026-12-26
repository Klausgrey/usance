// Keeps payments in step with each user's "Payments" calendar.
import { randomUUID } from 'node:crypto';
import { toDescription } from '../note.js';
import { insertPayment } from '../payments/store.js';
import { Problem } from '../problem.js';
import { contractPaymentId, FURTHEST_DUE_MS } from '../stellar/usance.js';
import { listPeople } from '../users/store.js';
import { isSame, readEvent, toRejected } from './read.js';
import { findUser, isRemovable, latestVersion, latestVersions, markChanged, removePayment, removePlanned, rewrite, saveMarked, saveNote, saveRejected, unmarkedPaid } from './store.js';

const EVERY_MS = 60_000;
const EVENT_MS = 30 * 60_000; // how long a new event looks in Google Calendar
const PAY_WINDOW_MS = 2 * 60 * 60_000;
const LOOK_BACK_MS = 7 * 24 * 60 * 60_000;
const EXPLORER = 'https://stellar.expert/explorer/testnet/tx/';

const isWaitingOnStellar = (row) => row.status === 'sending' || row.schedule_sent_at && row.status === 'planned' || row.cancel_sent_at && row.status === 'approved';
const isOpen = (row) => row.status === 'planned' || (row.status === 'approved' && !row.changed);

export function createCalendarSync(google) {
  const checked = new Map(); // user id -> when we last read their calendar
  const reading = new Map(); // user id -> the read in progress

  /**
   * Brings one event and its newest payment into line. `event` is null if it was deleted.
   * Answers a reason if the event can't be paid.
   */
  async function reconcile(user, people, event, row) {
    if (row && (row.status === 'paid' || isWaitingOnStellar(row))) return null;
    const said = event ? readEvent(event, user) : { reason: { code: 'deleted' } };
    const person = said.name && people.find((p) => p.name.toLowerCase() === said.name.toLowerCase());
    const matches = Boolean(row) && isSame(said, row);
    if (row && !said.reason && said.note !== row.note) await saveNote(row.id, said.note);

    if (row?.status === 'approved' && !row.changed) {
      if (matches) return null;
      if (!await markChanged(row.id)) return null; // the loop just took it, and checks for itself
    }
    const reason = said.reason
      ?? (matches || said.dueAt > Date.now() ? null : { code: 'past' })
      ?? (person || (matches && row.status !== 'planned') ? null : { code: 'unknown_person', name: said.name });
    if (reason) {
      if (row?.status === 'planned') await removePlanned(row.id);
      return event ? reason : null;
    }

    if (row?.status === 'planned') {
      if (!matches || person.address !== row.payee_address) await rewrite(row.id, details(said, person));
      return null;
    }
    // A finished payment stays finished until the event says something new.
    if (matches && !(row.status === 'approved' && row.changed)) return null;
    if (!person) return { code: 'unknown_person', name: said.name };
    const version = (row?.event_version ?? 0) + 1;
    const { name, address, amount, dueAt, expiresAt } = details(said, person);
    await insertPayment({
      id: randomUUID(),
      source: 'calendar',
      userId: user.id,
      eventId: event.id,
      eventVersion: version,
      contractPaymentId: contractPaymentId({ userId: user.id, source: 'calendar', sourceId: event.id, version }),
      asset: 'USDC',
      payeeName: name,
      payeeAddress: address,
      amount,
      dueAt,
      expiresAt,
      note: said.note,
    });
    return null;
  }

  const details = (said, person) => ({
    name: person.name, address: person.address, amount: said.amount, dueAt: said.dueAt, expiresAt: new Date(said.dueAt.getTime() + PAY_WINDOW_MS),
  });

  async function read(user) {
    if (!user.calendar_id) user.calendar_id = await google.ensureCalendar(user);
    const now = Date.now();
    let events = await google.events(user, new Date(now - LOOK_BACK_MS), new Date(now + FURTHEST_DUE_MS));
    if (!events) { // someone deleted the calendar, and every event with it
      user.calendar_id = await google.ensureCalendar(user);
      events = [];
    }
    const [people, rows] = await Promise.all([listPeople(user.id), latestVersions(user.id)]);
    const rowOf = new Map(rows.map((row) => [row.event_id, row]));
    const rejected = [];
    for (const event of events) {
      const reason = await reconcile(user, people, event, rowOf.get(event.id));
      if (reason) rejected.push(toRejected(event, reason));
      rowOf.delete(event.id);
    }
    // Not in the list: deleted, or moved outside the dates we asked for. Look at each one.
    for (const row of [...rowOf.values()].filter(isOpen)) {
      const event = await google.event(user, row.event_id);
      const reason = await reconcile(user, people, event, row);
      if (reason) rejected.push(toRejected(event, reason));
    }
    await saveRejected(user.id, rejected);
    for (const row of await unmarkedPaid(user.id)) await writePaid(user, row);
  }

  /** Writes "Paid" and the public link into the event. Safe to repeat. */
  async function writePaid(user, row) {
    const event = await google.event(user, row.event_id);
    const link = EXPLORER + row.execute_hash;
    if (event && !event.description?.includes(link)) {
      const [, words] = event.summary?.match(/^pay (.+)$/i) ?? [null, `${row.payee_name}`];
      const notes = [event.description, `Paid with Usance. Anyone can check it here: ${link}`].filter(Boolean).join('\n\n');
      await google.changeEvent(user, row.event_id, { summary: `Paid: ${words}`, description: notes });
    }
    await saveMarked(row.id);
  }

  return {
    /**
     * Reads the calendar if the last read is a minute old, and answers whether it did.
     * The page asks for its week every ten seconds.
     */
    async refresh(user, { force = false } = {}) {
      if (!force && Date.now() - (checked.get(user.id) ?? 0) < EVERY_MS) return false;
      if (!reading.has(user.id)) {
        checked.set(user.id, Date.now());
        reading.set(user.id, read({ ...user }).finally(() => reading.delete(user.id)));
      }
      await reading.get(user.id);
      return true;
    },

    /** Writes a new event and reads it back through the same checks as one typed in Google Calendar. */
    async write(user, person, { title, note, dueAt }) {
      await reading.get(user.id)?.catch(() => {});
      const calendarId = user.calendar_id;
      const event = {
        summary: title,
        ...(note && { description: toDescription(note) }),
        start: { dateTime: dueAt.toISOString(), timeZone: user.time_zone },
        end: { dateTime: new Date(dueAt.getTime() + EVENT_MS).toISOString(), timeZone: user.time_zone },
      };
      let made = calendarId && await google.addEvent(user, event);
      if (!made) { // no calendar yet, or someone deleted it
        user.calendar_id = await google.ensureCalendar(user);
        made = await google.addEvent(user, event);
      }
      if (!made) throw new Problem('google_down', { status: 502 });
      const reason = await reconcile(user, [person], made, await latestVersion(user.id, made.id));
      if (reason) throw new Error(`Our own event was refused: ${reason.code}`);
      return latestVersion(user.id, made.id);
    },

    /** Takes a payment off the calendar, here and in Google. Google first, or the next read would bring it back. */
    async remove(user, row) {
      await reading.get(user.id)?.catch(() => {});
      if (!await isRemovable(row.id)) throw new Problem('payment_changed', { status: 409 });
      const newest = await latestVersion(user.id, row.event_id);
      if (newest.id === row.id) await google.removeEvent(user, row.event_id); // an older version shares its event with a newer one
      if (!await removePayment(row.id)) throw new Problem('payment_changed', { status: 409 });
    },

    /** Reads this calendar at the next chance, without waiting for the minute to pass. */
    soon: (userId) => checked.delete(userId),

    /** Before approving: is this still what the event says? If not, update the payment and say so. */
    async confirm(user, row) {
      const [event, people] = await Promise.all([google.event(user, row.event_id), listPeople(user.id)]);
      const said = event ? readEvent(event, user) : { reason: { code: 'deleted' } };
      const person = people.find((p) => p.name.toLowerCase() === row.payee_name.toLowerCase());
      if (isSame(said, row) && person?.address === row.payee_address) return;
      await reconcile(user, people, event, await latestVersion(user.id, row.event_id));
      checked.delete(user.id);
      throw new Problem('event_changed', { status: 409 });
    },

    /** Right before paying: does the event still ask for exactly this payment? Throws if Google can't say. */
    async stillWanted(row) {
      const user = await findUser(row.user_id);
      const event = await google.event(user, row.event_id);
      return Boolean(event) && isSame(readEvent(event, user), row);
    },

    async paid(row) {
      await writePaid(await findUser(row.user_id), row);
    },
  };
}

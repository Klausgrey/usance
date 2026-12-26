// Every sentence that explains a problem lives here. The server sends a code and
// the numbers; this file turns them into plain words.
import { showAmount } from './money.js';

export const shortAddress = (address) => `${address.slice(0, 4)}…${address.slice(-4)}`;

export const statusWord = {
  planned: 'Planned',
  approved: 'Approved',
  sending: 'Sending',
  paid: 'Paid',
  not_paid: 'Not paid',
  missed: 'Missed',
  cancelled: 'Cancelled',
};

/** Short version for the calendar block. */
const short = {
  low_balance: 'balance too low',
  payee_cannot_receive: 'they can’t receive USDC yet',
  permission: 'permission ran out',
  frozen: 'account frozen',
  used: 'already paid or cancelled',
  window_closed: 'time window closed',
  not_approved: 'not approved in time',
};

const amounts = (p) => `Your balance is ${showAmount(p.balance)} ${p.asset ?? 'USDC'} and this needs ${showAmount(p.needed)}.`;

/** Why a payment did not go out. */
const reasons = {
  low_balance: (p) => `Not paid. ${amounts(p)} No money left your account.`,
  payee_cannot_receive: () => 'Not paid. Their wallet can’t receive USDC yet. Ask them to add USDC in their wallet. No money left your account.',
  permission: () => 'Not paid. The permission you signed has expired or is too small. No money left your account.',
  frozen: () => 'Not paid. The account is frozen by the company that issues USDC. No money left your account.',
  used: () => 'This payment was already paid or cancelled, so it can’t go out again.',
  window_closed: () => 'Not paid. The two hour window closed before it could go out. No money left your account.',
  not_approved: () => 'Missed. It wasn’t approved in time. No money left your account.',
};

/** What went wrong when someone pressed a button. */
const problems = {
  low_balance: (p) => `${amounts(p)} Add money to your wallet, then approve.`,
  over_limit: (p) => `This goes over your weekly limit. You have ${showAmount(p.left)} USDC left this week.`,
  payee_cannot_receive: () => 'Their wallet can’t receive USDC yet. Ask them to add USDC in their wallet, then approve.',
  payee_missing: () => 'There is no Stellar account at this address yet. Check it with the person you’re paying.',
  too_early: () => 'It’s too early for this payment. It will go out at its time.',
  used: reasons.used,
  window_closed: () => 'The time for this payment has passed. Write it again with a new time.',
  payment_changed: () => 'This payment changed while you were looking at it. Check it, then try again.',
  past: () => 'That time has passed. Choose a later one.',
  no_wallet: () => 'Connect a wallet first, then approve.',
  wallet_empty: () => 'Your wallet has no test XLM yet, so it can’t pay Stellar’s fees.',
  wallet_no_usdc: () => 'Your wallet can’t hold USDC yet. Add USDC to it first.',
  friendbot_down: () => 'Stellar’s free test money service didn’t answer. Wait a minute, then try again.',
  too_far: () => 'This is more than five months away. Stellar can’t hold a permission that long, so approve it closer to the date.',
  bad_address: () => 'This isn’t a full Stellar address. It should start with G and have 56 characters.',
  bad_amount: () => 'Write an amount above zero.',
  bad_note: () => 'Use up to 80 characters.',
  bad_name: () => 'Write a name of up to 40 characters.',
  event_changed: () => 'The calendar event changed. Check the details, then approve again.',
  google_down: () => 'Google didn’t answer. Wait a minute, then try again.',
  google_reconnect: () => 'Google stopped sharing your calendar with Usance. Reconnect it, then try again.',
  google_declined: () => 'You left Google without signing in. Nothing was shared.',
  google_permission: () => 'Usance needs the calendar permission to work. Sign in again and tick the box about calendars.',
  google_failed: () => 'That sign in didn’t finish. Please try again.',
  wallet_missing: () => 'No wallet was found. Install Varial, then try again.',
  wallet_declined: () => 'You closed the wallet without signing. Nothing was sent.',
  wallet_failed: () => 'The wallet couldn’t sign this. Unlock it, set it to testnet and try again.',
  connect_closed: () => 'No wallet connected yet. You can do this whenever you’re ready.',
  connect_failed: () => 'The wallet didn’t connect. Unlock it, set it to testnet and try again.',
  wrong_wallet: (p) => `This needs the wallet ${shortAddress(p.address)}. Switch to that account in your wallet and try again.`,
  same_wallet: () => 'That’s the wallet you already had. To use another one, switch accounts in your wallet first, then try again.',
  demo_low: () => 'Our test wallet is running low, so the demo is paused. Please try again later.',
  demo_daily_cap: () => 'The demo has reached its limit for today. Please try again tomorrow.',
  demo_later_full: () => 'Too much of our test money is already waiting for later payments. Pick “In 20 seconds” for this one.',
  demo_too_far: () => 'Pick a time in the next 30 days.',
  demo_amount: () => 'Write an amount above zero, up to 0.5.',
  too_late_to_try: () => 'That try reached Stellar too late to prove anything, because the payment was already due. No extra money moved.',
  rate_limited: () => 'You’ve started a few test payments already. Please wait a few minutes and try again.',
  unknown_result: () => 'We’re checking whether this went through. Please don’t send it again.',
  duplicate_name: () => 'You already saved someone with this name. Use a different one.',
  not_found: () => 'We couldn’t find this payment. It may have been removed.',
  signed_out: () => 'You’ve been signed out. Refresh the page and sign in again.',
  offline: () => 'We can’t reach Usance right now. Check your connection and try again.',
};

/** Why a calendar event can't become a payment. */
const rejections = {
  title: () => 'The title needs to read exactly like “Pay Bola 20 USDC”.',
  unknown_person: (p) => `No one called ${p.name} is saved. Add them under “People you pay”.`,
  guests: () => 'It has guests. Remove them so only you can change it.',
  all_day: () => 'It’s an all day event. Give it a start time.',
  repeats: () => 'It repeats. Usance only pays one-time events.',
  not_yours: () => 'It was created by someone else, so it won’t be paid.',
  past: () => 'Its time has already passed.',
};

const say = (table, fallback) => (p) => (Object.hasOwn(table, p?.code) ? table[p.code](p) : fallback);

export const reasonText = say(reasons, 'Not paid. Something went wrong on the network. No money left your account.');
export const problemText = say(problems, 'Something went wrong on our side. Please try again.');
export const rejectionText = say(rejections, 'This event can’t be read as a payment.');
export const shortReason = (reason) => short[reason?.code] ?? null;

export const CHECKING = problems.unknown_result();
export const CHANGED = 'Changed. Cancel the old payment, then approve the new one.';

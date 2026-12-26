// The real server. docs/api.md lists every request and answer used here.
import { Problem } from './problem.js';
import { connect, forget, sign } from './wallet.js';

async function request(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Problem('offline');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  const { code, ...details } = data?.error ?? {};
  throw new Problem(code ?? (response.status === 401 ? 'signed_out' : 'server'), details);
}

const id = encodeURIComponent;

export const getConfig = () => request('GET', '/config');

/** The signed in user, or null. */
export async function getMe() {
  try {
    return await request('GET', '/me');
  } catch (problem) {
    if (problem.code === 'signed_out') return null;
    throw problem;
  }
}

/** The time zone decides when a week starts for the weekly limit. */
export const signIn = () => {
  window.location.assign(`/api/auth/google?zone=${id(Intl.DateTimeFormat().resolvedOptions().timeZone)}`);
};
export const signOut = () => request('POST', '/auth/logout');

export async function connectWallet() {
  return request('PUT', '/me/wallet', { address: await connect() });
}

export async function disconnectWallet() {
  const me = await request('DELETE', '/me/wallet');
  await forget().catch(() => {}); // the server has already let go of it
  return me;
}

/** Friendbot's free test XLM, which pays Stellar's fees. */
export const fundWallet = () => request('POST', '/me/wallet/fund');
/** Lets the wallet hold USDC. It moves no money, and the wallet signs it. */
export async function addUsdc() {
  const { xdr, networkPassphrase, address } = await request('POST', '/me/wallet/usdc/prepare');
  return request('POST', '/me/wallet/usdc/submit', { signedXdr: await sign(xdr, { networkPassphrase, address }) });
}
export const saveLimit = (amount) => request('PUT', '/me/limit', { amount });
export const addPerson = (person) => request('POST', '/people', person);
export const removePerson = (personId) => request('DELETE', `/people/${id(personId)}`);
export const getCalendar = (from, to) => request('GET', `/calendar?from=${id(from.toISOString())}&to=${id(to.toISOString())}`);
/** Writes the event in the Payments calendar and answers the planned payment. */
export const removePayment = (paymentId) => request('DELETE', `/payments/${id(paymentId)}`);
export const addPayment = (payment) => request('POST', '/payments', payment);

/** The server builds the transaction, the wallet signs it here, the server checks and sends it. */
async function signed(paymentId, action) {
  const path = `/payments/${id(paymentId)}/${action}`;
  const { xdr, networkPassphrase, address } = await request('POST', `${path}/prepare`);
  const signedXdr = await sign(xdr, { networkPassphrase, address });
  return request('POST', `${path}/submit`, { signedXdr });
}

export const approve = (payment) => signed(payment.id, 'approve');
export const cancel = (payment) => signed(payment.id, 'cancel');

export const startDemo = (payment) => request('POST', '/demo', payment);
export const getDemoCalendar = (from, to, demoId) => request('GET', `/demo/calendar?${new URLSearchParams({ from: from.toISOString(), to: to.toISOString(), ...(demoId && { id: demoId }) })}`);
/** `kind` is 'early' or 'again'. */
export const tryDemo = (demoId, kind) => request('POST', `/demo/${id(demoId)}/${kind}`);
export const getDemo = (demoId) => request('GET', `/demo/${id(demoId)}`);
export const approveDemo = (demoId) => request('POST', `/demo/${id(demoId)}/approve`);
export const cancelDemo = (demoId) => request('POST', `/demo/${id(demoId)}/cancel`);

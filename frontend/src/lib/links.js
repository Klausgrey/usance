export const calendarUrl = 'https://calendar.google.com/';

export const faucetUrl = 'https://faucet.circle.com/'; // Circle's free test USDC

/** Public page for one testnet transaction, or null if the hash is not a real one. */
export function explorerUrl(hash) {
  return /^[0-9a-f]{64}$/.test(hash ?? '') ? `https://stellar.expert/explorer/testnet/tx/${hash}` : null;
}

export const isAddress = (text) => /^G[A-Z2-7]{55}$/.test(text);

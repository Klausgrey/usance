#![no_std]
//! Usance: scheduled payments that anyone can trigger and nobody can change.
//!
//! The payer signs `schedule` once. After that, `execute` can only move the exact
//! amount, to the exact payee, inside the agreed time window, one time.
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, token, Address, BytesN,
    Env, Vec,
};

/// A payment waiting to go out.
#[contracttype]
#[derive(Clone)]
pub struct Payment {
    pub payer: Address,
    pub payee: Address,
    pub amount: i128,
    pub not_before: u64,
    pub expires: u64,
}

/// One payment as the payer signs it.
#[contracttype]
#[derive(Clone)]
pub struct Item {
    pub id: BytesN<32>,
    pub payee: Address,
    pub amount: i128,
    pub not_before: u64,
    pub expires: u64,
}

/// Keeps one signature inside Stellar's per transaction limits.
const MAX_ITEMS: u32 = 10;

#[contracttype]
pub enum Key {
    /// The one token this copy of the contract pays in.
    Token,
    /// A payment that has not gone out yet.
    Pay(BytesN<32>),
    /// Marks an id as taken for good, so a payment can never be scheduled twice.
    Used(BytesN<32>),
}

// Starts at 101 so these never clash with the token contract's own errors (1 to 13).
#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Err {
    NotFound = 101,
    TooEarly = 102,
    Expired = 103,
    BadInput = 104,
    IdUsed = 105,
}

#[contract]
pub struct Usance;

#[contractimpl]
impl Usance {
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&Key::Token, &token);
    }

    /// Signed once by the payer's wallet. Takes one payment (calendar) or several (sheet).
    /// Records each exact payment and raises the allowance by the total. All succeed or none do.
    pub fn schedule(env: Env, payer: Address, items: Vec<Item>, live_until_ledger: u32) {
        payer.require_auth();
        if items.is_empty() || items.len() > MAX_ITEMS {
            panic_with_error!(&env, Err::BadInput);
        }
        let store = env.storage().persistent();
        let max = env.storage().max_ttl();
        let mut sum: i128 = 0;
        for item in items.iter() {
            if item.amount <= 0 || item.expires <= item.not_before {
                panic_with_error!(&env, Err::BadInput);
            }
            let used = Key::Used(item.id.clone());
            if store.has(&used) {
                panic_with_error!(&env, Err::IdUsed);
            }
            let pay = Key::Pay(item.id.clone());
            store.set(&used, &true);
            store.set(
                &pay,
                &Payment {
                    payer: payer.clone(),
                    payee: item.payee,
                    amount: item.amount,
                    not_before: item.not_before,
                    expires: item.expires,
                },
            );
            store.extend_ttl(&used, max, max);
            store.extend_ttl(&pay, max, max);
            sum += item.amount;
        }
        env.storage().instance().extend_ttl(max, max);

        // approve() overwrites, so add this total on top of what is still pending.
        let token = token_client(&env);
        let me = env.current_contract_address();
        let total = token.allowance(&payer, &me) + sum;
        token.approve(&payer, &me, &total, &live_until_ledger);
    }

    /// Anyone may call. Can only do exactly what the payer signed, once.
    pub fn execute(env: Env, id: BytesN<32>) {
        let store = env.storage().persistent();
        let key = Key::Pay(id);
        let payment: Payment = store
            .get(&key)
            .unwrap_or_else(|| panic_with_error!(&env, Err::NotFound));
        let now = env.ledger().timestamp();
        if now < payment.not_before {
            panic_with_error!(&env, Err::TooEarly);
        }
        if now > payment.expires {
            panic_with_error!(&env, Err::Expired);
        }
        // Removed before the money moves. If the transfer fails, the whole call is undone.
        store.remove(&key);
        token_client(&env).transfer_from(
            &env.current_contract_address(),
            &payment.payer,
            &payment.payee,
            &payment.amount,
        );
    }

    /// Only the payer can cancel.
    pub fn cancel(env: Env, id: BytesN<32>) {
        let store = env.storage().persistent();
        let key = Key::Pay(id);
        let payment: Payment = store
            .get(&key)
            .unwrap_or_else(|| panic_with_error!(&env, Err::NotFound));
        payment.payer.require_auth();
        store.remove(&key);
    }

    /// The payment behind an id, or nothing if it was paid, cancelled or never scheduled.
    pub fn get(env: Env, id: BytesN<32>) -> Option<Payment> {
        env.storage().persistent().get(&Key::Pay(id))
    }
}

fn token_client(env: &Env) -> token::Client<'_> {
    let address: Address = env.storage().instance().get(&Key::Token).unwrap();
    token::Client::new(env, &address)
}

/**
 * App passcode (the 4-digit PIN that unlocks the app, not the card PIN).
 *
 * - Never stored in plain text: we keep SHA-256(salt + pin) with a random
 *   per-install salt, in the iOS Keychain / Android Keystore via SecureStore.
 * - Brute force is capped: after MAX_ATTEMPTS wrong tries the app locks out,
 *   with the lockout doubling each time. The counter lives in SecureStore too,
 *   so killing the app does not reset it.
 *
 * Note for production: a 4-digit hash alone is weak offline. A real banking
 * app also binds the PIN to a server-side device key so it cannot be checked
 * without the backend.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { isWeakPin } from '@/utils/pin';

const KEY_HASH = 'app_pin_hash';
const KEY_SALT = 'app_pin_salt';
const KEY_STATE = 'app_pin_attempts';

export const PIN_LENGTH = 4;
export const MAX_ATTEMPTS = 5;
const BASE_LOCKOUT_MS = 30_000;

const storeOpts: SecureStore.SecureStoreOptions = {
  // Only readable while the device is unlocked, and never migrated to a new device via backup
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

type AttemptState = { failed: number; lockouts: number; lockedUntil: number };

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'wrong'; attemptsLeft: number }
  | { ok: false; reason: 'locked'; lockedUntil: number };

export { isWeakPin };

async function hash(pin: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

/** Constant-time compare so timing does not leak how many characters matched. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function readState(): Promise<AttemptState> {
  const raw = await SecureStore.getItemAsync(KEY_STATE, storeOpts);
  return raw ? JSON.parse(raw) : { failed: 0, lockouts: 0, lockedUntil: 0 };
}

async function writeState(s: AttemptState) {
  await SecureStore.setItemAsync(KEY_STATE, JSON.stringify(s), storeOpts);
}

export async function hasAppPin(): Promise<boolean> {
  return (await SecureStore.getItemAsync(KEY_HASH, storeOpts)) !== null;
}

export async function setAppPin(pin: string): Promise<void> {
  if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin) || isWeakPin(pin)) {
    throw new Error('weak pin');
  }
  const salt = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_SALT, salt, storeOpts);
  await SecureStore.setItemAsync(KEY_HASH, await hash(pin, salt), storeOpts);
  await writeState({ failed: 0, lockouts: 0, lockedUntil: 0 });
}

export async function verifyAppPin(pin: string): Promise<VerifyResult> {
  const state = await readState();
  if (state.lockedUntil > Date.now()) return { ok: false, reason: 'locked', lockedUntil: state.lockedUntil };

  const [salt, stored] = await Promise.all([
    SecureStore.getItemAsync(KEY_SALT, storeOpts),
    SecureStore.getItemAsync(KEY_HASH, storeOpts),
  ]);
  if (salt && stored && safeEqual(await hash(pin, salt), stored)) {
    await writeState({ failed: 0, lockouts: 0, lockedUntil: 0 });
    return { ok: true };
  }

  const failed = state.failed + 1;
  if (failed >= MAX_ATTEMPTS) {
    const lockedUntil = Date.now() + BASE_LOCKOUT_MS * 2 ** state.lockouts;
    await writeState({ failed: 0, lockouts: state.lockouts + 1, lockedUntil });
    return { ok: false, reason: 'locked', lockedUntil };
  }
  await writeState({ ...state, failed });
  return { ok: false, reason: 'wrong', attemptsLeft: MAX_ATTEMPTS - failed };
}

/** Successful biometric unlock also clears the wrong-PIN counter. */
export async function resetAttempts() {
  const s = await readState();
  if (s.failed || s.lockedUntil) await writeState({ failed: 0, lockouts: s.lockouts, lockedUntil: 0 });
}

export async function getLockedUntil(): Promise<number> {
  const s = await readState();
  return s.lockedUntil > Date.now() ? s.lockedUntil : 0;
}

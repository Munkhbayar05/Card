import type * as AppPinModule from './app-pin';

// In-memory Keychain, and real SHA-256 from Node, in place of the native modules.
const mockKeychain = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(async (k: string) => mockKeychain.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockKeychain.set(k, v)),
}));
jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: jest.fn(async (_alg: string, data: string) =>
      nodeCrypto.createHash('sha256').update(data).digest('hex'),
    ),
    getRandomBytes: jest.fn((n: number) => new Uint8Array(nodeCrypto.randomBytes(n))),
  };
});

let pin: typeof AppPinModule;
let now: number;
beforeEach(() => {
  mockKeychain.clear();
  jest.resetModules();
  pin = require('./app-pin');
  now = Date.now();
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());

const failTimes = async (n: number) => {
  let last: AppPinModule.VerifyResult | undefined;
  for (let i = 0; i < n; i++) last = await pin.verifyAppPin('1357');
  return last!;
};

describe('setAppPin', () => {
  it('stores a salted hash, never the PIN itself', async () => {
    await pin.setAppPin('2580');
    expect(await pin.hasAppPin()).toBe(true);
    const stored = [...mockKeychain.values()].join('|');
    expect(stored).not.toContain('2580');
    expect(mockKeychain.get('app_pin_hash')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('uses a new salt each time, so the same PIN gives a different hash', async () => {
    await pin.setAppPin('2580');
    const first = mockKeychain.get('app_pin_hash');
    await pin.setAppPin('2580');
    expect(mockKeychain.get('app_pin_hash')).not.toBe(first);
  });

  it('rejects weak or malformed PINs', async () => {
    for (const p of ['1111', '1234', '258', '25800', 'abcd']) {
      await expect(pin.setAppPin(p)).rejects.toThrow();
    }
    expect(await pin.hasAppPin()).toBe(false);
  });
});

describe('verifyAppPin', () => {
  beforeEach(() => pin.setAppPin('2580'));

  it('accepts the right PIN', async () => {
    expect(await pin.verifyAppPin('2580')).toEqual({ ok: true });
  });

  it('counts down the attempts left', async () => {
    expect(await pin.verifyAppPin('1357')).toEqual({ ok: false, reason: 'wrong', attemptsLeft: 4 });
    expect(await pin.verifyAppPin('1357')).toEqual({ ok: false, reason: 'wrong', attemptsLeft: 3 });
  });

  it('locks out after 5 wrong tries, refusing even the right PIN', async () => {
    const res = await failTimes(pin.MAX_ATTEMPTS);
    expect(res).toEqual({ ok: false, reason: 'locked', lockedUntil: now + 30_000 });
    expect((await pin.verifyAppPin('2580')).ok).toBe(false);
    expect(await pin.getLockedUntil()).toBe(now + 30_000);
  });

  it('unlocks once the lockout has passed', async () => {
    await failTimes(pin.MAX_ATTEMPTS);
    now += 30_001;
    expect(await pin.getLockedUntil()).toBe(0);
    expect(await pin.verifyAppPin('2580')).toEqual({ ok: true });
  });

  it('doubles the lockout each time', async () => {
    await failTimes(pin.MAX_ATTEMPTS);
    now += 30_001;
    const second = await failTimes(pin.MAX_ATTEMPTS);
    expect(second).toEqual({ ok: false, reason: 'locked', lockedUntil: now + 60_000 });
  });

  it('keeps the counter across an app restart', async () => {
    await failTimes(3);
    jest.resetModules();
    pin = require('./app-pin'); // fresh JS state, same Keychain
    expect(await pin.verifyAppPin('1357')).toEqual({ ok: false, reason: 'wrong', attemptsLeft: 1 });
  });

  it('clears the counter after a correct PIN or a biometric unlock', async () => {
    await failTimes(3);
    await pin.verifyAppPin('2580');
    expect(await pin.verifyAppPin('1357')).toMatchObject({ attemptsLeft: 4 });

    await failTimes(2);
    await pin.resetAttempts();
    expect(await pin.verifyAppPin('1357')).toMatchObject({ attemptsLeft: 4 });
  });
});

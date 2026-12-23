import type * as CardsApiModule from './cards-api';

// The mock DB is module state: load a fresh copy for every test.
let api: typeof CardsApiModule;
beforeEach(() => {
  jest.resetModules();
  api = require('./cards-api');
});

const DEBIT = 'card_debit_01'; // PIN 1234
const FROZEN = 'card_unionpay_01';

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'resolved',
    (e) => (e instanceof api.ApiError ? e.code : String(e)),
  );

describe('data exposure', () => {
  it('never returns PAN, CVV or PIN from list/detail calls', async () => {
    const cards = await api.cardsApi.listCards();
    expect(cards.length).toBeGreaterThan(0);
    for (const card of [...cards, await api.cardsApi.getCard(DEBIT)]) {
      expect(card).not.toHaveProperty('pan');
      expect(card).not.toHaveProperty('cvv');
      expect(card).not.toHaveProperty('pin');
      expect(JSON.stringify(card)).not.toMatch(/\d{12,}/);
    }
  });

  it('returns copies, so callers cannot mutate the store', async () => {
    const card = await api.cardsApi.getCard(DEBIT);
    card.limits.dailySpend = 1;
    card.status = 'blocked';
    const again = await api.cardsApi.getCard(DEBIT);
    expect(again.limits.dailySpend).not.toBe(1);
    expect(again.status).toBe('active');
  });

  it('reveals the PAN only with a short expiry', async () => {
    const before = Date.now();
    const data = await api.cardsApi.revealSensitive(DEBIT);
    expect(data.pan).toBe('4111111111111111');
    expect(data.cvv).toMatch(/^\d{3}$/);
    expect(data.expiresAt - before).toBeGreaterThan(0);
    expect(data.expiresAt - before).toBeLessThanOrEqual(31_000);
  });

  it('fails with NOT_FOUND for an unknown card', async () => {
    expect(await codeOf(api.cardsApi.getCard('nope'))).toBe('NOT_FOUND');
  });
});

describe('setStatus', () => {
  it('freezes and unfreezes', async () => {
    expect((await api.cardsApi.setStatus(DEBIT, 'frozen')).status).toBe('frozen');
    expect((await api.cardsApi.setStatus(FROZEN, 'active')).status).toBe('active');
  });
});

describe('updateLimits', () => {
  it('saves a change within the ceilings', async () => {
    const card = await api.cardsApi.updateLimits(DEBIT, { dailySpend: 10_000_000, atmWithdrawal: 1_000_000 });
    expect(card.limits.dailySpend).toBe(10_000_000);
    expect(card.limits.atmWithdrawal).toBe(1_000_000);
  });

  it('rejects values above the bank ceiling or below zero', async () => {
    expect(await codeOf(api.cardsApi.updateLimits(DEBIT, { dailySpend: api.MAX_LIMITS.dailySpend + 1 }))).toBe(
      'LIMIT_TOO_HIGH',
    );
    expect(await codeOf(api.cardsApi.updateLimits(DEBIT, { online: -1 }))).toBe('LIMIT_TOO_HIGH');
  });

  it('rejects sub-limits above the daily total, even if the UI was bypassed', async () => {
    expect(await codeOf(api.cardsApi.updateLimits(DEBIT, { dailySpend: 1_000_000 }))).toBe('INVALID_INPUT');
    expect(await codeOf(api.cardsApi.updateLimits(DEBIT, { atmWithdrawal: 5_000_001 }))).toBe('LIMIT_TOO_HIGH');
    // Nothing was saved by the failed calls
    expect((await api.cardsApi.getCard(DEBIT)).limits.dailySpend).toBe(5_000_000);
  });
});

describe('changePin', () => {
  it('changes the PIN and the new one works', async () => {
    await api.cardsApi.changePin(DEBIT, '1234', '2468');
    expect(await codeOf(api.cardsApi.changePin(DEBIT, '1234', '1357'))).toBe('WRONG_PIN');
    expect(await codeOf(api.cardsApi.changePin(DEBIT, '2468', '1357'))).toBe('resolved');
  });

  it('rejects weak or malformed new PINs', async () => {
    for (const pin of ['1111', '1234', '12', 'abcd', '12345']) {
      expect(await codeOf(api.cardsApi.changePin(DEBIT, '1234', pin))).toBe('INVALID_PIN');
    }
  });

  it('locks after 3 wrong PINs, and then even the right PIN is refused', async () => {
    expect(await codeOf(api.cardsApi.changePin(DEBIT, '0000', '2468'))).toBe('WRONG_PIN');
    expect(await codeOf(api.cardsApi.changePin(DEBIT, '0000', '2468'))).toBe('WRONG_PIN');
    expect(await codeOf(api.cardsApi.changePin(DEBIT, '0000', '2468'))).toBe('PIN_LOCKED');
    expect(await codeOf(api.cardsApi.changePin(DEBIT, '1234', '2468'))).toBe('PIN_LOCKED');
  });

  it('resets the failure counter after a success', async () => {
    await codeOf(api.cardsApi.changePin(DEBIT, '0000', '2468'));
    await codeOf(api.cardsApi.changePin(DEBIT, '0000', '2468'));
    await api.cardsApi.changePin(DEBIT, '1234', '2468');
    expect(await codeOf(api.cardsApi.changePin(DEBIT, '0000', '1357'))).toBe('WRONG_PIN');
  });
});

describe('listTransactions', () => {
  it('filters by card', async () => {
    const all = await api.cardsApi.listTransactions();
    const mine = await api.cardsApi.listTransactions({ cardId: DEBIT });
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThan(all.length);
    expect(mine.every((t) => t.cardId === DEBIT)).toBe(true);
  });
});

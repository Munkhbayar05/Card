/**
 * Card API client. The screens only talk to this module, so swapping the mock
 * for the bank's real REST endpoints means changing this file alone.
 *
 * Every function mimics the real contract:
 *  - async, with network latency
 *  - returns copies, never references into the store
 *  - never returns the PAN/CVV except from `revealSensitive`
 *  - fails with a typed `ApiError` carrying a code the UI can map to a message
 */
import type { Card, CardLimits, CardStatus, SensitiveCardData, Transaction } from '@/types/card';

import { isWeakPin } from '@/utils/pin';

import { db } from './mock-db';

export type ApiErrorCode =
  | 'NOT_FOUND'
  | 'CARD_BLOCKED'
  | 'WRONG_PIN'
  | 'INVALID_PIN'
  | 'LIMIT_TOO_HIGH'
  | 'TOO_MANY_CARDS'
  | 'INVALID_INPUT'
  | 'DUPLICATE_ORDER'
  | 'ORDER_NOT_CANCELLABLE'
  | 'ORDER_NOT_READY'
  | 'PIN_LOCKED';

export class ApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const LATENCY_MS = 450;
const REVEAL_TTL_MS = 30_000;
export const MAX_PIN_FAILURES = 3;
/** Hard ceiling the bank allows per limit type, MNT */
export const MAX_LIMITS = {
  dailySpend: 20_000_000,
  atmWithdrawal: 5_000_000,
  online: 10_000_000,
} as const;

/** Simulated network latency; none under Jest so tests run instantly. */
export const delay = (ms = LATENCY_MS) =>
  new Promise((r) => setTimeout(r, process.env.NODE_ENV === 'test' ? 0 : ms));

/** Strip server-only fields (PAN, CVV, PIN) before anything leaves the "server". */
export function toPublic(record: (typeof db.cards)[number]): Card {
  const { pan: _pan, cvv: _cvv, pin: _pin, ...card } = record;
  return { ...card, limits: { ...card.limits } };
}

function findRecord(cardId: string) {
  const record = db.cards.find((c) => c.id === cardId);
  if (!record) throw new ApiError('NOT_FOUND', 'Карт олдсонгүй');
  return record;
}

export const cardsApi = {
  async listCards(): Promise<Card[]> {
    await delay();
    return db.cards.map(toPublic);
  },

  async getCard(cardId: string): Promise<Card> {
    await delay();
    return toPublic(findRecord(cardId));
  },

  async setStatus(cardId: string, status: Exclude<CardStatus, 'blocked'>): Promise<Card> {
    await delay();
    const record = findRecord(cardId);
    if (record.status === 'blocked') {
      throw new ApiError('CARD_BLOCKED', 'Хаагдсан картын төлөвийг өөрчлөх боломжгүй');
    }
    record.status = status;
    return toPublic(record);
  },

  async updateLimits(cardId: string, patch: Partial<CardLimits>): Promise<Card> {
    await delay();
    const record = findRecord(cardId);
    for (const key of Object.keys(MAX_LIMITS) as (keyof typeof MAX_LIMITS)[]) {
      const value = patch[key];
      if (value !== undefined && (value < 0 || value > MAX_LIMITS[key])) {
        throw new ApiError('LIMIT_TOO_HIGH', 'Лимит зөвшөөрөгдөх дээд хэмжээнээс их байна');
      }
    }
    const next = { ...record.limits, ...patch };
    // The server re-checks what the UI already checked: a client can always be bypassed.
    if (next.atmWithdrawal > next.dailySpend || next.online > next.dailySpend) {
      throw new ApiError('INVALID_INPUT', 'ATM болон онлайн лимит өдрийн нийт лимитээс их байж болохгүй');
    }
    record.limits = next;
    return toPublic(record);
  },

  /**
   * Returns the full PAN and CVV for a short time. The caller must have
   * re-authenticated the user (biometrics / PIN) right before calling this.
   */
  async revealSensitive(cardId: string): Promise<SensitiveCardData> {
    await delay();
    const record = findRecord(cardId);
    if (record.status === 'blocked') {
      throw new ApiError('CARD_BLOCKED', 'Карт хаагдсан байна');
    }
    return { pan: record.pan, cvv: record.cvv, expiresAt: Date.now() + REVEAL_TTL_MS };
  },

  async changePin(cardId: string, currentPin: string, newPin: string): Promise<void> {
    await delay();
    const record = findRecord(cardId);
    const failures = record.pinFailures ?? 0;
    if (failures >= MAX_PIN_FAILURES) {
      throw new ApiError('PIN_LOCKED', 'PIN код түгжигдсэн. Салбарт хандаж сэргээлгэнэ үү.');
    }
    if (record.pin !== currentPin) {
      record.pinFailures = failures + 1;
      const left = MAX_PIN_FAILURES - record.pinFailures;
      if (left === 0) throw new ApiError('PIN_LOCKED', 'PIN 3 удаа буруу оруулсан тул түгжигдлээ. Салбарт хандана уу.');
      throw new ApiError('WRONG_PIN', `Одоогийн PIN код буруу. ${left} оролдлого үлдлээ`);
    }
    if (!/^\d{4}$/.test(newPin) || isWeakPin(newPin)) {
      throw new ApiError('INVALID_PIN', 'PIN код хэт энгийн байна (1111, 1234 гэх мэт)');
    }
    record.pin = newPin;
    record.pinFailures = 0;
  },

  async listTransactions(params: { cardId?: string } = {}): Promise<Transaction[]> {
    await delay();
    return db.transactions
      .filter((t) => !params.cardId || t.cardId === params.cardId)
      .map((t) => ({ ...t }));
  },
};

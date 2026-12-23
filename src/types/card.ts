/**
 * Domain types for the card system.
 *
 * Security note: the app never keeps the full card number (PAN) or CVV in
 * these models. A list/detail response only carries the last 4 digits; the
 * full PAN + CVV come from a separate, short-lived "reveal" call that requires
 * re-authentication (see `cardsApi.revealSensitive`).
 */

export type CardBrand = 'visa' | 'mastercard' | 'unionpay' | 'unknown';

export type CardKind = 'debit' | 'credit' | 'virtual';

export type CardStatus = 'active' | 'frozen' | 'blocked';

export type CardLimits = {
  /** Total spend allowed per day, in MNT */
  dailySpend: number;
  /** ATM cash withdrawal per day, in MNT */
  atmWithdrawal: number;
  /** Per-day limit for online / card-not-present purchases, in MNT */
  online: number;
  onlineEnabled: boolean;
  contactlessEnabled: boolean;
  abroadEnabled: boolean;
};

export type Card = {
  id: string;
  /** Product name shown on the card, e.g. "Platinum" */
  productName: string;
  kind: CardKind;
  brand: CardBrand;
  last4: string;
  holderName: string;
  /** MM/YY */
  expiry: string;
  status: CardStatus;
  /** Available balance (debit) or available credit (credit), MNT */
  balance: number;
  /** Credit limit, only for credit cards */
  creditLimit?: number;
  currency: 'MNT';
  limits: CardLimits;
  /** Visual theme key for the card face */
  design: CardDesign;
};

export type CardDesign = 'midnight' | 'ocean' | 'gold' | 'graphite';

/** Returned only by the reveal endpoint, never cached or persisted. */
export type SensitiveCardData = {
  pan: string;
  cvv: string;
  /** Epoch ms after which the UI must hide the data again */
  expiresAt: number;
};

export type TransactionCategory =
  | 'food'
  | 'transport'
  | 'shopping'
  | 'utilities'
  | 'transfer'
  | 'atm'
  | 'entertainment'
  | 'income';

export type TransactionStatus = 'completed' | 'pending' | 'declined';

export type Transaction = {
  id: string;
  cardId: string;
  merchant: string;
  category: TransactionCategory;
  /** Negative for spending, positive for incoming money */
  amount: number;
  currency: 'MNT';
  status: TransactionStatus;
  /** ISO 8601 */
  createdAt: string;
};

// ─── Card ordering ──────────────────────────────────────────────────────────

export type CardProduct = {
  id: string;
  name: string;
  description: string;
  kind: CardKind;
  brand: CardBrand;
  /** Issuance fee in MNT */
  fee: number;
  designs: CardDesign[];
  /** Virtual cards are issued instantly, no delivery */
  instant: boolean;
  /** Credit products go through a credit check before printing */
  requiresApproval: boolean;
};

export type DeliveryMethod =
  | { type: 'branch'; branchId: string }
  | { type: 'courier'; address: string; phone: string };

export type Branch = { id: string; name: string; address: string };

export type OrderStatus =
  | 'submitted'
  | 'approved'
  | 'printing'
  | 'ready'
  | 'activated'
  | 'cancelled';

export type OrderStep = { status: OrderStatus; at: string | null };

export type CardOrder = {
  id: string;
  productId: string;
  productName: string;
  design: CardDesign;
  nameOnCard: string;
  /** null for virtual cards */
  delivery: DeliveryMethod | null;
  fee: number;
  status: OrderStatus;
  /** Progress of the fixed pipeline, for the timeline UI */
  steps: OrderStep[];
  createdAt: string;
  /** Set once the card exists (virtual: at once; physical: on activation) */
  cardId?: string;
};

export type NewOrderInput = {
  productId: string;
  design: CardDesign;
  nameOnCard: string;
  /** Omitted for instant (virtual) products */
  delivery?: DeliveryMethod;
};

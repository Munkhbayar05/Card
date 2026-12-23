/**
 * In-memory "database" standing in for the bank's card processing backend.
 * The PANs below are public test numbers from the card schemes, never real
 * cards. In a real app this file does not exist: the server owns this data.
 */
import type {
  Branch,
  Card,
  CardOrder,
  CardProduct,
  Transaction,
  TransactionCategory,
} from '@/types/card';

export type CardRecord = Card & {
  pan: string;
  cvv: string;
  pin: string;
  /** Wrong card-PIN tries in a row; at MAX the PIN is locked until a branch visit */
  pinFailures?: number;
};

/** Server-side order row: `status`/`steps` are derived from these timestamps on read. */
export type OrderRecord = Omit<CardOrder, 'status' | 'steps'> & {
  brand: Card['brand'];
  kind: Card['kind'];
  requiresApproval: boolean;
  instant: boolean;
  cancelledAt?: string;
  activatedAt?: string;
  /** Demo only: how long each stage takes for this order (default STEP_MS) */
  stepMs?: number;
};

export const DEFAULT_LIMITS = {
  dailySpend: 5_000_000,
  atmWithdrawal: 2_000_000,
  online: 3_000_000,
  onlineEnabled: true,
  contactlessEnabled: true,
  abroadEnabled: false,
};

export const products: CardProduct[] = [
  {
    id: 'prod_virtual',
    name: 'Виртуал карт',
    description: 'Онлайн худалдан авалтад. Шууд үүснэ, үнэгүй.',
    kind: 'virtual',
    brand: 'visa',
    fee: 0,
    designs: ['graphite', 'midnight', 'ocean'],
    instant: true,
    requiresApproval: false,
  },
  {
    id: 'prod_standard',
    name: 'Стандарт дебит',
    description: 'Өдөр тутмын хэрэглээнд. Дотоод, гадаадад ашиглана.',
    kind: 'debit',
    brand: 'visa',
    fee: 5_000,
    designs: ['midnight', 'ocean', 'graphite'],
    instant: false,
    requiresApproval: false,
  },
  {
    id: 'prod_unionpay',
    name: 'UnionPay дебит',
    description: 'Хятад руу аялахад шимтгэл бага.',
    kind: 'debit',
    brand: 'unionpay',
    fee: 5_000,
    designs: ['ocean', 'graphite'],
    instant: false,
    requiresApproval: false,
  },
  {
    id: 'prod_platinum',
    name: 'Платинум',
    description: 'Lounge эрх, аяллын даатгал, 1% cashback.',
    kind: 'debit',
    brand: 'visa',
    fee: 50_000,
    designs: ['gold', 'midnight'],
    instant: false,
    requiresApproval: false,
  },
  {
    id: 'prod_credit',
    name: 'Кредит карт',
    description: '55 хүртэл хоног хүүгүй. Зээлийн шалгалт хийгдэнэ.',
    kind: 'credit',
    brand: 'mastercard',
    fee: 0,
    designs: ['gold', 'graphite'],
    instant: false,
    requiresApproval: true,
  },
];

export const branches: Branch[] = [
  { id: 'br_central', name: 'Төв салбар', address: 'Сүхбаатар дүүрэг, Энхтайвны өргөн чөлөө 15' },
  { id: 'br_sansar', name: 'Сансар салбар', address: 'Баянзүрх дүүрэг, Сансар, Токиогийн гудамж' },
  { id: 'br_zaisan', name: 'Зайсан салбар', address: 'Хан-Уул дүүрэг, Зайсангийн гудамж 12' },
  { id: 'br_100ail', name: '100 айл салбар', address: 'Баянзүрх дүүрэг, 100 айлын уулзвар' },
];

export const COURIER_FEE = 5_000;

export const db: { cards: CardRecord[]; transactions: Transaction[]; orders: OrderRecord[] } = {
  cards: [
    {
      id: 'card_debit_01',
      productName: 'Платинум',
      kind: 'debit',
      brand: 'visa',
      pan: '4111111111111111',
      cvv: '123',
      pin: '1234',
      last4: '1111',
      holderName: 'BAT-ERDENE D',
      expiry: '08/29',
      status: 'active',
      balance: 2_845_300,
      currency: 'MNT',
      limits: { ...DEFAULT_LIMITS },
      design: 'midnight',
    },
    {
      id: 'card_credit_01',
      productName: 'Кредит карт',
      kind: 'credit',
      brand: 'mastercard',
      pan: '5555555555554444',
      cvv: '456',
      pin: '4321',
      last4: '4444',
      holderName: 'BAT-ERDENE D',
      expiry: '03/28',
      status: 'active',
      balance: 3_420_000,
      creditLimit: 5_000_000,
      currency: 'MNT',
      limits: { ...DEFAULT_LIMITS, abroadEnabled: true },
      design: 'gold',
    },
    {
      id: 'card_unionpay_01',
      productName: 'Цалингийн карт',
      kind: 'debit',
      brand: 'unionpay',
      pan: '6200000000000005',
      cvv: '789',
      pin: '0000',
      last4: '0005',
      holderName: 'BAT-ERDENE D',
      expiry: '11/27',
      status: 'frozen',
      balance: 156_000,
      currency: 'MNT',
      limits: { ...DEFAULT_LIMITS, onlineEnabled: false },
      design: 'ocean',
    },
  ],
  transactions: generateTransactions(),
  orders: [
    // Seed: a physical card ordered 2 days ago, already ready for activation
    {
      id: 'ord_seed_01',
      productId: 'prod_standard',
      productName: 'Стандарт дебит',
      design: 'graphite',
      nameOnCard: 'BAT-ERDENE D',
      delivery: { type: 'branch', branchId: 'br_central' },
      fee: 5_000,
      brand: 'visa',
      kind: 'debit',
      requiresApproval: false,
      instant: false,
      createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      stepMs: 9 * 3_600_000,
    },
  ],
};

function generateTransactions(): Transaction[] {
  const samples: [string, TransactionCategory, number][] = [
    ['Номин супермаркет', 'shopping', -84_500],
    ['Тэдийбэр кофе', 'food', -12_000],
    ['UBCab', 'transport', -15_800],
    ['Цалин', 'income', 2_400_000],
    ['Хаан банк ATM', 'atm', -200_000],
    ['Shangri-La кино театр', 'entertainment', -36_000],
    ['Юнител', 'utilities', -29_900],
    ['Kfc', 'food', -27_400],
    ['E-Mart', 'shopping', -132_700],
    ['Шилжүүлэг: Болормаа', 'transfer', -50_000],
    ['Нийтийн тээвэр', 'transport', -1_000],
    ['Netflix', 'entertainment', -32_000],
    ['Тос дэлгүүр', 'shopping', -9_800],
    ['Цахилгаан түгээх сүлжээ', 'utilities', -64_200],
    ['Шилжүүлэг: Ганбат', 'income', 120_000],
  ];
  const cardIds = ['card_debit_01', 'card_debit_01', 'card_credit_01', 'card_unionpay_01'];
  const now = Date.now();
  const list: Transaction[] = [];
  for (let i = 0; i < 40; i++) {
    const [merchant, category, amount] = samples[i % samples.length];
    list.push({
      id: `txn_${i.toString().padStart(3, '0')}`,
      cardId: cardIds[i % cardIds.length],
      merchant,
      category,
      amount,
      currency: 'MNT',
      status: i === 0 ? 'pending' : i === 7 ? 'declined' : 'completed',
      // Spread over the last ~2 weeks, newest first
      createdAt: new Date(now - i * 7.5 * 3_600_000 - (i % 3) * 1_100_000).toISOString(),
    });
  }
  return list;
}

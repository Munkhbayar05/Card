/**
 * Card ordering API (mock).
 *
 * Order pipeline:  submitted → approved → printing → ready → activated
 *                  (cancel allowed while submitted / approved)
 *
 * Virtual cards skip the pipeline: the card is issued in the same request.
 * For the demo the physical pipeline advances on a timer (STEP_MS per stage),
 * which the orders screen picks up by polling, as it would with a real backend.
 */
import type {
  Card,
  CardOrder,
  NewOrderInput,
  OrderStatus,
  OrderStep,
} from '@/types/card';
import { generatePan, isValidNameOnCard } from '@/utils/card-number';

import { ApiError, delay, toPublic } from './cards-api';
import {
  branches,
  COURIER_FEE,
  db,
  DEFAULT_LIMITS,
  products,
  type CardRecord,
  type OrderRecord,
} from './mock-db';

/** Time each physical stage takes in the demo */
export const STEP_MS = 15_000;
/** Cards + open orders a customer may hold */
export const MAX_CARDS = 6;

const PIPELINE: OrderStatus[] = ['submitted', 'approved', 'printing', 'ready', 'activated'];

/** Derive the live status and timeline of an order from its timestamps. */
function present(order: OrderRecord, now = Date.now()): CardOrder {
  const created = Date.parse(order.createdAt);
  const stepMs = order.stepMs ?? STEP_MS;
  const at = (i: number) => new Date(created + i * stepMs).toISOString();

  let status: OrderStatus;
  let steps: OrderStep[];

  if (order.cancelledAt) {
    status = 'cancelled';
    const cancelled = Date.parse(order.cancelledAt);
    steps = PIPELINE.slice(0, 4)
      .map((s, i) => ({ status: s, at: created + i * stepMs <= cancelled ? at(i) : null }))
      .filter((s) => s.at)
      .concat({ status: 'cancelled', at: order.cancelledAt });
  } else if (order.instant || order.activatedAt) {
    status = 'activated';
    steps = PIPELINE.map((s, i) => ({
      status: s,
      at: s === 'activated' ? (order.activatedAt ?? order.createdAt) : order.instant ? order.createdAt : at(i),
    }));
  } else {
    const stage = Math.min(3, Math.floor((now - created) / stepMs));
    status = PIPELINE[stage];
    steps = PIPELINE.map((s, i) => ({ status: s, at: i <= stage ? at(i) : null }));
  }

  const { brand: _b, kind: _k, requiresApproval: _r, instant: _i, cancelledAt: _c, activatedAt: _a, stepMs: _s, ...rest } = order;
  return { ...rest, status, steps };
}

function openOrders() {
  return db.orders.filter((o) => !o.cancelledAt && !o.activatedAt && !o.instant);
}

function issueCard(order: OrderRecord): CardRecord {
  const pan = generatePan(order.brand);
  const expires = new Date();
  expires.setFullYear(expires.getFullYear() + (order.instant ? 3 : 5));
  const record: CardRecord = {
    id: `card_${Date.now().toString(36)}`,
    productName: order.productName,
    kind: order.kind,
    brand: order.brand,
    pan,
    cvv: String(Math.floor(100 + Math.random() * 900)),
    // Physical cards get their PIN in a sealed envelope / SMS in real life
    pin: String(Math.floor(1000 + Math.random() * 9000)),
    last4: pan.slice(-4),
    holderName: order.nameOnCard,
    expiry: `${String(expires.getMonth() + 1).padStart(2, '0')}/${String(expires.getFullYear()).slice(-2)}`,
    status: 'active',
    balance: 0,
    creditLimit: order.kind === 'credit' ? 3_000_000 : undefined,
    currency: 'MNT',
    limits: {
      ...DEFAULT_LIMITS,
      // Virtual cards exist for online use; no ATM, no tap-to-pay
      ...(order.kind === 'virtual' && { atmWithdrawal: 0, contactlessEnabled: false }),
    },
    design: order.design,
  };
  if (record.kind === 'credit') record.balance = record.creditLimit!;
  db.cards.push(record);
  return record;
}

export const ordersApi = {
  async listProducts() {
    await delay(250);
    return products.map((p) => ({ ...p, designs: [...p.designs] }));
  },

  async listBranches() {
    await delay(150);
    return branches.map((b) => ({ ...b }));
  },

  courierFee: COURIER_FEE,

  async listOrders(): Promise<CardOrder[]> {
    await delay(300);
    return db.orders
      .map((o) => present(o))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  /** Returns the order, plus the new card for instant (virtual) products. */
  async createOrder(input: NewOrderInput): Promise<{ order: CardOrder; card?: Card }> {
    await delay(700);
    const product = products.find((p) => p.id === input.productId);
    if (!product) throw new ApiError('NOT_FOUND', 'Бүтээгдэхүүн олдсонгүй');

    const name = input.nameOnCard.trim().toUpperCase();
    if (!isValidNameOnCard(name)) {
      throw new ApiError('INVALID_INPUT', 'Картан дээрх нэрийг латин том үсгээр бичнэ үү');
    }
    if (!product.designs.includes(input.design)) {
      throw new ApiError('INVALID_INPUT', 'Энэ дизайн уг картад байхгүй');
    }

    const activeCards = db.cards.filter((c) => c.status !== 'blocked').length;
    if (activeCards + openOrders().length >= MAX_CARDS) {
      throw new ApiError('TOO_MANY_CARDS', `Нэг харилцагч ${MAX_CARDS}-аас олон карттай байх боломжгүй`);
    }
    if (!product.instant && openOrders().some((o) => o.productId === product.id)) {
      throw new ApiError('DUPLICATE_ORDER', 'Энэ картын захиалга тань аль хэдийн явагдаж байна');
    }

    let fee = product.fee;
    if (!product.instant) {
      const d = input.delivery;
      if (!d) throw new ApiError('INVALID_INPUT', 'Хүргэлтийн хэлбэрээ сонгоно уу');
      if (d.type === 'branch' && !branches.some((b) => b.id === d.branchId)) {
        throw new ApiError('INVALID_INPUT', 'Салбар олдсонгүй');
      }
      if (d.type === 'courier') {
        if (d.address.trim().length < 10) throw new ApiError('INVALID_INPUT', 'Хаягаа дэлгэрэнгүй бичнэ үү');
        if (!/^[6-9]\d{7}$/.test(d.phone)) throw new ApiError('INVALID_INPUT', 'Утасны дугаар 8 оронтой байх ёстой');
        fee += COURIER_FEE;
      }
    }

    const record: OrderRecord = {
      id: `ord_${Date.now().toString(36)}`,
      productId: product.id,
      productName: product.name,
      design: input.design,
      nameOnCard: name,
      delivery: product.instant ? null : input.delivery!,
      fee,
      brand: product.brand,
      kind: product.kind,
      requiresApproval: product.requiresApproval,
      instant: product.instant,
      createdAt: new Date().toISOString(),
    };

    let card: Card | undefined;
    if (product.instant) {
      const issued = issueCard(record);
      record.cardId = issued.id;
      card = toPublic(issued);
    }
    db.orders.push(record);
    return { order: present(record), card };
  },

  async cancelOrder(orderId: string): Promise<CardOrder> {
    await delay();
    const record = db.orders.find((o) => o.id === orderId);
    if (!record) throw new ApiError('NOT_FOUND', 'Захиалга олдсонгүй');
    const { status } = present(record);
    if (status !== 'submitted' && status !== 'approved') {
      throw new ApiError('ORDER_NOT_CANCELLABLE', 'Карт хэвлэгдэж эхэлсэн тул цуцлах боломжгүй');
    }
    record.cancelledAt = new Date().toISOString();
    return present(record);
  },

  /** The customer has the physical card in hand and turns it on. */
  async activateOrder(orderId: string): Promise<{ order: CardOrder; card: Card }> {
    await delay();
    const record = db.orders.find((o) => o.id === orderId);
    if (!record) throw new ApiError('NOT_FOUND', 'Захиалга олдсонгүй');
    if (present(record).status !== 'ready') {
      throw new ApiError('ORDER_NOT_READY', 'Карт хараахан бэлэн болоогүй байна');
    }
    const issued = issueCard(record);
    record.cardId = issued.id;
    record.activatedAt = new Date().toISOString();
    return { order: present(record), card: toPublic(issued) };
  },
};

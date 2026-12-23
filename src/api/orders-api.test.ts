import type { NewOrderInput } from '@/types/card';
import { isValidLuhn } from '@/utils/card-number';

import type * as CardsApiModule from './cards-api';
import type * as OrdersApiModule from './orders-api';

let orders: typeof OrdersApiModule;
let cards: typeof CardsApiModule;
beforeEach(() => {
  jest.resetModules();
  cards = require('./cards-api');
  orders = require('./orders-api');
});
afterEach(() => jest.restoreAllMocks());

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'resolved',
    (e) => (e instanceof cards.ApiError ? e.code : String(e)),
  );

/** Pretend `ms` have passed since now (the pipeline reads Date.now()). */
function travel(ms: number) {
  const real = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(real + ms);
}

const platinum: NewOrderInput = {
  productId: 'prod_platinum',
  design: 'gold',
  nameOnCard: 'bat erdene',
  delivery: { type: 'branch', branchId: 'br_sansar' },
};

describe('createOrder', () => {
  it('issues a virtual card instantly, without exposing its number', async () => {
    const before = (await cards.cardsApi.listCards()).length;
    const { order, card } = await orders.ordersApi.createOrder({
      productId: 'prod_virtual',
      design: 'graphite',
      nameOnCard: 'BAT ERDENE',
    });
    expect(order.status).toBe('activated');
    expect(order.delivery).toBeNull();
    expect(card).toBeDefined();
    expect(card).not.toHaveProperty('pan');
    expect(card!.limits.atmWithdrawal).toBe(0);
    expect(card!.limits.contactlessEnabled).toBe(false);
    expect((await cards.cardsApi.listCards()).length).toBe(before + 1);

    const { pan } = await cards.cardsApi.revealSensitive(card!.id);
    expect(isValidLuhn(pan)).toBe(true);
    expect(pan.slice(-4)).toBe(card!.last4);
  });

  it('upper-cases the name and validates it', async () => {
    const { order } = await orders.ordersApi.createOrder(platinum);
    expect(order.nameOnCard).toBe('BAT ERDENE');
    expect(await codeOf(orders.ordersApi.createOrder({ ...platinum, nameOnCard: 'Бат' }))).toBe('INVALID_INPUT');
  });

  it('refuses a design the product does not offer', async () => {
    // Platinum comes in gold / midnight only
    expect(await codeOf(orders.ordersApi.createOrder({ ...platinum, design: 'ocean' }))).toBe('INVALID_INPUT');
  });

  it('requires a delivery method for physical cards', async () => {
    expect(await codeOf(orders.ordersApi.createOrder({ ...platinum, delivery: undefined }))).toBe('INVALID_INPUT');
    expect(
      await codeOf(orders.ordersApi.createOrder({ ...platinum, delivery: { type: 'branch', branchId: 'x' } })),
    ).toBe('INVALID_INPUT');
  });

  it('validates courier address and phone, and adds the courier fee', async () => {
    const courier = (address: string, phone: string): NewOrderInput => ({
      ...platinum,
      delivery: { type: 'courier', address, phone },
    });
    expect(await codeOf(orders.ordersApi.createOrder(courier('short', '99112233')))).toBe('INVALID_INPUT');
    expect(await codeOf(orders.ordersApi.createOrder(courier('Сүхбаатар дүүрэг, 1-р хороо', '12345678')))).toBe(
      'INVALID_INPUT',
    );
    const { order } = await orders.ordersApi.createOrder(courier('Сүхбаатар дүүрэг, 1-р хороо', '99112233'));
    const product = (await orders.ordersApi.listProducts()).find((p) => p.id === platinum.productId)!;
    expect(order.fee).toBe(product.fee + orders.ordersApi.courierFee);
  });

  it('blocks a second open order for the same product', async () => {
    await orders.ordersApi.createOrder(platinum);
    expect(await codeOf(orders.ordersApi.createOrder(platinum))).toBe('DUPLICATE_ORDER');
  });

  it('caps cards + open orders per customer', async () => {
    const virtual = { productId: 'prod_virtual', design: 'graphite' as const, nameOnCard: 'BAT' };
    let code = 'resolved';
    for (let i = 0; i < 10 && code === 'resolved'; i++) {
      code = await codeOf(orders.ordersApi.createOrder(virtual));
    }
    expect(code).toBe('TOO_MANY_CARDS');
  });
});

describe('order pipeline', () => {
  it('moves through the stages over time and stops at ready', async () => {
    const { order } = await orders.ordersApi.createOrder(platinum);
    expect(order.status).toBe('submitted');

    const statusAfter = async (ms: number) => {
      travel(ms);
      const list = await orders.ordersApi.listOrders();
      jest.restoreAllMocks();
      return list.find((o) => o.id === order.id)!.status;
    };
    expect(await statusAfter(orders.STEP_MS)).toBe('approved');
    expect(await statusAfter(orders.STEP_MS * 2)).toBe('printing');
    expect(await statusAfter(orders.STEP_MS * 3)).toBe('ready');
    expect(await statusAfter(orders.STEP_MS * 50)).toBe('ready');
  });

  it('can be cancelled only before printing', async () => {
    const first = await orders.ordersApi.createOrder(platinum);
    const cancelled = await orders.ordersApi.cancelOrder(first.order.id);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.steps.at(-1)?.status).toBe('cancelled');

    // A cancelled order no longer counts as open, so the same product can be ordered again
    const second = await orders.ordersApi.createOrder(platinum);
    travel(orders.STEP_MS * 2);
    expect(await codeOf(orders.ordersApi.cancelOrder(second.order.id))).toBe('ORDER_NOT_CANCELLABLE');
  });

  it('activates only when ready, issuing the card', async () => {
    const { order } = await orders.ordersApi.createOrder(platinum);
    expect(await codeOf(orders.ordersApi.activateOrder(order.id))).toBe('ORDER_NOT_READY');

    travel(orders.STEP_MS * 3);
    const { order: done, card } = await orders.ordersApi.activateOrder(order.id);
    expect(done.status).toBe('activated');
    expect(done.cardId).toBe(card.id);
    expect(card.holderName).toBe('BAT ERDENE');
    expect(card.design).toBe('gold');
    expect(await codeOf(orders.ordersApi.activateOrder(order.id))).toBe('ORDER_NOT_READY');
  });
});

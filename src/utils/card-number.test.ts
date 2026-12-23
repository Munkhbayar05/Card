import {
  detectBrand,
  formatCardNumber,
  generatePan,
  isValidLuhn,
  isValidNameOnCard,
  luhnCheckDigit,
  maskCardNumber,
} from './card-number';

describe('isValidLuhn', () => {
  it.each(['4111111111111111', '5555555555554444', '6200000000000005', '4111 1111 1111 1111'])(
    'accepts the test number %s',
    (n) => expect(isValidLuhn(n)).toBe(true),
  );

  it('rejects a single-digit typo', () => {
    expect(isValidLuhn('4111111111111112')).toBe(false);
  });

  it('rejects numbers that are too short or too long', () => {
    expect(isValidLuhn('0')).toBe(false);
    expect(isValidLuhn('42424242424')).toBe(false); // 11 digits
    expect(isValidLuhn('4'.repeat(20))).toBe(false);
  });
});

describe('detectBrand', () => {
  it.each([
    ['4111111111111111', 'visa'],
    ['5105105105105100', 'mastercard'],
    ['5555555555554444', 'mastercard'],
    ['2221000000000009', 'mastercard'],
    ['2720990000000000', 'mastercard'],
    ['2721000000000000', 'unknown'],
    ['5600000000000000', 'unknown'],
    ['6200000000000005', 'unionpay'],
    ['', 'unknown'],
  ])('%s -> %s', (n, brand) => expect(detectBrand(n)).toBe(brand));
});

describe('formatting', () => {
  it('groups digits by four', () => {
    expect(formatCardNumber('4111111111111111')).toBe('4111 1111 1111 1111');
    expect(formatCardNumber('4111-1111 11')).toBe('4111 1111 11');
  });

  it('masks all but the last four', () => {
    expect(maskCardNumber('4444')).toBe('•••• •••• •••• 4444');
  });
});

describe('generatePan', () => {
  it('always produces a 16-digit, Luhn-valid number of the requested brand', () => {
    for (const brand of ['visa', 'mastercard', 'unionpay'] as const) {
      for (let i = 0; i < 200; i++) {
        const pan = generatePan(brand);
        expect(pan).toMatch(/^\d{16}$/);
        expect(isValidLuhn(pan)).toBe(true);
        expect(detectBrand(pan)).toBe(brand);
      }
    }
  });

  it('computes the check digit', () => {
    expect(luhnCheckDigit('411111111111111')).toBe(1);
  });
});

describe('isValidNameOnCard', () => {
  it.each(['BAT ERDENE', 'B. BOLD', 'ANNA-MARIA'])('accepts %s', (n) => expect(isValidNameOnCard(n)).toBe(true));
  it.each(['Бат Эрдэнэ', 'bat erdene', 'A', 'X'.repeat(27), '1BAT'])('rejects %s', (n) =>
    expect(isValidNameOnCard(n)).toBe(false),
  );
});

import { formatDayLabel, formatMoney } from './format';

describe('formatMoney', () => {
  it('adds thousands separators and the tögrög sign', () => {
    expect(formatMoney(0)).toBe('0₮');
    expect(formatMoney(999)).toBe('999₮');
    expect(formatMoney(1_250_000)).toBe('1,250,000₮');
  });

  it('uses a real minus for spending and an optional plus for income', () => {
    expect(formatMoney(-45_000)).toBe('−45,000₮');
    expect(formatMoney(45_000, { sign: true })).toBe('+45,000₮');
    expect(formatMoney(45_000)).toBe('45,000₮');
  });

  it('never shows a signed zero after rounding', () => {
    expect(formatMoney(-0.4)).toBe('0₮');
    expect(formatMoney(0.4, { sign: true })).toBe('0₮');
  });
});

describe('formatDayLabel', () => {
  const now = new Date(2026, 11, 23, 10, 0);

  it('names today and yesterday', () => {
    expect(formatDayLabel(new Date(2026, 11, 23, 0, 5).toISOString(), now)).toBe('Өнөөдөр');
    expect(formatDayLabel(new Date(2026, 11, 22, 23, 59).toISOString(), now)).toBe('Өчигдөр');
  });

  it('falls back to the date', () => {
    expect(formatDayLabel(new Date(2026, 11, 19, 12, 0).toISOString(), now)).toBe('12-р сарын 19');
  });
});

import { isWeakPin } from './pin';

describe('isWeakPin', () => {
  it.each(['0000', '1111', '9999', '1234', '2345', '6789', '4321', '9876', '0123'])('%s is weak', (pin) =>
    expect(isWeakPin(pin)).toBe(true),
  );
  it.each(['2580', '1357', '9024', '1123', '1243'])('%s is fine', (pin) => expect(isWeakPin(pin)).toBe(false));
});

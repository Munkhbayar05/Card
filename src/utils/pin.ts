/** Shared PIN rule for card PINs and the app passcode: no 1111, no 1234 / 4321. */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true;
  return '0123456789'.includes(pin) || '9876543210'.includes(pin);
}

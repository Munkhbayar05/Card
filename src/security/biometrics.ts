import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export type BiometricKind = 'face' | 'fingerprint' | null;

/** Which biometric the device can use right now (hardware present and enrolled). */
export async function getBiometricKind(): Promise<BiometricKind> {
  if (Platform.OS === 'web') return null;
  const [hardware, enrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  if (!hardware || !enrolled) return null;
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'face';
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'fingerprint';
  return null;
}

export type BiometricResult = 'success' | 'cancelled' | 'failed' | 'unavailable';

/**
 * Biometrics only: we turn off the device-passcode fallback and use our own
 * app PIN instead, so a person who knows the phone passcode still cannot get in.
 */
export async function authenticateBiometric(reason: string): Promise<BiometricResult> {
  if (!(await getBiometricKind())) return 'unavailable';
  const res = await LocalAuthentication.authenticateAsync({
    promptMessage: reason,
    cancelLabel: 'Болих',
    fallbackLabel: 'PIN код ашиглах',
    disableDeviceFallback: true,
  });
  if (res.success) return 'success';
  if (res.error === 'user_cancel' || res.error === 'system_cancel' || res.error === 'app_cancel' || res.error === 'user_fallback') {
    return 'cancelled';
  }
  if (res.error === 'not_enrolled' || res.error === 'not_available' || res.error === 'passcode_not_set') {
    return 'unavailable';
  }
  return 'failed';
}

export const BIOMETRIC_LABEL: Record<Exclude<BiometricKind, null>, string> = {
  face: 'Face ID',
  fingerprint: 'Хурууны хээ',
};

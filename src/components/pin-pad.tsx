import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import type { BiometricKind } from '@/security/biometrics';

type Props = {
  title: string;
  subtitle?: string;
  /** Shown in red under the dots */
  error?: string | null;
  /** Change this number to replay the shake animation (e.g. on each wrong try) */
  errorKey?: number;
  length?: number;
  /** Called once all digits are in; the pad clears itself afterwards. */
  onComplete: (pin: string) => void | Promise<void>;
  biometric?: BiometricKind;
  onBiometric?: () => void;
  disabled?: boolean;
  busy?: boolean;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'] as const;

export function PinPad({
  title,
  subtitle,
  error,
  errorKey = 0,
  length = 4,
  onComplete,
  biometric,
  onBiometric,
  disabled,
  busy,
}: Props) {
  const theme = useTheme();
  const [value, setValue] = useState('');
  const [shake] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!errorKey) return;
    Animated.sequence(
      [12, -12, 8, -8, 4, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 50, useNativeDriver: true })),
    ).start();
  }, [errorKey, shake]);

  async function press(key: (typeof KEYS)[number]) {
    if (disabled || busy) return;
    if (key === 'bio') return onBiometric?.();
    if (key === 'del') return setValue((v) => v.slice(0, -1));
    const next = value + key;
    if (next.length > length) return;
    setValue(next);
    if (next.length === length) {
      try {
        await onComplete(next);
      } finally {
        setValue('');
      }
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{subtitle}</Text> : null}

      <Animated.View
        style={[styles.dots, { transform: [{ translateX: shake }] }]}
        accessibilityLabel={`${value.length} / ${length} орон оруулсан`}>
        {Array.from({ length }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { borderColor: error ? theme.danger : theme.text },
              i < value.length && { backgroundColor: error ? theme.danger : theme.text },
            ]}
          />
        ))}
      </Animated.View>

      <View style={styles.errorBox}>
        {busy ? (
          <ActivityIndicator />
        ) : error ? (
          <Text style={[styles.error, { color: theme.danger }]} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </View>

      <View style={styles.grid}>
        {KEYS.map((k) => {
          if (k === 'bio' && !(biometric && onBiometric)) return <View key={k} style={styles.key} />;
          return (
            <Pressable
              key={k}
              testID={k === 'bio' ? 'pin-biometric' : k === 'del' ? 'pin-delete' : `pin-key-${k}`}
              onPress={() => press(k)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={k === 'bio' ? 'Биометрээр нэвтрэх' : k === 'del' ? 'Устгах' : k}
              style={({ pressed }) => [
                styles.key,
                k !== 'bio' && k !== 'del' && { backgroundColor: theme.backgroundElement },
                pressed && { backgroundColor: theme.backgroundSelected },
                disabled && { opacity: 0.4 },
              ]}>
              {k === 'bio' ? (
                <SymbolView
                  name={
                    biometric === 'face'
                      ? { ios: 'faceid', android: 'face', web: 'face' }
                      : { ios: 'touchid', android: 'fingerprint', web: 'fingerprint' }
                  }
                  tintColor={theme.primary}
                  size={30}
                />
              ) : k === 'del' ? (
                <SymbolView
                  name={{ ios: 'delete.left', android: 'backspace', web: 'backspace' }}
                  tintColor={theme.text}
                  size={24}
                />
              ) : (
                <Text style={[styles.keyText, { color: theme.text }]}>{k}</Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const KEY_SIZE = 76;

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  subtitle: { fontSize: 14, textAlign: 'center', paddingHorizontal: 24 },
  dots: { flexDirection: 'row', gap: 18, marginTop: 20 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  errorBox: { height: 40, justifyContent: 'center' },
  error: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  grid: { width: KEY_SIZE * 3 + 24 * 2, flexDirection: 'row', flexWrap: 'wrap', gap: 24, rowGap: 16 },
  key: { width: KEY_SIZE, height: KEY_SIZE, borderRadius: KEY_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 30, fontWeight: '500' },
});

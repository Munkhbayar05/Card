import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { CardDesigns, Fonts, Radius } from '@/constants/theme';
import type { Card, SensitiveCardData } from '@/types/card';
import { BRAND_LABEL, formatCardNumber, maskCardNumber } from '@/utils/card-number';

/** ISO/IEC 7810 ID-1 card ratio (85.60 × 53.98 mm) */
export const CARD_ASPECT = 1.586;

const KIND_LABEL = { debit: 'Дебит', credit: 'Кредит', virtual: 'Виртуал' } as const;

type Props = {
  card: Card;
  width: number;
  /** When set, the full number and CVV are shown on the card face. */
  sensitive?: SensitiveCardData | null;
};

export function BankCard({ card, width, sensitive }: Props) {
  const palette = CardDesigns[card.design];
  const height = width / CARD_ASPECT;
  const frozen = card.status === 'frozen';
  // Virtual cards have no chip or NFC antenna
  const virtual = card.kind === 'virtual';
  const textColor = { color: palette.text };

  return (
    <View
      style={[styles.card, { width, height, backgroundColor: palette.base }]}
      accessibilityLabel={`${card.productName}, ${BRAND_LABEL[card.brand]} карт, сүүлийн 4 орон ${card.last4.split('').join(' ')}${frozen ? ', түр хаасан' : ''}`}>
      {/* Decorative shapes in place of a gradient */}
      <View style={[styles.circle, styles.circleA, { backgroundColor: palette.accent }]} />
      <View style={[styles.circle, styles.circleB, { backgroundColor: palette.accent }]} />

      <View style={styles.topRow}>
        <View>
          <Text style={[styles.bankName, textColor]}>MonBank</Text>
          <Text style={[styles.product, textColor]}>
            {card.productName} · {KIND_LABEL[card.kind]}
          </Text>
        </View>
        {!virtual && (
          <SymbolView
            name={{ ios: 'wave.3.right', android: 'contactless', web: 'contactless' }}
            tintColor={palette.text}
            size={22}
            style={styles.contactless}
          />
        )}
      </View>

      {virtual ? <View style={styles.chipSpacer} /> : <View style={styles.chip} />}

      <Text style={[styles.number, textColor]} selectable={false}>
        {sensitive ? formatCardNumber(sensitive.pan) : maskCardNumber(card.last4)}
      </Text>

      <View style={styles.bottomRow}>
        <View style={styles.meta}>
          <Text style={[styles.metaLabel, textColor]}>ЭЗЭМШИГЧ</Text>
          <Text style={[styles.metaValue, textColor]} numberOfLines={1}>
            {card.holderName}
          </Text>
        </View>
        <View style={styles.meta}>
          <Text style={[styles.metaLabel, textColor]}>ХҮЧИНТЭЙ</Text>
          <Text style={[styles.metaValue, textColor]}>{card.expiry}</Text>
        </View>
        {sensitive && (
          <View style={styles.meta}>
            <Text style={[styles.metaLabel, textColor]}>CVV</Text>
            <Text style={[styles.metaValue, textColor]}>{sensitive.cvv}</Text>
          </View>
        )}
        <Text style={[styles.brand, textColor]}>{BRAND_LABEL[card.brand]}</Text>
      </View>

      {frozen && (
        <View style={styles.frozenOverlay}>
          <SymbolView
            name={{ ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' }}
            tintColor="#FFFFFF"
            size={34}
          />
          <Text style={styles.frozenText}>Түр хаасан</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.xl,
    padding: 20,
    overflow: 'hidden',
    justifyContent: 'space-between',
    borderCurve: 'continuous',
    boxShadow: '0 8px 24px rgba(10, 20, 40, 0.25)',
  },
  circle: { position: 'absolute', borderRadius: 999, opacity: 0.45 },
  circleA: { width: 260, height: 260, top: -120, right: -90 },
  circleB: { width: 180, height: 180, bottom: -110, left: -40, opacity: 0.25 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bankName: { fontSize: 18, fontWeight: '800', letterSpacing: 0.5 },
  product: { fontSize: 12, fontWeight: '500', opacity: 0.8, marginTop: 2 },
  contactless: { width: 22, height: 22, opacity: 0.85 },
  chip: {
    width: 42,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#D9B45A',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
  },
  chipSpacer: { height: 30 },
  number: {
    fontFamily: Fonts?.mono,
    fontSize: 19,
    letterSpacing: 1.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  bottomRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 18 },
  meta: { flexShrink: 1 },
  metaLabel: { fontSize: 9, fontWeight: '600', opacity: 0.7, letterSpacing: 0.8 },
  metaValue: { fontSize: 13, fontWeight: '600', marginTop: 2, fontVariant: ['tabular-nums'] },
  brand: { marginLeft: 'auto', fontSize: 18, fontWeight: '900', fontStyle: 'italic' },
  frozenOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(120, 170, 220, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  frozenText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});

import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MAX_LIMITS } from '@/api/cards-api';
import { Radius } from '@/constants/theme';
import { errorMessage, useCards } from '@/hooks/use-cards';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/security/auth-provider';
import { formatMoney } from '@/utils/format';

type LimitKey = keyof typeof MAX_LIMITS;

const FIELDS: { key: LimitKey; label: string; hint: string; presets: number[] }[] = [
  {
    key: 'dailySpend',
    label: 'Өдрийн нийт зарцуулалт',
    hint: 'Дэлгүүр, онлайн, ATM бүгдийг хамруулна',
    presets: [1_000_000, 3_000_000, 5_000_000, 10_000_000, 20_000_000],
  },
  {
    key: 'atmWithdrawal',
    label: 'ATM бэлэн мөнгө',
    hint: 'Өдөрт ATM-аас авах дээд хэмжээ',
    presets: [500_000, 1_000_000, 2_000_000, 5_000_000],
  },
  {
    key: 'online',
    label: 'Онлайн гүйлгээ',
    hint: 'Интернэт худалдан авалтын өдрийн лимит',
    presets: [500_000, 1_000_000, 3_000_000, 10_000_000],
  },
];

const short = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000} сая` : `${n / 1_000} мянга`);

export function CardLimits({ cardId }: { cardId: string }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { getCard, updateLimits } = useCards();
  const { confirmIdentity } = useAuth();
  const card = getCard(cardId);

  const [values, setValues] = useState<Record<LimitKey, number>>(() => ({
    dailySpend: card?.limits.dailySpend ?? 0,
    atmWithdrawal: card?.limits.atmWithdrawal ?? 0,
    online: card?.limits.online ?? 0,
  }));
  const [saving, setSaving] = useState(false);

  if (!card) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.textSecondary }}>Карт олдсонгүй</Text>
      </View>
    );
  }

  const errors = Object.fromEntries(
    FIELDS.map(({ key }) => {
      const v = values[key];
      let err: string | null = null;
      if (v > MAX_LIMITS[key]) err = `Дээд хэмжээ ${formatMoney(MAX_LIMITS[key])}`;
      else if (key !== 'dailySpend' && v > values.dailySpend) err = 'Өдрийн нийт лимитээс их байж болохгүй';
      return [key, err];
    }),
  ) as Record<LimitKey, string | null>;

  const changed = FIELDS.some(({ key }) => values[key] !== card.limits[key]);
  const increased = FIELDS.some(({ key }) => values[key] > card.limits[key]);
  const valid = FIELDS.every(({ key }) => !errors[key]);

  async function save() {
    // Raising a limit increases what a thief could spend: ask for identity again.
    // Lowering one only reduces risk, so it goes through without the extra step.
    if (increased && !(await confirmIdentity('Лимит нэмэхийг баталгаажуулна уу'))) return;
    setSaving(true);
    try {
      await updateLimits(cardId, values);
      router.back();
    } catch (e) {
      Alert.alert('Алдаа', errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
        <Text style={[styles.cardLine, { color: theme.textSecondary }]}>
          •••• {card.last4} · {card.productName}
        </Text>

        {FIELDS.map(({ key, label, hint, presets }) => {
          const err = errors[key];
          const disabledByToggle = key === 'online' && !card.limits.onlineEnabled;
          return (
            <View key={key} style={[styles.box, { backgroundColor: theme.backgroundElement }]}>
              <View style={styles.boxHeader}>
                <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
                {values[key] !== card.limits[key] && (
                  <Text style={[styles.diff, { color: values[key] > card.limits[key] ? theme.warning : theme.success }]}>
                    {values[key] > card.limits[key] ? '▲' : '▼'} {formatMoney(card.limits[key])}-аас
                  </Text>
                )}
              </View>
              <Text style={[styles.hint, { color: theme.textSecondary }]}>
                {disabledByToggle ? 'Онлайн худалдан авалт унтраалттай байна' : hint}
              </Text>
              <View style={[styles.inputRow, { borderColor: err ? theme.danger : theme.border }]}>
                <TextInput
                  testID={`limit-input-${key}`}
                  value={values[key].toLocaleString('en-US')}
                  onChangeText={(t) => setValues((v) => ({ ...v, [key]: Number(t.replace(/\D/g, '') || 0) }))}
                  keyboardType="number-pad"
                  maxLength={12}
                  style={[styles.input, { color: theme.text }]}
                  accessibilityLabel={label}
                />
                <Text style={[styles.currency, { color: theme.textSecondary }]}>₮</Text>
              </View>
              {err && <Text style={[styles.err, { color: theme.danger }]}>{err}</Text>}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets}>
                {presets.map((p) => {
                  const active = values[key] === p;
                  return (
                    <Pressable
                      key={p}
                      testID={`limit-preset-${key}-${p}`}
                      onPress={() => setValues((v) => ({ ...v, [key]: p }))}
                      style={[styles.chip, { backgroundColor: active ? theme.primary : theme.backgroundSelected }]}>
                      <Text style={[styles.chipText, { color: active ? '#fff' : theme.text }]}>{short(p)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          );
        })}

        <Text style={[styles.note, { color: theme.textSecondary }]}>
          Лимит нэмэхэд Face ID эсвэл PIN кодоор дахин баталгаажуулна. Лимит багасгахад шаардлагагүй.
        </Text>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, borderTopColor: theme.border }]}>
        <Pressable
          testID="limits-save"
          onPress={save}
          disabled={!changed || !valid || saving}
          style={[styles.btn, { backgroundColor: theme.primary, opacity: changed && valid && !saving ? 1 : 0.45 }]}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Хадгалах</Text>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, gap: 14, paddingBottom: 32 },
  cardLine: { fontSize: 14, fontWeight: '600' },
  box: { borderRadius: Radius.lg, padding: 16, gap: 8, borderCurve: 'continuous' },
  boxHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  label: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  diff: { fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 13 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 14, marginTop: 4 },
  input: { flex: 1, fontSize: 22, fontWeight: '700', paddingVertical: 10, fontVariant: ['tabular-nums'] },
  currency: { fontSize: 20, fontWeight: '600' },
  err: { fontSize: 13, fontWeight: '600' },
  presets: { gap: 8, paddingTop: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16 },
  chipText: { fontSize: 13, fontWeight: '600' },
  note: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 4 },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  btn: { height: 52, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});

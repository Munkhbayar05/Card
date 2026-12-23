import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Transaction, TransactionCategory } from '@/types/card';
import { formatDateTime, formatMoney } from '@/utils/format';

export const CATEGORY_META: Record<
  TransactionCategory,
  { label: string; icon: SymbolViewProps['name']; color: string }
> = {
  food: { label: 'Хоол', icon: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' }, color: '#E8833A' },
  transport: { label: 'Тээвэр', icon: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' }, color: '#3A8EE8' },
  shopping: { label: 'Дэлгүүр', icon: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' }, color: '#9B59D0' },
  utilities: { label: 'Төлбөр', icon: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' }, color: '#D4A017' },
  transfer: { label: 'Шилжүүлэг', icon: { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' }, color: '#5E6573' },
  atm: { label: 'ATM', icon: { ios: 'banknote.fill', android: 'local_atm', web: 'local_atm' }, color: '#2E9E6A' },
  entertainment: { label: 'Зугаа цэнгэл', icon: { ios: 'film.fill', android: 'movie', web: 'movie' }, color: '#D04A7A' },
  income: { label: 'Орлого', icon: { ios: 'arrow.down.left', android: 'south_west', web: 'south_west' }, color: '#13854E' },
};

const STATUS_LABEL = { pending: 'Хүлээгдэж буй', declined: 'Татгалзсан', completed: '' } as const;

export function TransactionRow({ txn }: { txn: Transaction }) {
  const theme = useTheme();
  const meta = CATEGORY_META[txn.category];
  const positive = txn.amount > 0;
  const declined = txn.status === 'declined';

  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: meta.color + '22' }]}>
        <SymbolView name={meta.icon} tintColor={meta.color} size={18} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.merchant, { color: theme.text }]} numberOfLines={1}>
          {txn.merchant}
        </Text>
        <Text style={[styles.sub, { color: theme.textSecondary }]}>
          {formatDateTime(txn.createdAt)}
          {txn.status !== 'completed' && (
            <Text style={{ color: declined ? theme.danger : theme.warning }}>
              {'  ·  '}
              {STATUS_LABEL[txn.status]}
            </Text>
          )}
        </Text>
      </View>
      <Text
        style={[
          styles.amount,
          { color: positive ? theme.success : theme.text },
          declined && { textDecorationLine: 'line-through', color: theme.textSecondary },
        ]}>
        {formatMoney(txn.amount, { sign: true })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  icon: { width: 40, height: 40, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1 },
  merchant: { fontSize: 15, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
});

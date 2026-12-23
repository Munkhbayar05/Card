import { router } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cardsApi } from '@/api/cards-api';
import { BankCard } from '@/components/bank-card';
import { TransactionRow } from '@/components/transaction-row';
import { BottomTabInset, Radius } from '@/constants/theme';
import { errorMessage, useCards } from '@/hooks/use-cards';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/security/auth-provider';
import type { Transaction } from '@/types/card';
import { formatMoney } from '@/utils/format';

const H_PADDING = 20;
const CARD_GAP = 12;

export function Cards() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { cards, loading, error, refresh, toggleFreeze } = useCards();
  const { lock } = useAuth();
  const [index, setIndex] = useState(0);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [busy, setBusy] = useState(false);

  const cardWidth = Math.min(width - H_PADDING * 2, 420);
  const selected = cards[index];
  const selectedId = selected?.id;

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    cardsApi.listTransactions({ cardId: selectedId }).then((list) => {
      if (!cancelled) setRecent(list.slice(0, 5));
    });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  async function onToggleFreeze() {
    if (!selected) return;
    setBusy(true);
    try {
      await toggleFreeze(selected.id);
    } catch (e) {
      Alert.alert('Алдаа', errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading && cards.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (error && cards.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text, marginBottom: 12 }}>{error}</Text>
        <Pressable onPress={refresh}>
          <Text style={{ color: theme.primary, fontWeight: '600' }}>Дахин ачаалах</Text>
        </Pressable>
      </View>
    );
  }

  const frozen = selected?.status === 'frozen';

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: BottomTabInset + 24 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={[styles.greeting, { color: theme.textSecondary }]}>Сайн байна уу,</Text>
            <Text style={[styles.title, { color: theme.text }]}>Миний картууд</Text>
          </View>
          <Pressable
            onPress={lock}
            testID="app-lock"
            accessibilityRole="button"
            accessibilityLabel="Аппыг түгжих"
            style={({ pressed }) => [styles.lockBtn, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.7 : 1 }]}>
            <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} tintColor={theme.text} size={16} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/order/new')}
            accessibilityRole="button"
            accessibilityLabel="Шинэ карт захиалах"
            style={({ pressed }) => [styles.addBtn, { backgroundColor: theme.primary, opacity: pressed ? 0.7 : 1 }]}>
            <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor="#fff" size={16} />
            <Text style={styles.addText}>Карт</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => router.push('/orders')}
          style={[styles.ordersLink, { backgroundColor: theme.backgroundElement }]}>
          <SymbolView
            name={{ ios: 'shippingbox.fill', android: 'local_shipping', web: 'local_shipping' }}
            tintColor={theme.primary}
            size={18}
          />
          <Text style={[styles.ordersText, { color: theme.text }]}>Миний захиалгууд</Text>
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            tintColor={theme.textSecondary}
            size={14}
          />
        </Pressable>

        <FlatList
          data={cards}
          keyExtractor={(c) => c.id}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + CARD_GAP}
          decelerationRate="fast"
          contentContainerStyle={{ paddingHorizontal: H_PADDING, gap: CARD_GAP, paddingVertical: 12 }}
          onMomentumScrollEnd={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.x / (cardWidth + CARD_GAP));
            setIndex(Math.max(0, Math.min(i, cards.length - 1)));
          }}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/card/${item.id}`)}>
              <BankCard card={item} width={cardWidth} />
            </Pressable>
          )}
        />

        <View style={styles.dots}>
          {cards.map((c, i) => (
            <View
              key={c.id}
              style={[
                styles.dot,
                { backgroundColor: i === index ? theme.primary : theme.backgroundSelected },
              ]}
            />
          ))}
        </View>

        {selected && (
          <View style={styles.section}>
            <View style={[styles.balanceBox, { backgroundColor: theme.backgroundElement }]}>
              <Text style={[styles.balanceLabel, { color: theme.textSecondary }]}>
                {selected.kind === 'credit' ? 'Ашиглах боломжтой зээл' : 'Үлдэгдэл'}
              </Text>
              <Text style={[styles.balance, { color: theme.text }]}>
                {formatMoney(selected.balance)}
              </Text>
              {selected.creditLimit && (
                <Text style={[styles.balanceLabel, { color: theme.textSecondary }]}>
                  Нийт лимит {formatMoney(selected.creditLimit)}
                </Text>
              )}
            </View>

            <View style={styles.actions}>
              <ActionButton
                icon={
                  frozen
                    ? { ios: 'lock.open.fill', android: 'lock_open', web: 'lock_open' }
                    : { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' }
                }
                label={frozen ? 'Нээх' : 'Түр хаах'}
                onPress={onToggleFreeze}
                disabled={busy}
                color={frozen ? theme.success : theme.frozen}
              />
              <ActionButton
                icon={{ ios: 'eye.fill', android: 'visibility', web: 'visibility' }}
                label="Дугаар харах"
                onPress={() => router.push(`/card/${selected.id}`)}
                color={theme.primary}
              />
              <ActionButton
                icon={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }}
                label="Лимит"
                onPress={() => router.push(`/card/limits/${selected.id}`)}
                color={theme.primary}
              />
            </View>

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Сүүлийн гүйлгээ</Text>
              <Pressable onPress={() => router.push('/transactions')}>
                <Text style={{ color: theme.primary, fontWeight: '600' }}>Бүгд</Text>
              </Pressable>
            </View>
            <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
              {recent.length === 0 ? (
                <Text style={{ color: theme.textSecondary, paddingVertical: 16 }}>Гүйлгээ алга</Text>
              ) : (
                recent.map((t) => <TransactionRow key={t.id} txn={t} />)
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ActionButton(props: {
  icon: SymbolViewProps['name'];
  label: string;
  onPress: () => void;
  color: string;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: theme.backgroundElement, opacity: pressed || props.disabled ? 0.6 : 1 },
      ]}>
      <View style={[styles.actionIcon, { backgroundColor: props.color + '1F' }]}>
        <SymbolView name={props.icon} tintColor={props.color} size={20} />
      </View>
      <Text style={[styles.actionLabel, { color: theme.text }]}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: H_PADDING, paddingTop: 12, flexDirection: 'row', alignItems: 'flex-end' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 19,
    marginBottom: 4,
  },
  addText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  lockBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginBottom: 4, marginRight: 8 },
  ordersLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: H_PADDING,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.md,
  },
  ordersText: { flex: 1, fontSize: 15, fontWeight: '600' },
  greeting: { fontSize: 15 },
  title: { fontSize: 28, fontWeight: '800', marginTop: 2 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  section: { paddingHorizontal: H_PADDING, marginTop: 20, gap: 16 },
  balanceBox: { borderRadius: Radius.lg, padding: 16, gap: 4, borderCurve: 'continuous' },
  balanceLabel: { fontSize: 13 },
  balance: { fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    borderRadius: Radius.lg,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 8,
    borderCurve: 'continuous',
  },
  actionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 13, fontWeight: '600' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  list: { borderRadius: Radius.lg, paddingHorizontal: 14, paddingVertical: 4, borderCurve: 'continuous' },
});

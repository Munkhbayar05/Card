import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, SectionList, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cardsApi } from '@/api/cards-api';
import { CATEGORY_META, TransactionRow } from '@/components/transaction-row';
import { BottomTabInset, Radius } from '@/constants/theme';
import { useCards } from '@/hooks/use-cards';
import { useTheme } from '@/hooks/use-theme';
import type { Transaction, TransactionCategory } from '@/types/card';
import { formatDayLabel } from '@/utils/format';

type Filter = 'all' | TransactionCategory;

export function Transactions() {
  const theme = useTheme();
  const { cards } = useCards();
  const [all, setAll] = useState<Transaction[] | null>(null);
  const [cardId, setCardId] = useState<string | 'all'>('all');
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    cardsApi.listTransactions().then(setAll);
  }, []);

  const sections = useMemo(() => {
    const list = (all ?? []).filter(
      (t) => (cardId === 'all' || t.cardId === cardId) && (filter === 'all' || t.category === filter),
    );
    const groups = new Map<string, Transaction[]>();
    for (const t of list) {
      const key = formatDayLabel(t.createdAt);
      groups.set(key, [...(groups.get(key) ?? []), t]);
    }
    return [...groups].map(([title, data]) => ({ title, data }));
  }, [all, cardId, filter]);

  const categories = Object.keys(CATEGORY_META) as TransactionCategory[];

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: theme.background }]}>
      <Text style={[styles.title, { color: theme.text }]}>Гүйлгээний түүх</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsBar}>
        <Chip label="Бүх карт" active={cardId === 'all'} onPress={() => setCardId('all')} />
        {cards.map((c) => (
          <Chip key={c.id} label={`•• ${c.last4}`} active={cardId === c.id} onPress={() => setCardId(c.id)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsBar}>
        <Chip label="Бүгд" active={filter === 'all'} onPress={() => setFilter('all')} />
        {categories.map((c) => (
          <Chip key={c} label={CATEGORY_META[c].label} active={filter === c} onPress={() => setFilter(c)} />
        ))}
      </ScrollView>

      {all === null ? (
        <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: BottomTabInset + 24 }}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>{section.title}</Text>
          )}
          renderItem={({ item }) => <TransactionRow txn={item} />}
          ListEmptyComponent={
            <Text style={{ color: theme.textSecondary, textAlign: 'center', marginTop: 40 }}>
              Гүйлгээ олдсонгүй
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, { backgroundColor: active ? theme.primary : theme.backgroundElement }]}>
      <Text style={[styles.chipText, { color: active ? '#fff' : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { fontSize: 28, fontWeight: '800', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  chipsBar: { flexGrow: 0 },
  chips: { paddingHorizontal: 20, gap: 8, paddingVertical: 6 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.xl },
  chipText: { fontSize: 14, fontWeight: '600' },
  sectionHeader: { fontSize: 13, fontWeight: '600', marginTop: 18, marginBottom: 4 },
});

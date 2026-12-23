import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ordersApi } from '@/api/orders-api';
import { CardDesigns, Radius } from '@/constants/theme';
import { errorMessage, useCards } from '@/hooks/use-cards';
import { useTheme } from '@/hooks/use-theme';
import type { Branch, CardOrder, OrderStatus } from '@/types/card';
import { formatDateTime, formatMoney } from '@/utils/format';

const POLL_MS = 3_000;

function stepLabel(status: OrderStatus, order: CardOrder): string {
  switch (status) {
    case 'submitted':
      return 'Захиалга хүлээн авсан';
    case 'approved':
      return 'Баталгаажсан';
    case 'printing':
      return 'Карт хэвлэгдэж байна';
    case 'ready':
      return order.delivery?.type === 'courier' ? 'Хүргэгдсэн' : 'Салбарт бэлэн болсон';
    case 'activated':
      return 'Идэвхжсэн';
    case 'cancelled':
      return 'Цуцалсан';
  }
}

export function Orders() {
  const theme = useTheme();
  const { refresh: refreshCards } = useCards();
  const [orders, setOrders] = useState<CardOrder[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);

  const load = useCallback(async () => {
    setOrders(await ordersApi.listOrders());
  }, []);

  // Poll while there is an order still moving through the pipeline.
  const hasMoving = orders?.some((o) => ['submitted', 'approved', 'printing'].includes(o.status));
  useEffect(() => {
    ordersApi.listOrders().then(setOrders);
    ordersApi.listBranches().then(setBranches);
  }, []);
  useEffect(() => {
    if (!hasMoving) return;
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, [hasMoving, load]);

  function cancel(order: CardOrder) {
    Alert.alert('Захиалга цуцлах уу?', `${order.productName} картын захиалгыг цуцална.`, [
      { text: 'Үгүй', style: 'cancel' },
      {
        text: 'Цуцлах',
        style: 'destructive',
        onPress: async () => {
          setBusyId(order.id);
          try {
            await ordersApi.cancelOrder(order.id);
            await load();
          } catch (e) {
            Alert.alert('Алдаа', errorMessage(e));
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  }

  async function activate(order: CardOrder) {
    setBusyId(order.id);
    try {
      const { card } = await ordersApi.activateOrder(order.id);
      await Promise.all([load(), refreshCards()]);
      Alert.alert('Карт идэвхжлээ', `•••• ${card.last4} карт ашиглахад бэлэн боллоо.`, [
        { text: 'Харах', onPress: () => router.push(`/card/${card.id}`) },
        { text: 'OK' },
      ]);
    } catch (e) {
      Alert.alert('Алдаа', errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  if (!orders) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }>
      {orders.length === 0 && (
        <Text style={[styles.empty, { color: theme.textSecondary }]}>Захиалга алга байна</Text>
      )}

      {orders.map((order) => {
        const busy = busyId === order.id;
        const cancellable = order.status === 'submitted' || order.status === 'approved';
        const d = order.delivery;
        const branch = d?.type === 'branch' ? branches.find((b) => b.id === d.branchId) : null;
        const reachedIdx = order.steps.reduce((acc, s, i) => (s.at ? i : acc), -1);

        return (
          <View key={order.id} style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.headerRow}>
              <View style={[styles.swatch, { backgroundColor: CardDesigns[order.design].base }]} />
              <View style={styles.flex}>
                <Text style={[styles.title, { color: theme.text }]}>{order.productName}</Text>
                <Text style={[styles.sub, { color: theme.textSecondary }]}>
                  {formatDateTime(order.createdAt)} · {order.fee ? formatMoney(order.fee) : 'Үнэгүй'}
                </Text>
              </View>
              <StatusPill status={order.status} />
            </View>

            {order.delivery && (
              <Text style={[styles.sub, { color: theme.textSecondary }]}>
                {order.delivery.type === 'branch'
                  ? `📍 ${branch?.name ?? ''}, ${branch?.address ?? ''}`
                  : `🚚 ${order.delivery.address}`}
              </Text>
            )}

            {/* Timeline */}
            <View style={styles.timeline}>
              {order.steps.map((s, i) => {
                const done = !!s.at;
                const current = i === reachedIdx;
                const color =
                  s.status === 'cancelled' ? theme.danger : done ? theme.primary : theme.backgroundSelected;
                return (
                  <View key={s.status} style={styles.stepRow}>
                    <View style={styles.stepRail}>
                      <View style={[styles.stepDot, { backgroundColor: color }, current && styles.stepDotCurrent]} />
                      {i < order.steps.length - 1 && (
                        <View
                          style={[
                            styles.stepLine,
                            { backgroundColor: order.steps[i + 1].at ? theme.primary : theme.backgroundSelected },
                          ]}
                        />
                      )}
                    </View>
                    <View style={styles.stepBody}>
                      <Text
                        style={[
                          styles.stepText,
                          { color: done ? theme.text : theme.textSecondary },
                          current && { fontWeight: '700' },
                        ]}>
                        {stepLabel(s.status, order)}
                      </Text>
                      {s.at && <Text style={[styles.stepTime, { color: theme.textSecondary }]}>{formatDateTime(s.at)}</Text>}
                    </View>
                  </View>
                );
              })}
            </View>

            {order.status === 'ready' && (
              <Pressable
                disabled={busy}
                onPress={() => activate(order)}
                testID={`order-activate-${order.id}`}
                style={[styles.btn, { backgroundColor: theme.primary, opacity: busy ? 0.6 : 1 }]}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Картаа идэвхжүүлэх</Text>}
              </Pressable>
            )}
            {cancellable && (
              <Pressable
                disabled={busy}
                onPress={() => cancel(order)}
                testID={`order-cancel-${order.id}`}
                style={[styles.btn, { backgroundColor: theme.danger + '18', opacity: busy ? 0.6 : 1 }]}>
                <Text style={[styles.btnText, { color: theme.danger }]}>Захиалга цуцлах</Text>
              </Pressable>
            )}
            {order.status === 'activated' && order.cardId && (
              <Pressable onPress={() => router.push(`/card/${order.cardId}`)}>
                <Text style={[styles.link, { color: theme.primary }]}>Картыг харах →</Text>
              </Pressable>
            )}
          </View>
        );
      })}

      <Pressable
        onPress={() => router.push('/order/new')}
        style={[styles.btn, { backgroundColor: theme.primary, marginTop: 4 }]}>
        <Text style={styles.btnText}>+ Шинэ карт захиалах</Text>
      </Pressable>
    </ScrollView>
  );
}

const SHORT_LABEL: Record<OrderStatus, string> = {
  submitted: 'Илгээсэн',
  approved: 'Баталсан',
  printing: 'Хэвлэж буй',
  ready: 'Бэлэн',
  activated: 'Идэвхтэй',
  cancelled: 'Цуцалсан',
};

function StatusPill({ status }: { status: OrderStatus }) {
  const theme = useTheme();
  const color =
    status === 'cancelled'
      ? theme.danger
      : status === 'ready'
        ? theme.warning
        : status === 'activated'
          ? theme.success
          : theme.primary;
  return (
    <View style={[styles.pill, { backgroundColor: color + '1F' }]}>
      <Text style={[styles.pillText, { color }]} numberOfLines={1}>
        {SHORT_LABEL[status]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, gap: 14, paddingBottom: 48 },
  empty: { textAlign: 'center', marginVertical: 32, fontSize: 15 },
  card: { borderRadius: Radius.lg, padding: 16, gap: 12, borderCurve: 'continuous' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  swatch: { width: 44, height: 28, borderRadius: 5 },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 13, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, maxWidth: 110 },
  pillText: { fontSize: 12, fontWeight: '700' },
  timeline: { marginTop: 4 },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepRail: { width: 14, alignItems: 'center' },
  stepDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  stepDotCurrent: { width: 14, height: 14, borderRadius: 7, marginTop: 3 },
  stepLine: { width: 2, flex: 1, minHeight: 18, marginVertical: 2 },
  stepBody: { flex: 1, paddingBottom: 12 },
  stepText: { fontSize: 14 },
  stepTime: { fontSize: 12, marginTop: 1 },
  btn: { height: 48, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  link: { fontSize: 15, fontWeight: '600' },
});

import { router } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { cardsApi } from '@/api/cards-api';
import { BankCard } from '@/components/bank-card';
import { Radius } from '@/constants/theme';
import { errorMessage, useCards } from '@/hooks/use-cards';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/security/auth-provider';
import type { CardLimits, SensitiveCardData } from '@/types/card';
import { formatMoney } from '@/utils/format';

export function CardDetail({ cardId }: { cardId: string }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { getCard, toggleFreeze, updateLimits } = useCards();
  const { confirmIdentity } = useAuth();
  const card = getCard(cardId);

  const [sensitive, setSensitive] = useState<SensitiveCardData | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [revealing, setRevealing] = useState(false);

  // Hide the full number automatically when the server-given TTL runs out.
  useEffect(() => {
    if (!sensitive) return;
    const tick = () => {
      const left = Math.ceil((sensitive.expiresAt - Date.now()) / 1000);
      if (left <= 0) {
        setSensitive(null);
        setSecondsLeft(0);
      } else {
        setSecondsLeft(left);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    // Leaving the app (home button, call, app switcher) hides the number at once.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') setSensitive(null);
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [sensitive]);

  if (!card) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.textSecondary }}>Карт олдсонгүй</Text>
      </View>
    );
  }

  async function onReveal() {
    if (sensitive) {
      setSensitive(null);
      return;
    }
    if (!(await confirmIdentity('Картын дугаар, CVV харах'))) return;
    setRevealing(true);
    try {
      setSensitive(await cardsApi.revealSensitive(cardId));
    } catch (e) {
      Alert.alert('Алдаа', errorMessage(e));
    } finally {
      setRevealing(false);
    }
  }

  async function onFreeze() {
    try {
      await toggleFreeze(cardId);
    } catch (e) {
      Alert.alert('Алдаа', errorMessage(e));
    }
  }

  async function onToggleLimit(key: keyof Pick<CardLimits, 'onlineEnabled' | 'contactlessEnabled' | 'abroadEnabled'>) {
    try {
      await updateLimits(cardId, { [key]: !card!.limits[key] });
    } catch (e) {
      Alert.alert('Алдаа', errorMessage(e));
    }
  }

  async function openPinChange() {
    if (await confirmIdentity('Картын PIN солих')) router.push(`/card/pin/${cardId}`);
  }

  const frozen = card.status === 'frozen';

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic">
      {sensitive && <PreventCapture />}
      <View style={styles.cardWrap}>
        <BankCard card={card} width={Math.min(width - 40, 420)} sensitive={sensitive} />
      </View>

      <Pressable
        onPress={onReveal}
        testID="card-reveal"
        disabled={revealing || frozen}
        style={({ pressed }) => [
          styles.revealBtn,
          { backgroundColor: theme.primary, opacity: pressed || frozen ? 0.6 : 1 },
        ]}>
        {revealing ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.revealText}>
            {sensitive ? `Нуух (${secondsLeft}с)` : 'Картын дугаар, CVV харах'}
          </Text>
        )}
      </Pressable>
      {frozen && (
        <Text style={[styles.hint, { color: theme.textSecondary }]}>
          Түр хаасан картын мэдээллийг харах боломжгүй.
        </Text>
      )}

      <Group title="Аюулгүй байдал">
        <ToggleRow label="Картыг түр хаах" value={frozen} onChange={onFreeze} />
      </Group>

      <Group title="Гүйлгээний тохиргоо">
        <ToggleRow
          label="Онлайн худалдан авалт"
          value={card.limits.onlineEnabled}
          onChange={() => onToggleLimit('onlineEnabled')}
        />
        <ToggleRow
          label="Contactless (NFC) төлбөр"
          value={card.limits.contactlessEnabled}
          onChange={() => onToggleLimit('contactlessEnabled')}
        />
        <ToggleRow
          label="Гадаадад ашиглах"
          value={card.limits.abroadEnabled}
          onChange={() => onToggleLimit('abroadEnabled')}
        />
      </Group>

      <Group title="Өдрийн лимит">
        <ValueRow label="Нийт зарцуулалт" value={formatMoney(card.limits.dailySpend)} />
        <ValueRow label="ATM бэлэн мөнгө" value={formatMoney(card.limits.atmWithdrawal)} />
        <ValueRow label="Онлайн гүйлгээ" value={formatMoney(card.limits.online)} />
        <NavRow label="Лимит өөрчлөх" testID="open-limits" onPress={() => router.push(`/card/limits/${cardId}`)} />
      </Group>

      <Group title="PIN код">
        <NavRow label="Картын PIN код солих" testID="open-pin" onPress={openPinChange} disabled={frozen} />
      </Group>
    </ScrollView>
  );
}

/** Blocks screenshots and screen recording while mounted (FLAG_SECURE on Android). */
function PreventCapture() {
  usePreventScreenCapture('card-reveal');
  return null;
}

function NavRow(props: { label: string; onPress: () => void; testID?: string; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      testID={props.testID}
      disabled={props.disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { borderBottomColor: theme.border, opacity: pressed || props.disabled ? 0.5 : 1 }]}>
      <Text style={[styles.rowLabel, { color: theme.primary, fontWeight: '600' }]}>{props.label}</Text>
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        tintColor={theme.textSecondary}
        size={14}
      />
    </Pressable>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.group}>
      <Text style={[styles.groupTitle, { color: theme.textSecondary }]}>{title.toUpperCase()}</Text>
      <View style={[styles.groupBody, { backgroundColor: theme.backgroundElement }]}>{children}</View>
    </View>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: theme.border }]}>
      <Text style={[styles.rowLabel, { color: theme.text }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

function ValueRow({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: theme.border }]}>
      <Text style={[styles.rowLabel, { color: theme.text }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: theme.textSecondary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, gap: 16, paddingBottom: 48 },
  cardWrap: { alignItems: 'center' },
  revealBtn: {
    height: 50,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  revealText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  hint: { fontSize: 13, textAlign: 'center', marginTop: -8 },
  group: { gap: 8 },
  groupTitle: { fontSize: 12, fontWeight: '600', letterSpacing: 0.6, marginLeft: 4 },
  groupBody: { borderRadius: Radius.lg, paddingHorizontal: 16, borderCurve: 'continuous' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { fontSize: 15, flex: 1 },
  rowValue: { fontSize: 15, fontVariant: ['tabular-nums'] },
});

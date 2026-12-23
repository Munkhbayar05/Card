import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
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
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ordersApi } from '@/api/orders-api';
import { BankCard } from '@/components/bank-card';
import { CardDesigns, Radius } from '@/constants/theme';
import { errorMessage, useCards } from '@/hooks/use-cards';
import { useTheme } from '@/hooks/use-theme';
import type { Branch, Card, CardDesign, CardProduct, DeliveryMethod } from '@/types/card';
import { isValidNameOnCard } from '@/utils/card-number';
import { formatMoney } from '@/utils/format';

type Step = 'product' | 'customize' | 'delivery' | 'confirm';

const STEP_TITLE: Record<Step, string> = {
  product: 'Карт сонгох',
  customize: 'Дизайн ба нэр',
  delivery: 'Хүргэлт',
  confirm: 'Баталгаажуулах',
};

const DESIGN_LABEL: Record<CardDesign, string> = {
  midnight: 'Шөнө',
  ocean: 'Далай',
  gold: 'Алт',
  graphite: 'Графит',
};

export function OrderNew() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { cards, refresh } = useCards();

  const [products, setProducts] = useState<CardProduct[] | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);

  const [step, setStep] = useState<Step>('product');
  const [product, setProduct] = useState<CardProduct | null>(null);
  const [design, setDesign] = useState<CardDesign | null>(null);
  const [name, setName] = useState(cards[0]?.holderName ?? '');
  const [deliveryType, setDeliveryType] = useState<'branch' | 'courier'>('branch');
  const [branchId, setBranchId] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ card?: Card } | null>(null);

  useEffect(() => {
    ordersApi.listProducts().then(setProducts);
    ordersApi.listBranches().then(setBranches);
  }, []);

  const steps: Step[] = product?.instant
    ? ['product', 'customize', 'confirm']
    : ['product', 'customize', 'delivery', 'confirm'];
  const stepIndex = steps.indexOf(step);

  const delivery: DeliveryMethod | undefined = product?.instant
    ? undefined
    : deliveryType === 'branch'
      ? branchId
        ? { type: 'branch', branchId }
        : undefined
      : { type: 'courier', address: address.trim(), phone };

  const courierFee = !product?.instant && deliveryType === 'courier' ? ordersApi.courierFee : 0;
  const total = (product?.fee ?? 0) + courierFee;

  const nameError =
    name.length > 0 && !isValidNameOnCard(name)
      ? /[А-ЯӨҮЁа-яөүё]/.test(name)
        ? 'Латин үсгээр бичнэ үү (жишээ: BAT-ERDENE D)'
        : '2-26 тэмдэгт, зөвхөн латин үсэг, зай, цэг, зураас'
      : null;

  const canContinue = useMemo(() => {
    switch (step) {
      case 'product':
        return !!product;
      case 'customize':
        return !!design && isValidNameOnCard(name);
      case 'delivery':
        return deliveryType === 'branch'
          ? !!branchId
          : address.trim().length >= 10 && /^[6-9]\d{7}$/.test(phone);
      case 'confirm':
        return agreed && !submitting;
    }
  }, [step, product, design, name, deliveryType, branchId, address, phone, agreed, submitting]);

  function selectProduct(p: CardProduct) {
    setProduct(p);
    if (!design || !p.designs.includes(design)) setDesign(p.designs[0]);
  }

  function back() {
    if (stepIndex === 0) router.back();
    else setStep(steps[stepIndex - 1]);
  }

  async function next() {
    if (step !== 'confirm') {
      setStep(steps[stepIndex + 1]);
      return;
    }
    setSubmitting(true);
    try {
      const res = await ordersApi.createOrder({
        productId: product!.id,
        design: design!,
        nameOnCard: name,
        delivery,
      });
      if (res.card) await refresh();
      setResult({ card: res.card });
    } catch (e) {
      Alert.alert('Захиалга амжилтгүй', errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (!products) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (result) {
    return <Success card={result.card} productName={product!.name} />;
  }

  const previewCard: Card | null =
    product && design
      ? {
          id: 'preview',
          productName: product.name,
          kind: product.kind,
          brand: product.brand,
          last4: '••••',
          holderName: name || 'YOUR NAME',
          expiry: 'MM/YY',
          status: 'active',
          balance: 0,
          currency: 'MNT',
          design,
          limits: {
            dailySpend: 0,
            atmWithdrawal: 0,
            online: 0,
            onlineEnabled: true,
            contactlessEnabled: true,
            abroadEnabled: true,
          },
        }
      : null;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}>
      {/* Progress */}
      <View style={styles.progressWrap}>
        <View style={styles.progressRow}>
          {steps.map((s, i) => (
            <View
              key={s}
              style={[
                styles.progressBar,
                { backgroundColor: i <= stepIndex ? theme.primary : theme.backgroundSelected },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.stepLabel, { color: theme.textSecondary }]}>
          Алхам {stepIndex + 1}/{steps.length}
        </Text>
        <Text style={[styles.stepTitle, { color: theme.text }]}>{STEP_TITLE[step]}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {step === 'product' &&
          products.map((p) => (
            <Selectable key={p.id} testID={`product-${p.id}`} selected={product?.id === p.id} onPress={() => selectProduct(p)}>
              <View style={[styles.swatch, { backgroundColor: CardDesigns[p.designs[0]].base }]}>
                <View style={[styles.swatchChip, p.kind === 'virtual' && { opacity: 0 }]} />
              </View>
              <View style={styles.flex}>
                <View style={styles.productTitleRow}>
                  <Text style={[styles.productName, { color: theme.text }]}>{p.name}</Text>
                  {p.instant && <Badge label="Шууд" color={theme.success} />}
                  {p.requiresApproval && <Badge label="Шалгалттай" color={theme.warning} />}
                </View>
                <Text style={[styles.productDesc, { color: theme.textSecondary }]}>{p.description}</Text>
                <Text style={[styles.productFee, { color: theme.text }]}>
                  {p.fee === 0 ? 'Үнэгүй' : `Хураамж ${formatMoney(p.fee)}`}
                </Text>
              </View>
            </Selectable>
          ))}

        {step === 'customize' && product && (
          <>
            {previewCard && (
              <View style={styles.preview}>
                <PreviewCard card={previewCard} />
              </View>
            )}
            <Text style={[styles.label, { color: theme.textSecondary }]}>ДИЗАЙН</Text>
            <View style={styles.designRow}>
              {product.designs.map((d) => (
                <Pressable
                  key={d}
                  onPress={() => setDesign(d)}
                  testID={`design-${d}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: design === d }}
                  style={styles.designItem}>
                  <View
                    style={[
                      styles.designDot,
                      { backgroundColor: CardDesigns[d].base, borderColor: design === d ? theme.primary : 'transparent' },
                    ]}
                  />
                  <Text style={[styles.designLabel, { color: theme.text }]}>{DESIGN_LABEL[d]}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.label, { color: theme.textSecondary }]}>КАРТАН ДЭЭРХ НЭР</Text>
            <TextInput
              value={name}
              onChangeText={(t) => setName(t.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={26}
              placeholder="BAT-ERDENE D"
              placeholderTextColor={theme.textSecondary}
              style={[
                styles.input,
                { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: nameError ? theme.danger : theme.border },
              ]}
            />
            <Text style={[styles.help, { color: nameError ? theme.danger : theme.textSecondary }]}>
              {nameError ?? 'Паспорт дээрх шиг латин үсгээр бичнэ үү'}
            </Text>
          </>
        )}

        {step === 'delivery' && (
          <>
            <View style={[styles.segment, { backgroundColor: theme.backgroundSelected }]}>
              {(['branch', 'courier'] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setDeliveryType(t)}
                  testID={`delivery-${t}`}
                  style={[styles.segmentItem, deliveryType === t && { backgroundColor: theme.backgroundElement }]}>
                  <Text style={[styles.segmentText, { color: theme.text }]}>
                    {t === 'branch' ? 'Салбараас авах' : `Хүргүүлэх (+${formatMoney(ordersApi.courierFee)})`}
                  </Text>
                </Pressable>
              ))}
            </View>

            {deliveryType === 'branch' ? (
              branches.map((b) => (
                <Selectable key={b.id} testID={`branch-${b.id}`} selected={branchId === b.id} onPress={() => setBranchId(b.id)}>
                  <SymbolView
                    name={{ ios: 'building.columns.fill', android: 'account_balance', web: 'account_balance' }}
                    tintColor={theme.primary}
                    size={22}
                  />
                  <View style={styles.flex}>
                    <Text style={[styles.productName, { color: theme.text }]}>{b.name}</Text>
                    <Text style={[styles.productDesc, { color: theme.textSecondary }]}>{b.address}</Text>
                  </View>
                </Selectable>
              ))
            ) : (
              <>
                <Text style={[styles.label, { color: theme.textSecondary }]}>ХҮРГЭЛТИЙН ХАЯГ</Text>
                <TextInput
                  value={address}
                  onChangeText={setAddress}
                  multiline
                  placeholder="Дүүрэг, хороо, байр, орц, тоот"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.input, styles.textarea, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
                />
                <Text style={[styles.label, { color: theme.textSecondary }]}>УТАСНЫ ДУГААР</Text>
                <TextInput
                  value={phone}
                  onChangeText={(t) => setPhone(t.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={8}
                  placeholder="99112233"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
                />
                <Text style={[styles.help, { color: theme.textSecondary }]}>
                  Карт хүргэхэд иргэний үнэмлэхээ үзүүлнэ.
                </Text>
              </>
            )}
          </>
        )}

        {step === 'confirm' && product && design && (
          <>
            {previewCard && (
              <View style={styles.preview}>
                <PreviewCard card={previewCard} />
              </View>
            )}
            <View style={[styles.summary, { backgroundColor: theme.backgroundElement }]}>
              <SummaryRow label="Карт" value={product.name} />
              <SummaryRow label="Дизайн" value={DESIGN_LABEL[design]} />
              <SummaryRow label="Нэр" value={name} />
              <SummaryRow
                label="Хүргэлт"
                value={
                  product.instant
                    ? 'Шууд үүснэ'
                    : deliveryType === 'branch'
                      ? (branches.find((b) => b.id === branchId)?.name ?? '')
                      : 'Хаягаар хүргэнэ'
                }
              />
              <SummaryRow label="Картын хураамж" value={formatMoney(product.fee)} />
              {courierFee > 0 && <SummaryRow label="Хүргэлтийн төлбөр" value={formatMoney(courierFee)} />}
              <SummaryRow label="Нийт" value={formatMoney(total)} bold />
            </View>
            {product.requiresApproval && (
              <Text style={[styles.help, { color: theme.warning }]}>
                Кредит картын захиалгад зээлийн шалгалт хийгдэж, 1-2 хоногт хариу өгнө.
              </Text>
            )}
            <Pressable
              onPress={() => setAgreed((a) => !a)}
              testID="order-agree"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreed }}
              style={styles.agreeRow}>
              <SymbolView
                name={
                  agreed
                    ? { ios: 'checkmark.square.fill', android: 'check_box', web: 'check_box' }
                    : { ios: 'square', android: 'check_box_outline_blank', web: 'check_box_outline_blank' }
                }
                tintColor={agreed ? theme.primary : theme.textSecondary}
                size={24}
              />
              <Text style={[styles.agreeText, { color: theme.text }]}>
                Картын үйлчилгээний нөхцөлийг уншиж, зөвшөөрч байна
                {total > 0 ? `. ${formatMoney(total)} данснаас суутгагдана.` : '.'}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, borderTopColor: theme.border, backgroundColor: theme.background }]}>
        <Pressable onPress={back} testID="order-back" style={[styles.btn, styles.btnSecondary, { backgroundColor: theme.backgroundSelected }]}>
          <Text style={[styles.btnText, { color: theme.text }]}>{stepIndex === 0 ? 'Болих' : 'Буцах'}</Text>
        </Pressable>
        <Pressable
          onPress={next}
          testID="order-next"
          disabled={!canContinue}
          style={[styles.btn, styles.btnPrimary, { backgroundColor: theme.primary, opacity: canContinue ? 1 : 0.45 }]}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={[styles.btnText, { color: '#fff' }]}>{step === 'confirm' ? 'Захиалах' : 'Үргэлжлүүлэх'}</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function PreviewCard({ card }: { card: Card }) {
  const { width } = useWindowDimensions();
  return <BankCard card={card} width={Math.min(width - 40, 380)} />;
}

function Success({ card, productName }: { card?: Card; productName: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.center, styles.successWrap, { backgroundColor: theme.background }]}>
      <SymbolView
        name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }}
        tintColor={theme.success}
        size={64}
      />
      <Text style={[styles.successTitle, { color: theme.text }]}>
        {card ? 'Карт үүслээ!' : 'Захиалга илгээгдлээ'}
      </Text>
      <Text style={[styles.successText, { color: theme.textSecondary }]}>
        {card
          ? `${productName} ашиглахад бэлэн. Картын дугаараа "Картууд" хэсгээс харна уу.`
          : 'Захиалгын явцыг "Миний захиалгууд" хэсгээс хянаарай. Карт бэлэн болоход мэдэгдэл ирнэ.'}
      </Text>
      {card && <PreviewCard card={card} />}
      <Pressable
        onPress={() => (card ? router.back() : router.replace('/orders'))}
        testID="order-done"
        style={[styles.btn, styles.successBtn, { backgroundColor: theme.primary }]}>
        <Text style={[styles.btnText, { color: '#fff' }]}>{card ? 'Картууд руу' : 'Захиалга хянах'}</Text>
      </Pressable>
    </View>
  );
}

function Selectable(props: { selected: boolean; onPress: () => void; testID?: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      testID={props.testID}
      accessibilityRole="radio"
      accessibilityState={{ selected: props.selected }}
      style={[
        styles.option,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: props.selected ? theme.primary : theme.border,
          borderWidth: props.selected ? 2 : 1,
        },
      ]}>
      {props.children}
    </Pressable>
  );
}

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: color + '22' }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

function SummaryRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, { color: theme.textSecondary }, bold && { color: theme.text, fontWeight: '700' }]}>
        {label}
      </Text>
      <Text style={[styles.summaryValue, { color: theme.text }, bold && { fontWeight: '800', fontSize: 17 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  progressWrap: { paddingHorizontal: 20, paddingTop: 20, gap: 4 },
  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  progressBar: { flex: 1, height: 4, borderRadius: 2 },
  stepLabel: { fontSize: 13, fontWeight: '500' },
  stepTitle: { fontSize: 24, fontWeight: '800' },
  body: { padding: 20, gap: 12 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
  },
  swatch: { width: 56, height: 36, borderRadius: 6, padding: 6, justifyContent: 'center' },
  swatchChip: { width: 12, height: 9, borderRadius: 2, backgroundColor: '#D9B45A' },
  productTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  productName: { fontSize: 16, fontWeight: '700' },
  productDesc: { fontSize: 13, marginTop: 2 },
  productFee: { fontSize: 13, fontWeight: '600', marginTop: 6 },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  preview: { alignItems: 'center', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.6, marginTop: 8 },
  designRow: { flexDirection: 'row', gap: 18 },
  designItem: { alignItems: 'center', gap: 6 },
  designDot: { width: 46, height: 46, borderRadius: 23, borderWidth: 3 },
  designLabel: { fontSize: 13, fontWeight: '500' },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  textarea: { minHeight: 84, textAlignVertical: 'top', fontWeight: '400', letterSpacing: 0 },
  help: { fontSize: 13 },
  segment: { flexDirection: 'row', borderRadius: Radius.md, padding: 3 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: Radius.sm + 2, alignItems: 'center' },
  segmentText: { fontSize: 14, fontWeight: '600' },
  summary: { borderRadius: Radius.lg, padding: 16, gap: 10, borderCurve: 'continuous' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  summaryLabel: { fontSize: 15 },
  summaryValue: { fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  agreeRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 4 },
  agreeText: { flex: 1, fontSize: 14, lineHeight: 20 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  btn: { height: 52, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  btnSecondary: { flex: 1 },
  btnPrimary: { flex: 2 },
  btnText: { fontSize: 16, fontWeight: '700' },
  successWrap: { padding: 24, gap: 14 },
  successTitle: { fontSize: 26, fontWeight: '800' },
  successText: { fontSize: 15, textAlign: 'center', lineHeight: 22, marginBottom: 8 },
  successBtn: { alignSelf: 'stretch', marginTop: 12 },
});

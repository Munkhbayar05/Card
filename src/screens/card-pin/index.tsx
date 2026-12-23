import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError, cardsApi } from "@/api/cards-api";
import { PinPad } from "@/components/pin-pad";
import { Radius } from "@/constants/theme";
import { errorMessage, useCards } from "@/hooks/use-cards";
import { useTheme } from "@/hooks/use-theme";
import { isWeakPin } from "@/utils/pin";

type Step = "current" | "new" | "confirm" | "done" | "locked";

const STEPS = ["current", "new", "confirm"] as const;

const TITLES: Record<"current" | "new" | "confirm", string> = {
  current: "Одоогийн PIN код",
  new: "Шинэ PIN код",
  confirm: "Шинэ PIN-ээ давтана уу",
};

export function CardPin({ cardId }: { cardId: string }) {
  const theme = useTheme();
  const { getCard } = useCards();
  const card = getCard(cardId);

  const [step, setStep] = useState<Step>("current");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const fail = (msg: string) => {
    setError(msg);
    setErrorKey((k) => k + 1);
  };

  async function onComplete(pin: string) {
    if (step === "current") {
      setCurrentPin(pin);
      setError(null);
      setStep("new");
    } else if (step === "new") {
      if (pin === currentPin) return fail("Шинэ PIN хуучнаасаа өөр байх ёстой");
      if (isWeakPin(pin)) return fail("Хэт энгийн PIN (1111, 1234 гэх мэт)");
      setNewPin(pin);
      setError(null);
      setStep("confirm");
    } else if (step === "confirm") {
      if (pin !== newPin) {
        setStep("new");
        return fail("PIN таарсангүй. Шинэ PIN-ээ дахин оруулна уу");
      }
      setBusy(true);
      try {
        // The PIN goes to the server once, at the end; the app never stores it.
        await cardsApi.changePin(cardId, currentPin, newPin);
        setStep("done");
      } catch (e) {
        if (e instanceof ApiError && e.code === "PIN_LOCKED") {
          setError(e.message);
          setStep("locked");
        } else {
          // Wrong current PIN: start over from the first step
          setStep("current");
          fail(errorMessage(e));
        }
      } finally {
        setBusy(false);
        setCurrentPin("");
        setNewPin("");
      }
    }
  }

  if (step === "done" || step === "locked") {
    const ok = step === "done";
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <SymbolView
          name={
            ok
              ? {
                  ios: "checkmark.circle.fill",
                  android: "check_circle",
                  web: "check_circle",
                }
              : {
                  ios: "lock.trianglebadge.exclamationmark.fill",
                  android: "lock",
                  web: "lock",
                }
          }
          tintColor={ok ? theme.success : theme.danger}
          size={64}
        />
        <Text style={[styles.title, { color: theme.text }]}>
          {ok ? "PIN код солигдлоо" : "PIN түгжигдсэн"}
        </Text>
        <Text style={[styles.text, { color: theme.textSecondary }]}>
          {ok
            ? `•••• ${card?.last4 ?? ""} картын шинэ PIN код идэвхжлээ.`
            : error}
        </Text>
        <Pressable
          onPress={() => router.back()}
          testID="card-pin-done"
          style={[styles.btn, { backgroundColor: theme.primary }]}
        >
          <Text style={styles.btnText}>Буцах</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <View style={styles.padWrap}>
        <View
          style={styles.progress}
          accessibilityLabel={`Алхам ${STEPS.indexOf(step as (typeof STEPS)[number]) + 1}/3`}
        >
          {STEPS.map((s, i) => (
            <View
              key={s}
              style={[
                styles.bar,
                {
                  backgroundColor:
                    i <= STEPS.indexOf(step as (typeof STEPS)[number])
                      ? theme.primary
                      : theme.backgroundSelected,
                },
              ]}
            />
          ))}
        </View>
        <PinPad
          title={TITLES[step]}
          subtitle={
            card ? `•••• ${card.last4} · ${card.productName}` : undefined
          }
          error={error}
          errorKey={errorKey}
          onComplete={onComplete}
          busy={busy}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  progress: {
    flexDirection: "row",
    gap: 6,
    width: 180,
    alignSelf: "center",
    marginBottom: 24,
  },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  padWrap: { flex: 1, justifyContent: "center" },
  title: { fontSize: 24, fontWeight: "800" },
  text: { fontSize: 15, textAlign: "center", lineHeight: 22 },
  btn: {
    alignSelf: "stretch",
    height: 52,
    marginTop: 16,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

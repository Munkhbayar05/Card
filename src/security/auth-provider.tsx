import * as ScreenCapture from "expo-screen-capture";
import { SymbolView } from "expo-symbols";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AppState,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PinPad } from "@/components/pin-pad";
import { useTheme } from "@/hooks/use-theme";

import {
  getLockedUntil,
  hasAppPin,
  isWeakPin,
  resetAttempts,
  setAppPin,
  verifyAppPin,
} from "./app-pin";
import {
  authenticateBiometric,
  BIOMETRIC_LABEL,
  getBiometricKind,
  type BiometricKind,
} from "./biometrics";

/** Lock again after the app has been in the background this long */
export const LOCK_AFTER_MS = 60_000;

type Phase = "loading" | "setup" | "locked" | "unlocked";

type AuthState = {
  phase: Phase;
  biometric: BiometricKind;
  /** Lock the app now (e.g. a "log out" button). */
  lock: () => void;
  /**
   * Step-up authentication before a sensitive action (show PAN, raise a limit,
   * change PIN). Tries biometrics, falls back to the app PIN. Resolves true
   * only if the user proved who they are.
   */
  confirmIdentity: (reason: string) => Promise<boolean>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [biometric, setBiometric] = useState<BiometricKind>(null);
  const [prompt, setPrompt] = useState<{
    reason: string;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const backgroundedAt = useRef<number | null>(null);

  useEffect(() => {
    Promise.all([hasAppPin(), getBiometricKind()]).then(([has, kind]) => {
      setBiometric(kind);
      setPhase(has ? "locked" : "setup");
    });
    // Blur the app in the iOS app switcher so balances/cards never show in the snapshot.
    // (Android gets the same from FLAG_SECURE when screen capture is prevented.)
    if (Platform.OS === "ios")
      ScreenCapture.enableAppSwitcherProtectionAsync(0.8).catch(() => {});
  }, []);

  // Auto-lock after time in the background.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "background") {
        backgroundedAt.current = Date.now();
      } else if (next === "active" && backgroundedAt.current) {
        const away = Date.now() - backgroundedAt.current;
        backgroundedAt.current = null;
        if (away > LOCK_AFTER_MS)
          setPhase((p) => (p === "unlocked" ? "locked" : p));
      }
    });
    return () => sub.remove();
  }, []);

  const lock = useCallback(
    () => setPhase((p) => (p === "unlocked" ? "locked" : p)),
    [],
  );

  const confirmIdentity = useCallback(async (reason: string) => {
    const bio = await authenticateBiometric(reason);
    if (bio === "success") {
      await resetAttempts();
      return true;
    }
    return new Promise<boolean>((resolve) =>
      setPrompt((prev) => {
        // Only one prompt at a time: a newer request cancels the older one.
        prev?.resolve(false);
        return { reason, resolve };
      }),
    );
  }, []);

  const value = useMemo(
    () => ({ phase, biometric, lock, confirmIdentity }),
    [phase, biometric, lock, confirmIdentity],
  );

  return (
    <AuthContext.Provider value={value}>
      {/* The app stays mounted (navigation state survives a re-lock). The gate is ONE native
          Modal that stays presented while needed and only swaps its content: iOS refuses to
          present a second modal while the first is still dismissing. Being native, it also
          sits above any modal screen that is open. */}
      {children}
      <Modal
        visible={phase !== "unlocked" || !!prompt}
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={() => {}}
      >
        <Overlay>
          {phase === "setup" ? (
            <SetupPin onDone={() => setPhase("unlocked")} />
          ) : phase === "locked" ? (
            <LockScreen
              biometric={biometric}
              onUnlock={() => setPhase("unlocked")}
            />
          ) : prompt ? (
            <>
              <PinCheck
                title="PIN кодоо оруулна уу"
                subtitle={prompt.reason}
                biometric={null}
                onSuccess={() => {
                  prompt.resolve(true);
                  setPrompt(null);
                }}
              />
              <CancelButton
                onPress={() => {
                  prompt.resolve(false);
                  setPrompt(null);
                }}
              />
            </>
          ) : null}
        </Overlay>
      </Modal>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

// ─── Screens ────────────────────────────────────────────────────────────────

function Overlay({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <SafeAreaView
      style={[styles.overlay, { backgroundColor: theme.background }]}
    >
      {children}
    </SafeAreaView>
  );
}

function CancelButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} testID="pin-cancel" style={styles.cancel}>
      <Text style={{ color: theme.primary, fontSize: 16, fontWeight: "600" }}>
        Болих
      </Text>
    </Pressable>
  );
}

function LockScreen({
  biometric,
  onUnlock,
}: {
  biometric: BiometricKind;
  onUnlock: () => void;
}) {
  const theme = useTheme();
  const tried = useRef(false);

  const tryBiometric = useCallback(async () => {
    if ((await authenticateBiometric("MonBank-д нэвтрэх")) === "success") {
      await resetAttempts();
      onUnlock();
    }
  }, [onUnlock]);

  // Offer biometrics once, right away, like banking apps do.
  useEffect(() => {
    if (biometric && !tried.current) {
      tried.current = true;
      tryBiometric();
    }
  }, [biometric, tryBiometric]);

  return (
    <>
      <View style={styles.brand}>
        <View style={[styles.logo, { backgroundColor: theme.primary }]}>
          <SymbolView
            name={{
              ios: "building.columns.fill",
              android: "account_balance",
              web: "account_balance",
            }}
            tintColor="#fff"
            size={28}
          />
        </View>
        <Text style={[styles.brandText, { color: theme.text }]}>MonBank</Text>
      </View>
      <PinCheck
        title="PIN кодоо оруулна уу"
        subtitle={
          biometric
            ? `эсвэл ${BIOMETRIC_LABEL[biometric]} ашиглана уу`
            : undefined
        }
        biometric={biometric}
        onBiometric={tryBiometric}
        onSuccess={onUnlock}
      />
    </>
  );
}

/** PIN entry wired to verifyAppPin, with attempt counter and lockout countdown. */
function PinCheck(props: {
  title: string;
  subtitle?: string;
  biometric: BiometricKind;
  onBiometric?: () => void;
  onSuccess: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getLockedUntil().then(setLockedUntil);
  }, []);

  useEffect(() => {
    if (!lockedUntil) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= lockedUntil) {
        setLockedUntil(0);
        setError(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [lockedUntil]);

  const secondsLeft = lockedUntil
    ? Math.max(0, Math.ceil((lockedUntil - now) / 1000))
    : 0;

  async function onComplete(pin: string) {
    setBusy(true);
    const res = await verifyAppPin(pin);
    setBusy(false);
    if (res.ok) return props.onSuccess();
    setErrorKey((k) => k + 1);
    if (res.reason === "locked") {
      setNow(Date.now());
      setLockedUntil(res.lockedUntil);
      setError(null);
    } else {
      setError(`Буруу PIN. ${res.attemptsLeft} оролдлого үлдлээ`);
    }
  }

  return (
    <PinPad
      title={props.title}
      subtitle={props.subtitle}
      error={
        secondsLeft
          ? `Хэт олон буруу оролдлого. ${secondsLeft} секунд хүлээнэ үү`
          : error
      }
      errorKey={errorKey}
      onComplete={onComplete}
      biometric={props.biometric}
      onBiometric={props.onBiometric}
      disabled={!!secondsLeft}
      busy={busy}
    />
  );
}

function SetupPin({ onDone }: { onDone: () => void }) {
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);

  async function onComplete(pin: string) {
    if (!first) {
      if (isWeakPin(pin)) {
        setError("Хэт энгийн PIN байна (1111, 1234 гэх мэт)");
        setErrorKey((k) => k + 1);
        return;
      }
      setError(null);
      setFirst(pin);
      return;
    }
    if (pin !== first) {
      setFirst(null);
      setError("PIN код таарсангүй. Дахин эхэлнэ үү");
      setErrorKey((k) => k + 1);
      return;
    }
    await setAppPin(pin);
    onDone();
  }

  return (
    <PinPad
      title={first ? "PIN кодоо давтана уу" : "Аппын PIN код үүсгэх"}
      subtitle={
        first
          ? undefined
          : "Аппад нэвтрэх 4 оронтой код. Картын PIN-ээс өөр байвал зүгээр."
      }
      error={error}
      errorKey={errorKey}
      onComplete={onComplete}
    />
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  brand: { alignItems: "center", gap: 8, marginBottom: 12 },
  logo: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  brandText: { fontSize: 20, fontWeight: "800" },
  cancel: { padding: 12 },
});

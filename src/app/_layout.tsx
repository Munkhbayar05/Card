import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useColorScheme } from "react-native";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { CardsProvider } from "@/hooks/use-cards";
import { AuthProvider } from "@/security/auth-provider";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <CardsProvider>
          <AnimatedSplashOverlay />
          <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="card/[id]"
              options={{ title: "Картын мэдээлэл", headerBackTitle: "Буцах" }}
            />
            <Stack.Screen
              name="card/pin/[id]"
              options={{ title: "PIN код солих", headerBackTitle: "Буцах" }}
            />
            <Stack.Screen
              name="card/limits/[id]"
              options={{ title: "Лимит өөрчлөх", headerBackTitle: "Буцах" }}
            />
            <Stack.Screen
              name="orders"
              options={{ title: "Миний захиалгууд", headerBackTitle: "Буцах" }}
            />
            <Stack.Screen
              name="order/new"
              options={{
                title: "Карт захиалах",
                presentation: "modal",
                headerShown: false,
              }}
            />
          </Stack>
        </CardsProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

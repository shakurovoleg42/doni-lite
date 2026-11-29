import { QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { queryClient, setupQueryLifecycle } from "@/api/queryClient";
import { useAuth } from "@/auth/store";
import { useCalendarSync } from "@/calendar/useCalendarSync";
import { useNotificationResponses } from "@/notifications/useNotificationResponses";
import { ToastHost } from "@/ui/toast";

// Держим splash, пока не прочитали сессию — иначе мелькнёт экран входа у уже вошедшего.
void SplashScreen.preventAutoHideAsync();

/** Запуск: подключить Query к жизненному циклу приложения, восстановить сессию, убрать splash. */
function AppStartup() {
  const status = useAuth((state) => state.status);
  const restore = useAuth((state) => state.restore);

  useNotificationResponses();
  useCalendarSync();

  useEffect(() => setupQueryLifecycle(), []);
  useEffect(() => {
    void restore();
  }, [restore]);
  useEffect(() => {
    if (status !== "loading") void SplashScreen.hideAsync();
  }, [status]);

  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
          <AppStartup />
          <Stack>
            {/* (app) — вкладки для вошедших; login — экран входа. Защиту делают сами экраны через <Redirect>. */}
            <Stack.Screen name="(app)" options={{ headerShown: false }} />
            <Stack.Screen name="login" options={{ headerShown: false }} />
            <Stack.Screen name="request/[id]" options={{ title: "Запрос", headerBackTitle: "Назад" }} />
          </Stack>
          <ToastHost />
          <StatusBar style="auto" />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

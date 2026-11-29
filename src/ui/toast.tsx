import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";

import { radius, spacing, useTheme } from "./theme";

type Tone = "info" | "danger";
type ToastState = { id: number; text: string; tone: Tone } | null;

const useToastStore = create<{ toast: ToastState }>(() => ({ toast: null }));
let nextId = 1;

/** Показать короткое сообщение поверх любого экрана. Можно звать откуда угодно, даже не из компонента. */
export function showToast(text: string, tone: Tone = "info"): void {
  useToastStore.setState({ toast: { id: nextId++, text, tone } });
}

const VISIBLE_MS = 3500;

/** Рисуется один раз в корневом layout. */
export function ToastHost() {
  const toast = useToastStore((state) => state.toast);
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  // Каждый новый тост (новый id) перезапускает таймер скрытия.
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      useToastStore.setState((state) => (state.toast?.id === toast.id ? { toast: null } : state));
    }, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;

  const bg = toast.tone === "danger" ? theme.danger : theme.text;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + spacing.sm }]}>
      <Animated.View
        key={toast.id}
        entering={FadeInUp}
        exiting={FadeOutUp}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[styles.toast, { backgroundColor: bg }]}>
        <Text style={[styles.text, { color: theme.background }]}>{toast.text}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: spacing.lg, right: spacing.lg, alignItems: "center" },
  toast: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  text: { fontSize: 15, fontWeight: "600", textAlign: "center" },
});

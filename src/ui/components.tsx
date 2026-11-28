import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import { radius, spacing, useTheme } from "./theme";

// Общие компоненты: один раз написаны — используются на всех экранах (без копипасты).

type ButtonVariant = "primary" | "secondary" | "success" | "danger";

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({ title, onPress, variant = "primary", disabled, loading, style, testID }: ButtonProps) {
  const theme = useTheme();
  const colors = {
    primary: { bg: theme.primary, fg: theme.onPrimary, border: theme.primary },
    secondary: { bg: theme.surface, fg: theme.text, border: theme.border },
    success: { bg: theme.success, fg: theme.onPrimary, border: theme.success },
    danger: { bg: theme.dangerSoft, fg: theme.danger, border: theme.dangerSoft },
  }[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: colors.bg, borderColor: colors.border, opacity: inactive ? 0.55 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={colors.fg} />
      ) : (
        <Text style={[styles.buttonText, { color: colors.fg }]}>{title}</Text>
      )}
    </Pressable>
  );
}

type TextProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };

export function Title({ children, style }: TextProps) {
  return <Text style={[styles.title, { color: useTheme().text }, style]}>{children}</Text>;
}

export function Body({ children, style, numberOfLines }: TextProps) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.body, { color: useTheme().text }, style]}>
      {children}
    </Text>
  );
}

export function Caption({ children, style, numberOfLines }: TextProps) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.caption, { color: useTheme().textSecondary }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, style]}>{children}</View>
  );
}

export function ScreenHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.header}>
      <Text style={[styles.headerTitle, { color: useTheme().text }]}>{title}</Text>
      {subtitle ? <Caption>{subtitle}</Caption> : null}
    </View>
  );
}

// ---------- Состояния экрана (требование ТЗ: загрузка, пусто, ошибка с «Повторить») ----------

export function LoadingView({ label = "Загружаем…" }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={useTheme().primary} />
      <Caption style={styles.centerText}>{label}</Caption>
    </View>
  );
}

export function EmptyView({ title, description }: { title: string; description?: string }) {
  return (
    <View style={styles.center}>
      <Title style={styles.centerText}>{title}</Title>
      {description ? <Caption style={styles.centerText}>{description}</Caption> : null}
    </View>
  );
}

export function ErrorView({ message, onRetry, retrying }: { message: string; onRetry: () => void; retrying?: boolean }) {
  return (
    <View style={styles.center}>
      <Title style={styles.centerText}>Не удалось загрузить</Title>
      <Caption style={styles.centerText}>{message}</Caption>
      <Button title="Повторить" onPress={onRetry} loading={retrying} style={styles.retry} testID="retry-button" />
    </View>
  );
}

/** Плашка над содержимым: «нет интернета», «не удалось обновить». */
export function Banner({ text, tone = "warning" }: { text: string; tone?: "warning" | "danger" }) {
  const theme = useTheme();
  const bg = tone === "warning" ? theme.warningSoft : theme.dangerSoft;
  const fg = tone === "warning" ? theme.warning : theme.danger;
  return (
    <View style={[styles.banner, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontSize: 14 }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 16, fontWeight: "600" },
  title: { fontSize: 18, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 21 },
  caption: { fontSize: 13, lineHeight: 18 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.sm },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: 2 },
  headerTitle: { fontSize: 28, fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.sm },
  centerText: { textAlign: "center" },
  retry: { marginTop: spacing.md, minWidth: 160 },
  banner: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});

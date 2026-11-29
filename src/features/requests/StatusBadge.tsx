import { StyleSheet, Text, View } from "react-native";

import type { RequestStatus } from "@/api/schemas";
import { radius, spacing, useTheme } from "@/ui/theme";

import { statusMeta } from "./presentation";

/** Бейдж статуса — общий для списка и карточки. Цвет + текст. */
export function StatusBadge({ status }: { status: RequestStatus }) {
  const meta = statusMeta(status, useTheme());
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
      <Text style={[styles.text, { color: meta.fg }]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm },
  text: { fontSize: 12, fontWeight: "600" },
});

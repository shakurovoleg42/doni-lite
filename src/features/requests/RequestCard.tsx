import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { DoniRequest } from "@/api/schemas";
import { Body, Caption, Card, Title } from "@/ui/components";
import { radius, spacing, useTheme } from "@/ui/theme";

import { formatMeetingTime, REQUEST_TYPE_META, statusMeta } from "./presentation";

type Props = {
  request: DoniRequest;
  /** Открыть карточку запроса — подключится на шаге 9 (экран request/[id]). */
  onPress?: (id: string) => void;
};

/** memo: FlatList не перерисовывает строки, у которых запрос не изменился. */
export const RequestCard = memo(function RequestCard({ request, onPress }: Props) {
  const theme = useTheme();
  const type = REQUEST_TYPE_META[request.type];
  const status = statusMeta(request.status, theme);
  const when = formatMeetingTime(request.startsAt, request.endsAt);

  return (
    <Pressable
      testID={`request-${request.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${type.label}. ${request.title}. Статус: ${status.label}`}
      disabled={!onPress}
      onPress={() => onPress?.(request.id)}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <Card>
        <View style={styles.topRow}>
          <Text style={styles.icon} accessible={false}>
            {type.icon}
          </Text>
          <Caption style={styles.typeLabel}>{type.label}</Caption>
          <View style={[styles.badge, { backgroundColor: status.bg }]}>
            <Text style={[styles.badgeText, { color: status.fg }]}>{status.label}</Text>
          </View>
        </View>
        <Title>{request.title}</Title>
        <Body numberOfLines={3}>{request.description}</Body>
        {when ? <Caption>🕒 {when}</Caption> : null}
      </Card>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  icon: { fontSize: 18 },
  typeLabel: { flex: 1 },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm },
  badgeText: { fontSize: 12, fontWeight: "600" },
});

import { ActivityIndicator, ScrollView, StyleSheet, Switch, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/store";
import { useSettings, useUpdateSettings } from "@/features/settings/hooks";
import { Body, Button, Caption, Card, ScreenHeader } from "@/ui/components";
import { spacing, useTheme } from "@/ui/theme";

export default function SettingsScreen() {
  const theme = useTheme();
  const email = useAuth((state) => state.email);
  const signOut = useAuth((state) => state.signOut);

  return (
    <SafeAreaView edges={["top"]} style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView>
        <ScreenHeader title="Настройки" subtitle={email ?? undefined} />
        <View style={styles.content}>
          <FailFlagCard />
          {/* Разрешения и версия обновления появятся на следующих шагах. */}
          <Button testID="sign-out" title="Выйти" variant="danger" onPress={() => void signOut()} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Флаг мока «каждый 5-й ответ → 500» — чтобы показать откат оптимистичного ответа. */
function FailFlagCard() {
  const theme = useTheme();
  const settings = useSettings();
  const update = useUpdateSettings();
  const enabled = settings.data?.failEveryFifthAnswer ?? false;

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Body>Имитировать ошибки сервера</Body>
          <Caption>Каждый 5-й ответ на запрос вернёт ошибку 500 — статус откатится назад.</Caption>
        </View>
        {settings.isPending ? (
          <ActivityIndicator color={theme.primary} />
        ) : (
          <Switch
            testID="fail-flag-switch"
            accessibilityLabel="Имитировать ошибки сервера"
            value={enabled}
            disabled={settings.isError || update.isPending}
            onValueChange={(value) => update.mutate({ failEveryFifthAnswer: value })}
            trackColor={{ true: theme.primary, false: theme.border }}
            thumbColor={theme.surface}
          />
        )}
      </View>
      {settings.isError ? (
        <Caption style={{ color: theme.danger }}>
          Не удалось загрузить: {errorMessage(settings.error)}
        </Caption>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});

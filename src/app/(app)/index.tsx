import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/auth/store";
import { Caption, ScreenHeader } from "@/ui/components";
import { spacing, useTheme } from "@/ui/theme";

// Временная заглушка: список запросов — следующий шаг.
export default function RequestsScreen() {
  const theme = useTheme();
  const email = useAuth((state) => state.email);

  return (
    <SafeAreaView edges={["top"]} style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Запросы Doni" subtitle={email ?? undefined} />
      <View style={styles.body}>
        <Caption>Вы вошли. Список запросов появится на следующем шаге.</Caption>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.lg },
});

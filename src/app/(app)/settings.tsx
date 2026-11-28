import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/auth/store";
import { Button, ScreenHeader } from "@/ui/components";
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
          {/* Флаг ошибок, разрешения и версия обновления появятся на следующих шагах. */}
          <Button testID="sign-out" title="Выйти" variant="danger" onPress={() => void signOut()} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
});

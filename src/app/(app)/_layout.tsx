import { Redirect } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";

import { useAuth } from "@/auth/store";
import { useTheme } from "@/ui/theme";

/** Вкладки — только для вошедших. Не вошёл → на экран входа. */
export default function AppTabsLayout() {
  const status = useAuth((state) => state.status);
  const theme = useTheme();

  if (status === "loading") return null; // ещё читаем сессию — splash на экране
  if (status === "signedOut") return <Redirect href="/login" />;

  return (
    <NativeTabs backgroundColor={theme.surface} labelStyle={{ selected: { color: theme.primary } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Запросы</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="inbox" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="documents">
        <NativeTabs.Trigger.Label>Документы</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="document_scanner" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="voice">
        <NativeTabs.Trigger.Label>Голос</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="mic" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Настройки</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

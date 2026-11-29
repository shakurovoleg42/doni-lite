import { useCallback, type ReactNode } from "react";
import { router } from "expo-router";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { errorMessage } from "@/api/errors";
import type { DoniRequest } from "@/api/schemas";
import { useAuth } from "@/auth/store";
import { useCreateTestRequest, useRequests } from "@/features/requests/hooks";
import { RequestCard } from "@/features/requests/RequestCard";
import { useIsOnline } from "@/hooks/useIsOnline";
import { Banner, Button, EmptyView, ErrorView, LoadingView, ScreenHeader } from "@/ui/components";
import { spacing, useTheme } from "@/ui/theme";

const keyExtractor = (item: DoniRequest) => item.id;

export default function RequestsScreen() {
  const theme = useTheme();
  const email = useAuth((state) => state.email);
  const isOnline = useIsOnline();
  const { data, error, isPending, isError, isRefetching, isRefetchError, refetch } = useRequests();
  const createTest = useCreateTestRequest();

  const openRequest = useCallback((id: string) => router.push({ pathname: "/request/[id]", params: { id } }), []);
  const renderItem = useCallback(
    ({ item }: { item: DoniRequest }) => <RequestCard request={item} onPress={openRequest} />,
    [openRequest],
  );

  // Выбираем, что показать. Порядок важен:
  // 1) данных ещё нет и грузим → спиннер;
  // 2) данных нет и ошибка → экран ошибки с «Повторить»;
  // 3) данные есть (пусть из кэша) → показываем их, а проблемы — плашкой сверху.
  let content: ReactNode;
  if (isPending) {
    content = <LoadingView label="Загружаем запросы…" />;
  } else if (isError && !data) {
    content = <ErrorView message={errorMessage(error)} onRetry={() => void refetch()} retrying={isRefetching} />;
  } else {
    content = (
      <FlatList
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        contentContainerStyle={[styles.list, data?.length === 0 && styles.flexGrow]}
        ItemSeparatorComponent={Separator}
        ListEmptyComponent={
          <EmptyView title="Запросов нет" description="Нажмите «Прислать тестовый запрос», чтобы создать новый." />
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            colors={[theme.primary]}
            progressBackgroundColor={theme.surface}
          />
        }
      />
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScreenHeader title="Запросы Doni" subtitle={email ?? undefined} />

      {!isOnline && data ? <Banner text="Нет сети — показаны сохранённые данные" /> : null}
      {isOnline && isRefetchError ? (
        <Banner tone="danger" text={`Не удалось обновить: ${errorMessage(error)}`} />
      ) : null}

      <View style={styles.flex}>{content}</View>

      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        <Button
          testID="create-test-request"
          title="Прислать тестовый запрос"
          variant="secondary"
          loading={createTest.isPending}
          onPress={() => createTest.mutate()}
        />
        {createTest.isError ? <Banner tone="danger" text={errorMessage(createTest.error)} /> : null}
      </View>
    </SafeAreaView>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexGrow: { flexGrow: 1 },
  list: { padding: spacing.lg },
  separator: { height: spacing.md },
  footer: { padding: spacing.lg, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});

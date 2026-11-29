import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { errorMessage } from "@/api/errors";
import type { Answer, DoniRequest } from "@/api/schemas";
import { useAuth } from "@/auth/store";
import { CalendarPermissionCard } from "@/calendar/CalendarPermissionCard";
import { useAnswerRequest, useRequest } from "@/features/requests/hooks";
import { formatMeetingTime, REQUEST_TYPE_META } from "@/features/requests/presentation";
import { StatusBadge } from "@/features/requests/StatusBadge";
import { Body, Button, Caption, Card, ErrorView, LoadingView, Title } from "@/ui/components";
import { spacing, useTheme } from "@/ui/theme";

/** Карточка запроса. Сюда же ведут нажатие на пуш и ссылка doni://request/<id>. */
export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const status = useAuth((state) => state.status);

  if (status === "loading") return null;
  // Не вошёл (например, открыл ссылку из Telegram) → на вход, а после входа вернёмся сюда.
  if (status === "signedOut") {
    return <Redirect href={{ pathname: "/login", params: { redirect: `/request/${id}` } }} />;
  }
  return <RequestDetails id={id} />;
}

function RequestDetails({ id }: { id: string }) {
  const theme = useTheme();
  const { data, error, isPending, isError, isRefetching, refetch } = useRequest(id);

  let content;
  if (isPending) content = <LoadingView label="Загружаем запрос…" />;
  else if (isError && !data)
    content = <ErrorView message={errorMessage(error)} onRetry={() => void refetch()} retrying={isRefetching} />;
  else content = <Details request={data} />;

  return (
    <SafeAreaView edges={["bottom"]} style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: data ? REQUEST_TYPE_META[data.type].label : "Запрос" }} />
      {content}
    </SafeAreaView>
  );
}

function Details({ request }: { request: DoniRequest }) {
  const answerMutation = useAnswerRequest();
  const type = REQUEST_TYPE_META[request.type];
  const when = formatMeetingTime(request.startsAt, request.endsAt);
  const answer = (value: Answer) => answerMutation.mutate({ id: request.id, answer: value });

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card>
        <View style={styles.row}>
          <Text style={styles.icon} accessible={false}>
            {type.icon}
          </Text>
          <Caption style={styles.flex}>{type.label}</Caption>
          <StatusBadge status={request.status} />
        </View>
        <Title style={styles.title}>{request.title}</Title>
        <Body>{request.description}</Body>
        {when ? <Caption>🕒 {when}</Caption> : null}
      </Card>

      {request.type === "meeting" ? <CalendarPermissionCard /> : null}

      {request.status === "pending" ? (
        <View style={styles.row}>
          <Button
            testID="answer-no"
            title="Нет"
            variant="danger"
            style={styles.flex}
            disabled={answerMutation.isPending}
            onPress={() => answer("no")}
          />
          <Button
            testID="answer-yes"
            title="Да"
            variant="success"
            style={styles.flex}
            disabled={answerMutation.isPending}
            onPress={() => answer("yes")}
          />
        </View>
      ) : (
        <Caption style={styles.center}>
          {request.status === "accepted" ? "Вы ответили «Да»" : "Вы ответили «Нет»"}
          {answerMutation.isPending ? " · отправляем…" : ""}
        </Caption>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  icon: { fontSize: 22 },
  title: { fontSize: 22 },
  center: { textAlign: "center" },
});

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Alert, Linking } from "react-native";

import { requestsApi } from "@/api/endpoints";
import { errorMessage } from "@/api/errors";
import { queryKeys } from "@/api/queryClient";
import type { Answer, DoniRequest } from "@/api/schemas";
import { addMeetingToCalendar, deferMeeting, isAcceptedMeeting } from "@/calendar/meetingCalendar";
import { ensureNotificationPermission, scheduleRequestNotification } from "@/notifications/requestNotifications";
import { showToast } from "@/ui/toast";

import { formatMeetingTime } from "./presentation";

const keys = queryKeys.requests;

/** Список запросов. Кэш живёт в TanStack Query: при возврате из фона и появлении сети он обновится сам. */
export function useRequests() {
  return useQuery({
    queryKey: keys.list(),
    queryFn: requestsApi.list,
  });
}

/**
 * Один запрос. Пока грузится с «сервера», показываем то, что уже есть в кэше списка, —
 * карточка открывается мгновенно, без спиннера. initialDataUpdatedAt говорит Query,
 * насколько эти данные свежие, чтобы он сам решил, нужно ли перезапрашивать.
 */
export function useRequest(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: keys.detail(id),
    queryFn: () => requestsApi.get(id),
    initialData: () => queryClient.getQueryData<DoniRequest[]>(keys.list())?.find((item) => item.id === id),
    initialDataUpdatedAt: () => queryClient.getQueryState(keys.list())?.dataUpdatedAt,
  });
}

/** Записать запрос сразу в оба кэша — список и карточку. Так они никогда не расходятся. */
function writeRequest(queryClient: QueryClient, request: DoniRequest): void {
  queryClient.setQueryData<DoniRequest[]>(keys.list(), (list) =>
    list?.map((item) => (item.id === request.id ? request : item)),
  );
  queryClient.setQueryData(keys.detail(request.id), request);
}

function findCached(queryClient: QueryClient, id: string): DoniRequest | undefined {
  return (
    queryClient.getQueryData<DoniRequest>(keys.detail(id)) ??
    queryClient.getQueryData<DoniRequest[]>(keys.list())?.find((item) => item.id === id)
  );
}

type AnswerVars = { id: string; answer: Answer };

/**
 * Ответ «Да» / «Нет» с оптимистичным обновлением:
 * 1. onMutate — сразу меняем статус в UI, запоминаем, каким запрос был до этого;
 * 2. onError  — сервер не принял → возвращаем прежний статус и показываем сообщение;
 * 3. onSuccess — пишем в кэш то, что вернул сервер (он источник правды);
 * 4. onSettled — в любом случае сверяемся с сервером.
 */
export function useAnswerRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, answer }: AnswerVars) => requestsApi.answer(id, answer),

    onMutate: async ({ id, answer }) => {
      // Останавливаем идущие загрузки, иначе их старый ответ затрёт наш оптимистичный статус.
      await queryClient.cancelQueries({ queryKey: keys.all });
      const previous = findCached(queryClient, id);
      if (previous) {
        writeRequest(queryClient, { ...previous, status: answer === "yes" ? "accepted" : "declined" });
      }
      return { previous };
    },

    onError: (error, _vars, context) => {
      // Откатываем только этот запрос, а не весь список целиком: если параллельно
      // ответили на другой запрос, его оптимистичный статус не пропадёт.
      if (context?.previous) writeRequest(queryClient, context.previous);
      showToast(`Ответ не отправлен, статус возвращён. ${errorMessage(error)}`, "danger");
    },

    onSuccess: (updated) => {
      writeRequest(queryClient, updated);
      // Событие создаём только после ответа сервера: при откате (500) в календаре не останется лишнего.
      void putMeetingInCalendar(updated);
    },

    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  });
}

/** «Да» на встречу → событие в календаре телефона. Нет доступа — отложим до момента, когда его дадут. */
async function putMeetingInCalendar(request: DoniRequest): Promise<void> {
  if (!isAcceptedMeeting(request)) return;
  try {
    const result = await addMeetingToCalendar(request);
    if (result.kind === "added") {
      // Пишем, куда и на когда добавили, — чтобы событие было легко найти.
      const when = formatMeetingTime(request.startsAt, request.endsAt);
      showToast(`Встреча добавлена в календарь «${result.calendarTitle}»${when ? ` на ${when}` : ""}`);
    }
    if (result.kind === "no-permission") {
      await deferMeeting(request.id);
      showToast("Встреча принята. Разрешите доступ к календарю — и она появится там");
    }
  } catch (error) {
    showToast(`Не удалось добавить встречу в календарь. ${errorMessage(error)}`, "danger");
  }
}

/**
 * «Прислать тестовый запрос»: мок создаёт новый запрос, мы кладём его в начало списка
 * и всё равно перезапрашиваем список — сервер остаётся источником правды.
 * На шаге 12 сюда добавится локальное уведомление с кнопками.
 */
export function useCreateTestRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: requestsApi.createTest,
    onSuccess: (created) => {
      queryClient.setQueryData<DoniRequest[]>(keys.list(), (list) =>
        list ? [created, ...list.filter((item) => item.id !== created.id)] : [created],
      );
      queryClient.setQueryData(keys.detail(created.id), created);
      void notifyAboutRequest(created);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  });
}

/** Через 10 секунд показать пуш о новом запросе. Без разрешения — объясняем и ведём в настройки. */
async function notifyAboutRequest(request: DoniRequest): Promise<void> {
  try {
    if (!(await ensureNotificationPermission())) {
      Alert.alert(
        "Уведомления выключены",
        "Запрос создан, но пуш с кнопками не придёт. Разрешите уведомления для Doni в настройках телефона.",
        [
          { text: "Не сейчас", style: "cancel" },
          { text: "Открыть настройки", onPress: () => void Linking.openSettings() },
        ],
      );
      return;
    }
    await scheduleRequestNotification(request);
    showToast("Уведомление придёт через 10 секунд — можно свернуть или закрыть приложение");
  } catch (error) {
    showToast(`Не удалось запланировать уведомление. ${errorMessage(error)}`, "danger");
  }
}

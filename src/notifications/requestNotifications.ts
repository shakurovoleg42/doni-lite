import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { z } from "zod";

import { requestsApi } from "@/api/endpoints";
import { errorMessage } from "@/api/errors";
import { queryClient, queryKeys } from "@/api/queryClient";
import type { Answer, DoniRequest } from "@/api/schemas";
import { addMeetingToCalendar, deferMeeting, isAcceptedMeeting } from "@/calendar/meetingCalendar";

/**
 * Локальные уведомления о новых запросах Doni с кнопками «Да» / «Нет».
 *
 * Как ответ доходит до «сервера» в разных состояниях приложения (Android):
 * - открыто     → addNotificationResponseReceivedListener (useNotificationResponses);
 * - свёрнуто    → фоновая задача expo-task-manager (backgroundTask.ts);
 * - закрыто     → та же задача: Android поднимает JS без UI (headless) и выполняет её.
 * Во всех случаях вызывается одна функция answerFromNotification.
 */

const CATEGORY_ID = "doni-request";
const CHANNEL_ID = "doni-requests";
/** ТЗ: «через 10 секунд показывает уведомление» — успеваем свернуть или закрыть приложение. */
const DELAY_SEC = 10;

const ANSWER_ACTIONS: Record<string, Answer> = { yes: "yes", no: "no" };

/** По id уведомления всегда можно найти запрос, даже если данные потерялись по дороге. */
const notificationId = (requestId: string) => `request-${requestId}`;

/** Что показывать, если уведомление пришло, пока приложение открыто. Вызывается на уровне модуля. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Канал (Android) и категория с кнопками. Система их запоминает, повторный вызов безопасен. */
export async function setupNotifications(): Promise<void> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Запросы Doni",
      // eslint-plugin-import не видит enum в сборке библиотеки (TypeScript видит) — ложное срабатывание.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
    // opensAppToForeground: false — ответ уходит без открытия приложения (главное требование ТЗ).
    { identifier: "yes", buttonTitle: "Да", options: { opensAppToForeground: false } },
    { identifier: "no", buttonTitle: "Нет", options: { opensAppToForeground: false, isDestructive: true } },
  ]);
}

/** Разрешение на уведомления (Android 13+ / iOS). Спрашиваем, только если система ещё позволяет. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Показать уведомление о запросе через DELAY_SEC секунд. Срабатывает, даже если приложение уже закрыто. */
export async function scheduleRequestNotification(request: DoniRequest): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: notificationId(request.id),
    content: requestContent(request.id, request.title, request.description),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: DELAY_SEC, channelId: CHANNEL_ID },
  });
}

function requestContent(requestId: string, title: string, body: string): Notifications.NotificationContentInput {
  return { title, body, data: { requestId }, categoryIdentifier: CATEGORY_ID };
}

// ---------- Разбор ответа на уведомление ----------

/**
 * Минимум, который нам нужен от ответа. Описываем схемой, а не берём тип библиотеки:
 * в фоновой задаче Android присылает «сырой» объект, где data лежит строкой в dataString.
 */
const ResponseSchema = z.object({
  actionIdentifier: z.string(),
  notification: z.object({
    request: z.object({
      identifier: z.string(),
      content: z.object({
        title: z.string().nullish(),
        body: z.string().nullish(),
        data: z.record(z.string(), z.unknown()).nullish(),
        dataString: z.string().nullish(),
      }),
    }),
  }),
});
type ParsedResponse = z.infer<typeof ResponseSchema>;

const RequestDataSchema = z.object({ requestId: z.string() });

function parseJson(text: string | null | undefined): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function requestIdOf(response: ParsedResponse): string | null {
  const { identifier, content } = response.notification.request;
  for (const candidate of [content.data, parseJson(content.dataString)]) {
    const parsed = RequestDataSchema.safeParse(candidate);
    if (parsed.success) return parsed.data.requestId;
  }
  return identifier.startsWith("request-") ? identifier.slice("request-".length) : null;
}

export type NotificationIntent =
  | { kind: "open"; requestId: string }
  | { kind: "answer"; requestId: string; answer: Answer; response: ParsedResponse }
  | { kind: "ignore" };

/** Что пользователь сделал с уведомлением: нажал на него самого или на кнопку. */
export function intentOf(raw: unknown): NotificationIntent {
  const parsed = ResponseSchema.safeParse(raw);
  if (!parsed.success) return { kind: "ignore" };
  const requestId = requestIdOf(parsed.data);
  if (!requestId) return { kind: "ignore" };

  const { actionIdentifier } = parsed.data;
  if (actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) return { kind: "open", requestId };
  const answer = ANSWER_ACTIONS[actionIdentifier];
  return answer ? { kind: "answer", requestId, answer, response: parsed.data } : { kind: "ignore" };
}

/** В фоне диалог разрешения не показать: нет доступа или ошибка → досоздадим при запуске приложения. */
async function calendarFromBackground(request: DoniRequest): Promise<void> {
  try {
    if ((await addMeetingToCalendar(request)).kind === "no-permission") await deferMeeting(request.id);
  } catch {
    await deferMeeting(request.id);
  }
}

/**
 * Отправить ответ, нажатый в уведомлении. Работает без UI — и в приложении, и в фоновой задаче.
 * Повторный такой же ответ сервер принимает без ошибки, поэтому двойной вызов безопасен.
 */
export async function answerFromNotification(intent: Extract<NotificationIntent, { kind: "answer" }>): Promise<void> {
  const { identifier, content } = intent.response.notification.request;
  try {
    const updated = await requestsApi.answer(intent.requestId, intent.answer);
    // На Android уведомление после нажатия кнопки само не исчезает.
    await Notifications.dismissNotificationAsync(identifier);
    if (isAcceptedMeeting(updated)) await calendarFromBackground(updated);
  } catch (error) {
    // Не молчим: заменяем уведомление сообщением об ошибке, кнопки остаются — можно повторить.
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: requestContent(
        intent.requestId,
        content.title ?? "Запрос Doni",
        `Ответ не отправлен: ${errorMessage(error)} Попробуйте ещё раз.`,
      ),
      trigger: null,
    });
  } finally {
    // Если приложение живо (свёрнуто), список обновится сразу, а не по истечении staleTime.
    void queryClient.invalidateQueries({ queryKey: queryKeys.requests.all });
  }
}

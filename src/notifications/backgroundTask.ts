import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";

import { answerFromNotification, intentOf } from "./requestNotifications";

/**
 * Фоновая задача: Android запускает её по нажатию кнопки в уведомлении, когда приложение
 * свёрнуто или закрыто (если закрыто — поднимает JS без UI).
 *
 * Задачу нужно определить на уровне модуля и как можно раньше — поэтому этот файл
 * импортируется первым в index.ts, ещё до Expo Router.
 */
const NOTIFICATION_TASK = "doni-notification-response";

TaskManager.defineTask<Notifications.NotificationTaskPayload>(NOTIFICATION_TASK, async ({ data, error }) => {
  if (error) return;
  const intent = intentOf(data);
  if (intent.kind === "answer") await answerFromNotification(intent);
});

Notifications.registerTaskAsync(NOTIFICATION_TASK).catch(() => {
  // Без задачи ответ из свёрнутого/закрытого приложения не уйдёт, но само приложение работает.
});

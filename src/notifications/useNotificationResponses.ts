import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import { answerFromNotification, intentOf, setupNotifications } from "./requestNotifications";

function handleResponse(response: Notifications.NotificationResponse): void {
  const intent = intentOf(response);
  if (intent.kind === "open") {
    // Карточка сама отправит на вход, если пользователь не вошёл.
    router.push({ pathname: "/request/[id]", params: { id: intent.requestId } });
  } else if (intent.kind === "answer" && AppState.currentState === "active") {
    // Когда приложение свёрнуто, кнопку обрабатывает фоновая задача — не отправляем ответ дважды.
    void answerFromNotification(intent);
  }
}

/** Подключается один раз в корневом layout: категории, нажатия на уведомления и их кнопки. */
export function useNotificationResponses(): void {
  useEffect(() => {
    void setupNotifications();

    // Приложение запустили нажатием на уведомление (холодный старт).
    const initial = Notifications.getLastNotificationResponse();
    if (initial) {
      Notifications.clearLastNotificationResponse();
      handleResponse(initial);
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => subscription.remove();
  }, []);
}

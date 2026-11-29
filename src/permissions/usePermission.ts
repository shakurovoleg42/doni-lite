import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

/** Минимум из ответа expo-модулей (камера, микрофон, календарь) — у всех он одинаковый. */
type PermissionResponse = { granted: boolean; canAskAgain: boolean };

export type PermissionApi = {
  get: () => Promise<PermissionResponse>;
  request: () => Promise<PermissionResponse>;
};

/**
 * checking — ещё не знаем;
 * askable — можно показать объяснение и системный диалог (в т.ч. после первого отказа на Android);
 * granted — доступ есть;
 * blocked — система больше не покажет диалог, помогут только настройки телефона.
 */
export type PermissionState = "checking" | "askable" | "granted" | "blocked";

function toState(response: PermissionResponse): PermissionState {
  if (response.granted) return "granted";
  return response.canAskAgain ? "askable" : "blocked";
}

/**
 * Статус одного разрешения. Перепроверяем при возврате в приложение:
 * пользователь мог включить доступ в настройках телефона и вернуться.
 */
export function usePermission(api: PermissionApi) {
  const [state, setState] = useState<PermissionState>("checking");

  useEffect(() => {
    // setState — в then, то есть уже после ответа системы, а не синхронно в эффекте.
    const refresh = () => void api.get().then((response) => setState(toState(response)));
    refresh();
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active") refresh();
    });
    return () => sub.remove();
  }, [api]);

  /** Показать системный диалог. Возвращает true, если доступ дали. */
  const request = useCallback(async () => {
    const next = toState(await api.request());
    setState(next);
    return next === "granted";
  }, [api]);

  return { state, request };
}

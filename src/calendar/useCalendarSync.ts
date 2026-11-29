import { useEffect } from "react";
import { AppState } from "react-native";

import { requestsApi } from "@/api/endpoints";
import { useAuth } from "@/auth/store";
import { showToast } from "@/ui/toast";

import { flushDeferredMeetings } from "./meetingCalendar";

/** Досоздать встречи, отложенные в фоне или из-за отсутствия доступа к календарю. */
export async function syncDeferredMeetings(): Promise<void> {
  const added = await flushDeferredMeetings(requestsApi.get);
  if (added > 0) showToast(added === 1 ? "Встреча добавлена в календарь" : `Встреч добавлено в календарь: ${added}`);
}

/** При запуске и каждом возврате в приложение (например, после ответа «Да» из пуша в закрытом приложении). */
export function useCalendarSync(): void {
  const signedIn = useAuth((state) => state.status === "signedIn");

  useEffect(() => {
    if (!signedIn) return;
    void syncDeferredMeetings();
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active") void syncDeferredMeetings();
    });
    return () => sub.remove();
  }, [signedIn]);
}

import { PermissionNotice } from "@/permissions/PermissionNotice";
import { usePermission } from "@/permissions/usePermission";

import { calendarPermission } from "./meetingCalendar";
import { syncDeferredMeetings } from "./useCalendarSync";

/** Показывается на карточке встречи, пока нет доступа к календарю. С доступом — ничего не рисует. */
export function CalendarPermissionCard() {
  const calendar = usePermission(calendarPermission);

  const request = async () => {
    // Дали доступ → сразу добавляем встречи, принятые без него.
    if (await calendar.request()) await syncDeferredMeetings();
  };

  return (
    <PermissionNotice
      state={calendar.state}
      subject="календарю"
      reason="Doni добавляет в календарь телефона встречи, на которые вы ответили «Да»."
      onRequest={() => void request()}
    />
  );
}

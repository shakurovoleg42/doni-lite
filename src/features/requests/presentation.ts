import type { RequestStatus, RequestType } from "@/api/schemas";
import type { Theme } from "@/ui/theme";

/** Как показывать тип запроса: значок + подпись (подпись нужна и для TalkBack). */
export const REQUEST_TYPE_META: Record<RequestType, { icon: string; label: string }> = {
  meeting: { icon: "📅", label: "Встреча" },
  email_reply: { icon: "✉️", label: "Ответ на письмо" },
  task: { icon: "✅", label: "Задача" },
};

/** Статус показываем цветом И текстом — цвет сам по себе недоступен дальтоникам. */
export function statusMeta(status: RequestStatus, theme: Theme): { label: string; fg: string; bg: string } {
  switch (status) {
    case "pending":
      return { label: "Ожидает", fg: theme.warning, bg: theme.warningSoft };
    case "accepted":
      return { label: "Принято", fg: theme.success, bg: theme.successSoft };
    case "declined":
      return { label: "Отклонено", fg: theme.danger, bg: theme.dangerSoft };
  }
}

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});
const timeFormatter = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });

/** «30 ноября, 15:00–15:30». Без startsAt — null (у писем и задач даты нет). */
export function formatMeetingTime(startsAt?: string, endsAt?: string): string | null {
  if (!startsAt) return null;
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return null;
  const startText = dateFormatter.format(start);
  if (!endsAt) return startText;
  const end = new Date(endsAt);
  return Number.isNaN(end.getTime()) ? startText : `${startText}–${timeFormatter.format(end)}`;
}

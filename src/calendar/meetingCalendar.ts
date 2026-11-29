import AsyncStorage from "@react-native-async-storage/async-storage";
// legacy — стабильный API expo-calendar (новый в SDK 58 ещё экспериментальный).
import * as Calendar from "expo-calendar/legacy";
import { Platform } from "react-native";
import { z } from "zod";

import type { DoniRequest } from "@/api/schemas";
import type { PermissionApi } from "@/permissions/usePermission";

export const calendarPermission: PermissionApi = {
  get: Calendar.getCalendarPermissionsAsync,
  request: Calendar.requestCalendarPermissionsAsync,
};

/** requestId → id события в календаре телефона. Не даёт добавить одну встречу дважды. */
const EVENTS_KEY = "calendar:events";
/** Встречи, принятые из пуша, которые не получилось добавить сразу, — досоздадим при запуске приложения. */
const PENDING_KEY = "calendar:pending";

const EventMapSchema = z.record(z.string(), z.string());
const PendingSchema = z.array(z.string());

async function readJson<T>(key: string, schema: z.ZodType<T>, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = schema.safeParse(raw ? JSON.parse(raw) : fallback);
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

export function isAcceptedMeeting(request: DoniRequest): boolean {
  return request.type === "meeting" && request.status === "accepted" && !!request.startsAt && !!request.endsAt;
}

/** Календарь, в который можно писать: основной на iOS, основной аккаунт на Android, иначе свой «Doni». */
async function writableCalendarId(): Promise<string> {
  if (Platform.OS === "ios") return (await Calendar.getDefaultCalendarAsync()).id;

  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.filter((calendar) => calendar.allowsModifications);
  const chosen = writable.find((calendar) => calendar.isPrimary) ?? writable[0];
  if (chosen) return chosen.id;

  // На телефоне нет ни одного аккаунта с календарём — создаём локальный.
  return Calendar.createCalendarAsync({
    title: "Doni",
    name: "doni",
    color: "#208AEF",
    entityType: Calendar.EntityTypes.EVENT,
    source: { isLocalAccount: true, name: "Doni", type: Calendar.SourceType.LOCAL },
    ownerAccount: "doni",
    accessLevel: Calendar.CalendarAccessLevel.OWNER,
  });
}

async function eventExists(eventId: string): Promise<boolean> {
  try {
    await Calendar.getEventAsync(eventId);
    return true;
  } catch {
    return false; // пользователь удалил событие вручную
  }
}

export type CalendarResult = "added" | "exists" | "no-permission" | "skipped";

/**
 * Добавить принятую встречу в календарь телефона. Разрешение здесь НЕ спрашиваем:
 * функция работает и в фоновой задаче, где диалог показать нельзя.
 */
export async function addMeetingToCalendar(request: DoniRequest): Promise<CalendarResult> {
  if (!isAcceptedMeeting(request) || !request.startsAt || !request.endsAt) return "skipped";
  if (!(await Calendar.getCalendarPermissionsAsync()).granted) return "no-permission";

  const events = await readJson(EVENTS_KEY, EventMapSchema, {});
  const existing = events[request.id];
  if (existing && (await eventExists(existing))) return "exists";

  const eventId = await Calendar.createEventAsync(await writableCalendarId(), {
    title: request.title,
    notes: request.description,
    startDate: new Date(request.startsAt),
    endDate: new Date(request.endsAt),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  await writeJson(EVENTS_KEY, { ...events, [request.id]: eventId });
  return "added";
}

/** Отложить встречу до следующего запуска приложения (нет разрешения или ошибка в фоне). */
export async function deferMeeting(requestId: string): Promise<void> {
  const pending = await readJson(PENDING_KEY, PendingSchema, []);
  if (!pending.includes(requestId)) await writeJson(PENDING_KEY, [...pending, requestId]);
}

/**
 * Досоздать отложенные встречи. loadRequest — получить актуальный запрос с сервера.
 * Не получилось (нет сети/разрешения) — оставляем в очереди до следующего раза.
 */
export async function flushDeferredMeetings(loadRequest: (id: string) => Promise<DoniRequest>): Promise<number> {
  const pending = await readJson(PENDING_KEY, PendingSchema, []);
  if (pending.length === 0) return 0;

  const left: string[] = [];
  let added = 0;
  for (const id of pending) {
    try {
      const result = await addMeetingToCalendar(await loadRequest(id));
      if (result === "added") added += 1;
      if (result === "no-permission") left.push(id);
    } catch {
      left.push(id);
    }
  }
  await writeJson(PENDING_KEY, left);
  return added;
}

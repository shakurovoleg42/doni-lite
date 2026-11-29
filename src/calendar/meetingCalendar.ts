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

type TargetCalendar = { id: string; title: string };

/**
 * Куда писать событие. На Android по порядку:
 * 1) основной календарь Google-аккаунта (ownerAccount совпадает с аккаунтом) — его видно в Google Календаре;
 * 2) календарь с флагом isPrimary (бывает локальным календарём производителя, например Samsung);
 * 3) любой видимый календарь, куда можно писать;
 * 4) ничего нет — создаём свой локальный «Doni».
 */
async function targetCalendar(): Promise<TargetCalendar> {
  if (Platform.OS === "ios") {
    const calendar = await Calendar.getDefaultCalendarAsync();
    return { id: calendar.id, title: calendar.title };
  }

  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.filter((calendar) => calendar.allowsModifications && calendar.isVisible !== false);
  const chosen =
    writable.find((calendar) => calendar.source.type === "com.google" && calendar.ownerAccount === calendar.source.name) ??
    writable.find((calendar) => calendar.isPrimary) ??
    writable[0];
  if (chosen) return { id: chosen.id, title: chosen.title };

  // На телефоне нет ни одного аккаунта с календарём — создаём локальный.
  const id = await Calendar.createCalendarAsync({
    title: "Doni",
    name: "doni",
    color: "#208AEF",
    entityType: Calendar.EntityTypes.EVENT,
    source: { isLocalAccount: true, name: "Doni", type: Calendar.SourceType.LOCAL },
    ownerAccount: "doni",
    accessLevel: Calendar.CalendarAccessLevel.OWNER,
  });
  return { id, title: "Doni" };
}

async function eventExists(eventId: string): Promise<boolean> {
  try {
    await Calendar.getEventAsync(eventId);
    return true;
  } catch {
    return false; // пользователь удалил событие вручную
  }
}

export type CalendarResult =
  | { kind: "added"; calendarTitle: string }
  | { kind: "exists" | "no-permission" | "skipped" };

/**
 * Добавить принятую встречу в календарь телефона. Разрешение здесь НЕ спрашиваем:
 * функция работает и в фоновой задаче, где диалог показать нельзя.
 */
export async function addMeetingToCalendar(request: DoniRequest): Promise<CalendarResult> {
  if (!isAcceptedMeeting(request) || !request.startsAt || !request.endsAt) return { kind: "skipped" };
  if (!(await Calendar.getCalendarPermissionsAsync()).granted) return { kind: "no-permission" };

  const events = await readJson(EVENTS_KEY, EventMapSchema, {});
  const existing = events[request.id];
  if (existing && (await eventExists(existing))) return { kind: "exists" };

  const calendar = await targetCalendar();
  const eventId = await Calendar.createEventAsync(calendar.id, {
    title: request.title,
    notes: request.description,
    startDate: new Date(request.startsAt),
    endDate: new Date(request.endsAt),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  await writeJson(EVENTS_KEY, { ...events, [request.id]: eventId });
  return { kind: "added", calendarTitle: calendar.title };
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
      if (result.kind === "added") added += 1;
      if (result.kind === "no-permission") left.push(id);
    } catch {
      left.push(id);
    }
  }
  await writeJson(PENDING_KEY, left);
  return added;
}

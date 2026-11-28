import type { DoniRequest, RequestType } from "@/api/schemas";

type Template = {
  type: RequestType;
  title: string;
  description: string;
  /** Только для встреч: через сколько дней, во сколько, длительность в минутах. */
  meeting?: { inDays: number; hour: number; minute: number; durationMin: number };
};

/** Стартовые запросы нового пользователя. */
const SEED: Template[] = [
  {
    type: "meeting",
    title: "Созвон с Анной",
    description: "Анна предлагает обсудить квартальный отчёт. Добавить встречу на завтра в 15:00?",
    meeting: { inDays: 1, hour: 15, minute: 0, durationMin: 30 },
  },
  {
    type: "email_reply",
    title: "Ответить Максиму",
    description: "Максим спрашивает, можно ли перенести дедлайн на пятницу. Ответить «Да, подходит»?",
  },
  {
    type: "task",
    title: "Оплатить счёт за хостинг",
    description: "Провайдер прислал счёт на $12, срок — послезавтра. Создать задачу?",
  },
  {
    type: "meeting",
    title: "Демо для клиента",
    description: "Клиент просит показать новую версию. Добавить встречу на послезавтра в 11:30?",
    meeting: { inDays: 2, hour: 11, minute: 30, durationMin: 60 },
  },
  {
    type: "email_reply",
    title: "Приглашение на конференцию",
    description: "Организаторы MobileConf зовут выступить. Вежливо отказаться?",
  },
];

/** Шаблоны для «Прислать тестовый запрос». */
const TEST_TEMPLATES: Template[] = [
  {
    type: "meeting",
    title: "Встреча с командой дизайна",
    description: "Команда предлагает синк по новым макетам. Добавить встречу на завтра в 12:00?",
    meeting: { inDays: 1, hour: 12, minute: 0, durationMin: 45 },
  },
  {
    type: "meeting",
    title: "Обед с Сергеем",
    description: "Сергей зовёт на обед обсудить партнёрство. Добавить в календарь на завтра в 13:30?",
    meeting: { inDays: 1, hour: 13, minute: 30, durationMin: 60 },
  },
  {
    type: "email_reply",
    title: "Подтвердить бронь отеля",
    description: "Отель просит подтвердить бронь на 12–14 декабря. Ответить «Подтверждаю»?",
  },
  {
    type: "task",
    title: "Продлить домен",
    description: "Домен doni.app истекает через неделю. Создать задачу на продление?",
  },
];

function fromTemplate(template: Template, id: string, now: number): DoniRequest {
  const request: DoniRequest = {
    id,
    type: template.type,
    title: template.title,
    description: template.description,
    status: "pending",
  };
  if (template.meeting) {
    const { inDays, hour, minute, durationMin } = template.meeting;
    const start = new Date(now);
    start.setDate(start.getDate() + inDays);
    start.setHours(hour, minute, 0, 0);
    request.startsAt = start.toISOString();
    request.endsAt = new Date(start.getTime() + durationMin * 60_000).toISOString();
  }
  return request;
}

/** ID начинаются с "1", чтобы ссылка doni://request/1 работала у любого пользователя. */
export function seedRequests(now: number): DoniRequest[] {
  return SEED.map((template, index) => fromTemplate(template, String(index + 1), now));
}

export const SEED_SIZE = SEED.length;

export function makeTestRequest(id: string, now: number, random: () => number): DoniRequest {
  const index = Math.floor(random() * TEST_TEMPLATES.length) % TEST_TEMPLATES.length;
  const template = TEST_TEMPLATES[index] ?? SEED[0];
  if (!template) throw new Error("Нет шаблонов запросов");
  return fromTemplate(template, id, now);
}

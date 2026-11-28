import { z } from "zod";

import { DocumentSchema, DoniRequestSchema, VoiceNoteSchema } from "@/api/schemas";

// ---------- Структура базы мок-сервера ----------

// Голосовая заметка на «сервере»: к ответу { id, durationSec } добавляем путь к файлу и дату.
const StoredVoiceNoteSchema = VoiceNoteSchema.extend({
  uri: z.string(),
  createdAt: z.string(),
});

const UserSchema = z.object({
  email: z.string(),
  requests: z.array(DoniRequestSchema),
  documents: z.array(DocumentSchema),
  voiceNotes: z.array(StoredVoiceNoteSchema),
  /** Следующий id для POST /requests/test. */
  nextRequestId: z.number(),
  /** Сколько ответов «Да/Нет» было при включённом флаге ошибок (каждый 5-й → 500). */
  answerCounter: z.number(),
  failEveryFifthAnswer: z.boolean(),
});

const AccessTokenSchema = z.object({
  email: z.string(),
  /** Unix-время (мс), после которого токен недействителен → 401. */
  expiresAt: z.number(),
});

const RefreshTokenSchema = z.object({
  email: z.string(),
  expiresAt: z.number(),
  /** Когда токен заменили новым. Ещё немного принимаем его (grace-период) — на случай гонки. */
  rotatedAt: z.number().optional(),
});

const MockDbSchema = z.object({
  users: z.record(z.string(), UserSchema),
  accessTokens: z.record(z.string(), AccessTokenSchema),
  refreshTokens: z.record(z.string(), RefreshTokenSchema),
});

export type MockUser = z.infer<typeof UserSchema>;
export type StoredVoiceNote = z.infer<typeof StoredVoiceNoteSchema>;
export type MockDb = z.infer<typeof MockDbSchema>;

export function emptyDb(): MockDb {
  return { users: {}, accessTokens: {}, refreshTokens: {} };
}

// ---------- Где лежит база ----------

/**
 * Хранилище — просто «прочитать/записать строку».
 * В приложении это JSON-файл (fileStorage.ts), в тестах — переменная в памяти.
 */
export interface MockStorage {
  read(): Promise<string | null>;
  write(content: string): Promise<void>;
  clear(): Promise<void>;
}

export function createMemoryStorage(): MockStorage {
  let content: string | null = null;
  return {
    read: async () => content,
    write: async (next) => {
      content = next;
    },
    clear: async () => {
      content = null;
    },
  };
}

// ---------- Доступ к базе ----------

/**
 * transaction(fn): прочитать базу → дать fn её изменить → записать обратно.
 *
 * Операции выстраиваются в очередь (цепочка промисов), поэтому два одновременных
 * запроса не затрут изменения друг друга.
 *
 * Базу перечитываем из хранилища каждый раз: ответ из пуша в закрытом приложении
 * записывает отдельный запуск JS, и приложение должно увидеть его изменения.
 */
export function createDb(storage: MockStorage) {
  let queue: Promise<unknown> = Promise.resolve();

  async function load(): Promise<MockDb> {
    const raw = await storage.read();
    if (!raw) return emptyDb();
    try {
      const parsed: unknown = JSON.parse(raw);
      const result = MockDbSchema.safeParse(parsed);
      // Файл повреждён или старого формата — начинаем с чистой базы, а не падаем.
      return result.success ? result.data : emptyDb();
    } catch {
      return emptyDb();
    }
  }

  function transaction<T>(fn: (db: MockDb) => T | Promise<T>): Promise<T> {
    const run = queue.then(async () => {
      const db = await load();
      const result = await fn(db);
      await storage.write(JSON.stringify(db));
      return result;
    });
    // Ошибка в одной операции не должна ломать очередь для следующих.
    queue = run.catch(() => undefined);
    return run;
  }

  return { transaction, reset: () => storage.clear() };
}

export type Db = ReturnType<typeof createDb>;

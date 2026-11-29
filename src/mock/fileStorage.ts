import { Directory, File, Paths } from "expo-file-system";

import type { MockStorage } from "./db";

/** Папка мок-сервера внутри документов приложения: переживает перезапуск и доступна из фоновой задачи. */
export const mockRoot = () => new Directory(Paths.document, "mock-server");

export function ensureDir(dir: Directory): Directory {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** База мока в файле mock-server/db.json. */
export function createFileStorage(): MockStorage {
  const dbFile = () => new File(mockRoot(), "db.json");

  return {
    async read() {
      const file = dbFile();
      return file.exists ? file.text() : null;
    },
    async write(content) {
      ensureDir(mockRoot());
      // Атомарная запись: сначала во временный файл, потом подменяем.
      // Если приложение убьют посреди записи, db.json не останется наполовину записанным.
      // В SDK 58 write() и move() асинхронные — без await move() запускался раньше, чем
      // write() дописывал файл, база читалась пустой и пользователя разлогинивало.
      const tmp = new File(mockRoot(), "db.json.tmp");
      await tmp.write(content);
      await tmp.move(dbFile(), { overwrite: true });
    },
    async clear() {
      const root = mockRoot();
      if (root.exists) root.delete();
    },
  };
}

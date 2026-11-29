import NetInfo from "@react-native-community/netinfo";
import { randomUUID } from "expo-crypto";
import { Directory, File } from "expo-file-system";

import { createDb } from "./db";
import { createFileStorage, ensureDir, mockRoot } from "./fileStorage";
import { createMockServer, type MockFiles } from "./server";

/**
 * Мок-сервер для приложения: база в файле, «загруженные» файлы копируются в папку мока.
 * Всё переживает перезапуск приложения и доступно из фоновой задачи уведомлений.
 */

const files: MockFiles = {
  async save(upload, folder) {
    const dir = ensureDir(new Directory(mockRoot(), "uploads", folder));
    const dot = upload.name.lastIndexOf(".");
    const extension = dot >= 0 ? upload.name.slice(dot) : "";
    const target = new File(dir, `${randomUUID()}${extension}`);
    await new File(upload.uri).copy(target);
    return { uri: target.uri };
  },
};

async function isOnline(): Promise<boolean> {
  const state = await NetInfo.fetch();
  // isInternetReachable бывает null, пока проверка не завершилась — считаем, что сеть есть.
  return state.isConnected !== false && state.isInternetReachable !== false;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const db = createDb(createFileStorage());

export const mockServer = createMockServer({
  db,
  files,
  isOnline,
  delay: () => sleep(500 + Math.random() * 1000), // 0,5–1,5 с, как в ТЗ
  now: Date.now,
  randomId: randomUUID,
  random: Math.random,
});

/** Полный сброс демо-данных (кнопка в настройках). */
export function resetMockServer(): Promise<void> {
  return db.reset();
}

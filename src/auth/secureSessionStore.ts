import * as SecureStore from "expo-secure-store";
import { z } from "zod";

import type { Session, SessionStore } from "./session";

const KEY = "doni.session";

const SessionSchema = z.object({
  email: z.string(),
  accessToken: z.string(),
  refreshToken: z.string(),
  accessExpiresAt: z.number(),
});

// AFTER_FIRST_UNLOCK: на iOS фоновая задача (ответ из пуша) должна читать токен
// даже при заблокированном экране. На Android опция игнорируется.
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

/**
 * Сессия хранится в Keychain (iOS) / Android Keystore одной записью —
 * access и refresh всегда записываются вместе, атомарно.
 * Копия держится в памяти: SecureStore асинхронный и не самый быстрый.
 */
export function createSecureSessionStore(): SessionStore {
  let cache: Session | null | undefined; // undefined = ещё не читали

  return {
    async get() {
      if (cache !== undefined) return cache;
      const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
      if (!raw) {
        cache = null;
        return null;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        const result = SessionSchema.safeParse(parsed);
        cache = result.success ? result.data : null;
      } catch {
        cache = null;
      }
      return cache;
    },
    async set(session) {
      cache = session;
      await SecureStore.setItemAsync(KEY, JSON.stringify(session), OPTIONS);
    },
    async clear() {
      cache = null;
      await SecureStore.deleteItemAsync(KEY, OPTIONS);
    },
  };
}

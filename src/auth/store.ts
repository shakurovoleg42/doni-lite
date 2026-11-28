import { create } from "zustand";

import { authApi } from "@/api/endpoints";
import { onSessionExpired, sessionStore } from "@/api/index";
import { queryClient } from "@/api/queryClient";

/**
 * loading   — читаем сессию из SecureStore при запуске (показываем splash)
 * signedIn  — сессия есть
 * signedOut — нужно войти
 */
type AuthStatus = "loading" | "signedIn" | "signedOut";

type AuthState = {
  status: AuthStatus;
  email: string | null;
  /** При запуске: есть сохранённая сессия → сразу вошли. */
  restore: () => Promise<void>;
  signIn: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const useAuth = create<AuthState>((set, get) => ({
  status: "loading",
  email: null,

  async restore() {
    if (get().status !== "loading") return;
    const session = await sessionStore.get().catch(() => null);
    // Access-токен мог истечь, пока приложение было закрыто — это не повод выходить:
    // API-клиент сам обновит его по refresh-токену при первом запросе.
    set(session ? { status: "signedIn", email: session.email } : { status: "signedOut", email: null });
  },

  async signIn(rawEmail, code) {
    const email = rawEmail.trim().toLowerCase();
    const tokens = await authApi.verify(email, code.trim());
    await sessionStore.set({
      email,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessExpiresAt: Date.now() + tokens.expiresIn * 1000,
    });
    queryClient.clear(); // данные прошлого пользователя не должны мелькнуть
    set({ status: "signedIn", email });
  },

  async signOut() {
    await sessionStore.clear();
    queryClient.clear();
    set({ status: "signedOut", email: null });
  },
}));

// API-клиент сообщил, что refresh-токен отклонён → выходим (хранилище клиент уже очистил).
onSessionExpired(() => {
  if (useAuth.getState().status !== "signedIn") return;
  queryClient.clear();
  useAuth.setState({ status: "signedOut", email: null });
});

export type Session = {
  email: string;
  accessToken: string;
  refreshToken: string;
  /** Unix-время (мс), когда истекает access-токен. */
  accessExpiresAt: number;
};

/** Где лежит сессия. В приложении — SecureStore, в тестах — память. */
export interface SessionStore {
  get(): Promise<Session | null>;
  set(session: Session): Promise<void>;
  clear(): Promise<void>;
}

export function createMemorySessionStore(initial: Session | null = null): SessionStore {
  let value = initial;
  return {
    get: async () => value,
    set: async (session) => {
      value = session;
    },
    clear: async () => {
      value = null;
    },
  };
}

import { z } from "zod";

import { apiClient } from "./index";
import {
  DocumentListSchema,
  DocumentSchema,
  DoniRequestListSchema,
  DoniRequestSchema,
  SettingsSchema,
  TokensSchema,
  VoiceNoteListSchema,
  VoiceNoteSchema,
  type Answer,
  type Settings,
} from "./schemas";
import type { UploadFile } from "./transport";

const json = (data: unknown) => ({ kind: "json" as const, data });
const OkSchema = z.object({ ok: z.literal(true) });

/** Типизированные методы API — экраны и хуки работают только через них. */

export const authApi = {
  requestCode: (email: string) =>
    apiClient.publicCall({ method: "POST", path: "/auth/request-code", schema: OkSchema, body: json({ email }) }),
  verify: (email: string, code: string) =>
    apiClient.publicCall({ method: "POST", path: "/auth/verify", schema: TokensSchema, body: json({ email, code }) }),
};

export const requestsApi = {
  list: () => apiClient.call({ method: "GET", path: "/requests", schema: DoniRequestListSchema }),
  get: (id: string) =>
    apiClient.call({ method: "GET", path: `/requests/${encodeURIComponent(id)}`, schema: DoniRequestSchema }),
  answer: (id: string, answer: Answer) =>
    apiClient.call({
      method: "POST",
      path: `/requests/${encodeURIComponent(id)}/answer`,
      schema: DoniRequestSchema,
      body: json({ answer }),
    }),
  createTest: () => apiClient.call({ method: "POST", path: "/requests/test", schema: DoniRequestSchema }),
};

export const documentsApi = {
  list: () => apiClient.call({ method: "GET", path: "/documents", schema: DocumentListSchema }),
  upload: (file: UploadFile) =>
    apiClient.call({ method: "POST", path: "/documents", schema: DocumentSchema, body: { kind: "multipart", file } }),
};

export const voiceNotesApi = {
  list: () => apiClient.call({ method: "GET", path: "/voice-notes", schema: VoiceNoteListSchema }),
  upload: (file: UploadFile, durationSec: number) =>
    apiClient.call({
      method: "POST",
      path: "/voice-notes",
      schema: VoiceNoteSchema,
      body: { kind: "multipart", file, fields: { durationSec: String(durationSec) } },
    }),
};

export const settingsApi = {
  get: () => apiClient.call({ method: "GET", path: "/settings", schema: SettingsSchema }),
  update: (settings: Settings) =>
    apiClient.call({ method: "PUT", path: "/settings", schema: SettingsSchema, body: json(settings) }),
};

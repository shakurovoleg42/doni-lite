import { z } from "zod";

export const RequestTypeSchema = z.enum(["meeting", "email_reply", "task"]);
export const RequestStatusSchema = z.enum(["pending", "accepted", "declined"]);
export const AnswerSchema = z.enum(["yes", "no"]);

// GET /requests, GET /requests/:id
export const DoniRequestSchema = z.object({
  id: z.string(),
  type: RequestTypeSchema,
  title: z.string(),
  description: z.string(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  status: RequestStatusSchema,
});
export const DoniRequestListSchema = z.array(DoniRequestSchema);

//POST /auth/verify, POSt /auth/refresh
export const TokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number(), // секунды, в моке всегда 60
});

// GET/POST /documents
export const DocumentSchema = z.object({
  id: z.string(),
  uri: z.string(),
  createdAt: z.string(),
});
export const DocumentListSchema = z.array(DocumentSchema);

// POST /voice-notes → { id, durationSec } по ТЗ; uri и createdAt — расширение мока для списка.
// GET /voice-notes — расширение мока: список отправленных заметок.
export const VoiceNoteSchema = z.object({
  id: z.string(),
  durationSec: z.number(),
  uri: z.string(),
  createdAt: z.string(),
});
export const VoiceNoteListSchema = z.array(VoiceNoteSchema);

// GET/PUT /settings — расширение мока: флаг «500 на каждый 5-й ответ»
export const SettingsSchema = z.object({
  failEveryFifthAnswer: z.boolean(),
});

// Тело ошибки от сервера: { message }
export const ErrorBodySchema = z.object({ message: z.string() });

export type RequestType = z.infer<typeof RequestTypeSchema>;
export type RequestStatus = z.infer<typeof RequestStatusSchema>;
export type Answer = z.infer<typeof AnswerSchema>;
export type DoniRequest = z.infer<typeof DoniRequestSchema>;
export type Tokens = z.infer<typeof TokensSchema>;
export type DoniDocument = z.infer<typeof DocumentSchema>;
export type VoiceNote = z.infer<typeof VoiceNoteSchema>;
export type Settings = z.infer<typeof SettingsSchema>;

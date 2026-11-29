export type HttpMethod = "GET" | "POST" | "PUT";

// Файл для загрузки (скан, аудио)
export type UploadFile = {
  uri: string;
  name: string;
  type: string;
};

export type RequestBody =
  | { kind: "json"; data: unknown }
  // fields — текстовые поля формы рядом с файлом (например, длительность аудио).
  | { kind: "multipart"; file: UploadFile; fields?: Record<string, string> };

export type TransportRequest = {
  method: HttpMethod;
  path: string;
  headers: Record<string, string>;
  body?: RequestBody;
};

export type TransportResponse = {
  // 200, 401, 500...
  status: number;
  data: unknown;
};

export interface Transport {
  send(request: TransportRequest): Promise<TransportResponse>;
}

export class NetworkError extends Error {
  constructor(message = "Нет соединения с сервером") {
    super(message);
    this.name = "NetworkError";
  }
}

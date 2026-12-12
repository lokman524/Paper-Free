import { Platform } from "react-native";
import * as FileSystem from "expo-file-system";
import type {
  ApiUser,
  AttemptDetail,
  AttemptReview,
  AttemptSummary,
  AuthResponse,
  ErrorBook,
  LearningStats,
  PaperDetail,
  PaperSummary,
  PresignResult,
  Subject,
} from "@paper-free/shared";
import { storage } from "./storage";

const fallbackHost = Platform.OS === "android" ? "10.0.2.2" : "localhost";
const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;
export const API_URL =
  configuredApiUrl && Platform.OS === "android"
    ? configuredApiUrl.replace("localhost", "10.0.2.2")
    : configuredApiUrl || `http://${fallbackHost}:4000/v1`;

const ACCESS_KEY = "pf_access_token";
const REFRESH_KEY = "pf_refresh_token";

let accessToken: string | null = null;
let refreshToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;
let refreshing: Promise<boolean> | null = null;

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export async function hydrateTokens() {
  accessToken = await storage.getItem(ACCESS_KEY);
  refreshToken = await storage.getItem(REFRESH_KEY);
  return Boolean(accessToken || refreshToken);
}

export async function storeTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;
  await storage.setItem(ACCESS_KEY, access);
  await storage.setItem(REFRESH_KEY, refresh);
}

export async function clearTokens() {
  accessToken = null;
  refreshToken = null;
  await storage.deleteItem(ACCESS_KEY);
  await storage.deleteItem(REFRESH_KEY);
}

async function refreshAccessToken() {
  const token = refreshToken ?? (await storage.getItem(REFRESH_KEY));
  if (!token) return false;
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: token }),
  });
  if (!response.ok) {
    await clearTokens();
    unauthorizedHandler?.();
    return false;
  }
  const data = (await response.json()) as AuthResponse;
  await storeTokens(data.accessToken, data.refreshToken);
  return true;
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = accessToken ?? (await storage.getItem(ACCESS_KEY));
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (response.status === 401 && retry) {
    refreshing ??= refreshAccessToken().finally(() => {
      refreshing = null;
    });
    const ok = await refreshing;
    if (ok) return api<T>(path, options, false);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = payload?.error ?? {};
    throw new ApiError(response.status, error.message || "Request failed", error.code, error.details);
  }
  return payload as T;
}

export const authApi = {
  async login(email: string, password: string) {
    const data = await api<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    await storeTokens(data.accessToken, data.refreshToken);
    return data;
  },
  async register(input: { email: string; password: string; name: string; classCode?: string }) {
    const data = await api<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    await storeTokens(data.accessToken, data.refreshToken);
    return data;
  },
  async guest() {
    const data = await api<AuthResponse>("/auth/guest", { method: "POST", body: JSON.stringify({}) });
    await storeTokens(data.accessToken, data.refreshToken);
    return data;
  },
  async upgradeGuest(input: { email: string; password: string; name: string; classCode?: string }) {
    const data = await api<AuthResponse>("/auth/upgrade-guest", {
      method: "POST",
      body: JSON.stringify(input),
    });
    await storeTokens(data.accessToken, data.refreshToken);
    return data;
  },
  async me() {
    const data = await api<{ user: ApiUser }>("/me");
    return data.user;
  },
  async logout() {
    const token = refreshToken ?? (await storage.getItem(REFRESH_KEY));
    if (token) {
      await api("/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken: token }) }).catch(
        () => undefined
      );
    }
    await clearTokens();
  },
};

export const contentApi = {
  subjects: () => api<{ subjects: Subject[] }>("/subjects").then((data) => data.subjects),
  papers: (subjectId: string) =>
    api<{ subject: Subject; papers: PaperSummary[] }>(`/subjects/${subjectId}/papers`).then((data) => data),
  paper: (paperId: string) => api<{ paper: PaperDetail }>(`/papers/${paperId}`).then((data) => data.paper),
};

export const attemptApi = {
  create: (input: {
    paperId: string;
    mode: "FULL" | "RANGE" | "RANDOM";
    questionIds?: string[];
    count?: number;
    timerEnabled: boolean;
  }) =>
    api<{ attempt: AttemptDetail }>("/attempts", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((data) => data.attempt),
  get: (id: string) => api<{ attempt: AttemptDetail }>(`/attempts/${id}`).then((data) => data.attempt),
  answer: (
    id: string,
    questionId: string,
    input: { selectedOptionId?: string | null; answerText?: string | null; answerPhotoKeys?: string[] }
  ) =>
    api<{
      question: { id: string; questionId: string; selectedOptionId?: string | null; isCorrect?: boolean | null };
      feedback?: { isCorrect: boolean; correctOptionId: string | null; correctOptionLabel: string | null } | null;
    }>(`/attempts/${id}/answers/${questionId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  answerKey: (id: string, questionId: string) =>
    api<{
      key: {
        marks: number;
        modelAnswer: string | null;
        markingScheme: string | null;
        answerImageUrl: string | null;
        schemeImageUrl: string | null;
      };
    }>(`/attempts/${id}/answers/${questionId}/key`).then((data) => data.key),
  selfMark: (id: string, questionId: string, awardedMarks: number) =>
    api<{ attempt: AttemptDetail }>(`/attempts/${id}/self-mark`, {
      method: "POST",
      body: JSON.stringify({ questionId, awardedMarks }),
    }).then((data) => data.attempt),
  submit: (id: string) =>
    api<{ attempt: AttemptDetail }>(`/attempts/${id}/submit`, { method: "POST" }).then((data) => data.attempt),
  review: (id: string) => api<{ attempt: AttemptReview }>(`/attempts/${id}/review`).then((data) => data.attempt),
  history: () => api<{ attempts: AttemptSummary[] }>("/me/attempts").then((data) => data.attempts),
  stats: () => api<{ stats: LearningStats }>("/me/stats").then((data) => data.stats),
};

export const errorBookApi = {
  list: () => api<{ errorBooks: ErrorBook[] }>("/me/error-books").then((data) => data.errorBooks),
  get: (id: string) => api<{ errorBook: ErrorBook }>(`/me/error-books/${id}`).then((data) => data.errorBook),
  create: (name: string) =>
    api<{ errorBook: ErrorBook }>("/me/error-books", {
      method: "POST",
      body: JSON.stringify({ name }),
    }).then((data) => data.errorBook),
  rename: (id: string, name: string) =>
    api<{ errorBook: ErrorBook }>(`/me/error-books/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    }).then((data) => data.errorBook),
  remove: (id: string) => api(`/me/error-books/${id}`, { method: "DELETE" }),
  addQuestions: (id: string, questionIds: string[]) =>
    api<{ errorBook: ErrorBook }>(`/me/error-books/${id}/items`, {
      method: "POST",
      body: JSON.stringify({ questionIds }),
    }).then((data) => data.errorBook),
  removeQuestion: (id: string, questionId: string) =>
    api<{ errorBook: ErrorBook }>(`/me/error-books/${id}/items/${questionId}`, {
      method: "DELETE",
    }).then((data) => data.errorBook),
};

export async function uploadImageFromUri(uri: string, contentType: string, folder: "avatars" | "student-answers") {
  try {
    const presign = await api<{ upload: PresignResult }>("/uploads/presign", {
      method: "POST",
      body: JSON.stringify({ contentType, folder }),
    });

    if (Platform.OS === "web") {
      const blob = await (await fetch(uri)).blob();
      const response = await fetch(presign.upload.uploadUrl, {
        method: "PUT",
        headers: presign.upload.headers,
        body: blob,
      });
      if (!response.ok) throw new Error(`Upload failed (${response.status})`);
    } else {
      const result = await FileSystem.uploadAsync(presign.upload.uploadUrl, uri, {
        httpMethod: "PUT",
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: presign.upload.headers,
      });
      if (result.status < 200 || result.status >= 300) {
        throw new Error(`Upload failed (${result.status})`);
      }
    }

    return presign.upload;
  } finally {
    if (Platform.OS === "web" && uri.startsWith("blob:")) {
      URL.revokeObjectURL(uri);
    }
  }
}

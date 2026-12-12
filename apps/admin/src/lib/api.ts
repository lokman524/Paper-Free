import type { ApiUser, AuthResponse, PresignResult } from "@paper-free/shared";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/v1";

const ACCESS_KEY = "pf_admin_access";
const REFRESH_KEY = "pf_admin_refresh";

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

export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS_KEY);
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY);
  },
  set(access: string, refresh: string) {
    localStorage.setItem(ACCESS_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

let refreshing: Promise<boolean> | null = null;

async function refreshTokens() {
  const refreshToken = tokens.refresh;
  if (!refreshToken) return false;
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok) {
    tokens.clear();
    return false;
  }
  const data = (await response.json()) as AuthResponse;
  tokens.set(data.accessToken, data.refreshToken);
  return true;
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (tokens.access) headers.set("Authorization", `Bearer ${tokens.access}`);

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (response.status === 401 && retry) {
    refreshing ??= refreshTokens().finally(() => {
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

export async function login(email: string, password: string) {
  const data = await api<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  tokens.set(data.accessToken, data.refreshToken);
  return data.user;
}

export async function logout() {
  const refreshToken = tokens.refresh;
  if (refreshToken) {
    await api("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    }).catch(() => undefined);
  }
  tokens.clear();
}

export async function fetchMe() {
  const data = await api<{ user: ApiUser }>("/me");
  return data.user;
}

export async function uploadImage(file: File, folder: "questions" | "answers" | "schemes") {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Images must be smaller than 10 MB.");
  }
  const presign = await api<{ upload: PresignResult }>("/uploads/presign", {
    method: "POST",
    body: JSON.stringify({ contentType: file.type, folder }),
  });
  const response = await fetch(presign.upload.uploadUrl, {
    method: "PUT",
    headers: presign.upload.headers,
    body: file,
  });
  if (!response.ok) throw new Error("Upload failed");
  return presign.upload;
}

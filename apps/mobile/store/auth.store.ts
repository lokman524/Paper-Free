import { create } from "zustand";
import type { ApiUser, Language } from "@paper-free/shared";
import i18n from "@/lib/i18n";
import { authApi, clearTokens, hydrateTokens, setUnauthorizedHandler } from "@/lib/api";

type AuthStatus = "loading" | "unauthenticated" | "guest" | "authenticated";

interface AuthState {
  user: ApiUser | null;
  status: AuthStatus;
  language: Language;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<ApiUser>;
  register: (input: { email: string; password: string; name: string; classCode?: string }) => Promise<ApiUser>;
  continueAsGuest: () => Promise<ApiUser>;
  upgradeGuest: (input: { email: string; password: string; name: string; classCode?: string }) => Promise<ApiUser>;
  logout: () => Promise<void>;
  setLanguage: (language: Language) => void;
  refreshUser: () => Promise<void>;
}

function applyUser(user: ApiUser | null): { user: ApiUser | null; status: AuthStatus; language?: Language } {
  if (!user) return { user: null, status: "unauthenticated" };
  return {
    user,
    status: user.isGuest ? "guest" : "authenticated",
    language: user.preferredLanguage ?? "EN",
  };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: "loading",
  language: "EN",

  bootstrap: async () => {
    const hasTokens = await hydrateTokens();
    if (!hasTokens) {
      set({ user: null, status: "unauthenticated" });
      return;
    }
    try {
      const user = await authApi.me();
      set(applyUser(user));
    } catch {
      set({ user: null, status: "unauthenticated" });
    }
  },

  login: async (email, password) => {
    const data = await authApi.login(email.trim(), password);
    set(applyUser(data.user));
    return data.user;
  },

  register: async (input) => {
    const data = await authApi.register(input);
    set(applyUser(data.user));
    return data.user;
  },

  continueAsGuest: async () => {
    const data = await authApi.guest();
    set(applyUser(data.user));
    return data.user;
  },

  upgradeGuest: async (input) => {
    const data = await authApi.upgradeGuest(input);
    set(applyUser(data.user));
    return data.user;
  },

  logout: async () => {
    await authApi.logout();
    set({ user: null, status: "unauthenticated" });
  },

  setLanguage: (language) => {
    set({ language });
    void i18n.changeLanguage(language === "ZH_HK" ? "zh-HK" : "en");
    if (get().status === "authenticated" || get().status === "guest") {
      void import("@/lib/api").then(({ api }) =>
        api("/me", { method: "PATCH", body: JSON.stringify({ preferredLanguage: language }) }).catch(() => undefined)
      );
    }
  },

  refreshUser: async () => {
    try {
      const user = await authApi.me();
      set(applyUser(user));
    } catch {
      set({ user: null, status: "unauthenticated" });
    }
  },
}));

setUnauthorizedHandler(() => {
  void clearTokens();
  useAuthStore.setState({ user: null, status: "unauthenticated" });
});

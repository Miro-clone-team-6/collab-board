"use client";

import type { LoginRequest, RegisterRequest } from "@packages/contracts";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { fetchCurrentUser, setStoredUser, type User } from "@/entities/user";
import { clearAccessToken } from "@/shared/api/access-token";
import { refreshSession } from "@/shared/api/refresh-session";

import { type AuthSubmitResult, submitLogin, submitRegister } from "../model/submit-auth";

type Status = "unknown" | "authenticated" | "anonymous";

type AuthContextValue = {
  status: Status;
  user: User | null;
  login: (body: LoginRequest) => Promise<AuthSubmitResult>;
  register: (body: RegisterRequest) => Promise<AuthSubmitResult>;
  logout: () => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("unknown");
  const [user, setUser] = useState<User | null>(null);

  const applyUser = useCallback((next: User | null) => {
    setStoredUser(next);
    setUser(next);
    setStatus(next ? "authenticated" : "anonymous");
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const refreshed = await refreshSession();
        if (cancelled) return;
        if (!refreshed) {
          applyUser(null);
          return;
        }

        const current = await fetchCurrentUser();
        if (cancelled) return;
        if (!current) clearAccessToken();
        applyUser(current);
      } catch {
        if (cancelled) return;
        clearAccessToken();
        applyUser(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applyUser]);

  const login = useCallback(
    async (body: LoginRequest) => {
      const result = await submitLogin(body);
      if (!result.ok) return result;

      const current = await fetchCurrentUser();
      if (!current) {
        clearAccessToken();
        applyUser(null);
        return {
          ok: false as const,
          error: { form: "Вход выполнен, но профиль не загрузился.", fields: {} },
        };
      }

      applyUser(current);
      return { ok: true as const };
    },
    [applyUser],
  );

  const register = useCallback(
    async (body: RegisterRequest) => {
      const result = await submitRegister(body);
      if (!result.ok) return result;

      const current = await fetchCurrentUser();
      if (!current) {
        clearAccessToken();
        applyUser(null);
        return {
          ok: false as const,
          error: { form: "Аккаунт создан, но профиль не загрузился.", fields: {} },
        };
      }

      applyUser(current);
      return { ok: true as const };
    },
    [applyUser],
  );

  const logout = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "include",
      });
      // 401: куки уже нет, локальную сессию тоже закрываем.
      if (!response.ok && response.status !== 401) return false;
    } catch {
      return false;
    }

    clearAccessToken();
    applyUser(null);
    return true;
  }, [applyUser]);

  const value = useMemo(
    () => ({ status, user, login, register, logout }),
    [status, user, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used within AuthProvider");
  return value;
}

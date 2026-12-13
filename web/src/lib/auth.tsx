import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api, login as apiLogin } from "./api";

type User = { id: string; email: string; name: string; role: string };

type AuthContextValue = {
  token: string | null;
  user: User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("pff_token"));
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    api.me(token).then(setUser).catch(() => {
      localStorage.removeItem("pff_token");
      setToken(null);
    });
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      login: async (username, password) => {
        const res = await apiLogin(username, password);
        localStorage.setItem("pff_token", res.access_token);
        setToken(res.access_token);
      },
      logout: () => {
        localStorage.removeItem("pff_token");
        setToken(null);
        setUser(null);
      },
    }),
    [token, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside provider");
  return ctx;
}

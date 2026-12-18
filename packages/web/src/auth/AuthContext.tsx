import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../api';

interface AuthUser {
  id: string;
  username: string;
  customEmail: string;
  role: string;
}
interface AuthState {
  user: AuthUser | null;
  token: string | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string, ref?: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState>(null as any);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [{ token, user }, setSession] = useState<Pick<AuthState, "token" | "user">>(() => {
    const token = localStorage.getItem('guardmail_token');
    const raw = localStorage.getItem('guardmail_user');
    if (token && raw) {
      try {
        const user = JSON.parse(raw);
        if (['id', 'username', 'customEmail', 'role'].every(key => typeof user?.[key] === 'string')) {
          return { token, user: user as AuthUser };
        }
      } catch {
        // The persistence effect below clears malformed or incomplete sessions.
      }
    }
    return { token: null, user: null };
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (token) localStorage.setItem('guardmail_token', token);
    else localStorage.removeItem('guardmail_token');
    if (user) localStorage.setItem('guardmail_user', JSON.stringify(user));
    else localStorage.removeItem('guardmail_user');
    setReady(true);
  }, [token, user]);

  // Child checkout effects can run before the provider's persistence effect.
  // Store credentials before updating state so the API client sees the new JWT.
  const login = async (username: string, password: string) => {
    const res = await api.login({ username, password });
    const u: AuthUser = { id: res.user.id, username: res.user.username, customEmail: res.user.customEmail, role: res.user.role };
    localStorage.setItem('guardmail_token', res.token);
    localStorage.setItem('guardmail_user', JSON.stringify(u));
    setSession({ token: res.token, user: u });
  };

  const register = async (username: string, email: string, password: string, ref?: string) => {
    const res = await api.register({ username, email, password, ref });
    const u: AuthUser = { id: res.user.id, username: res.user.username, customEmail: res.customEmail, role: res.user.role };
    localStorage.setItem('guardmail_token', res.token);
    localStorage.setItem('guardmail_user', JSON.stringify(u));
    setSession({ token: res.token, user: u });
  };

  const logout = () => {
    localStorage.removeItem('guardmail_token');
    localStorage.removeItem('guardmail_user');
    setSession({ token: null, user: null });
  };

  return <AuthContext.Provider value={{ user, token, ready, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

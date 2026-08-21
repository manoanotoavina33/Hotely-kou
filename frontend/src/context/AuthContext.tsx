import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { api } from '../api/client';
import { Utilisateur } from '../types';

interface AuthContextValue {
  user: Utilisateur | null;
  login: (nom_utilisateur: string, mot_de_passe: string) => Promise<void>;
  logout: () => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Utilisateur | null>(() => {
    try {
      const raw = localStorage.getItem('hotel_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  const login = useCallback(async (nom_utilisateur: string, mot_de_passe: string) => {
    setLoading(true);
    try {
      const data = await api.post<{ token: string; user: Utilisateur }>('/auth/login', {
        nom_utilisateur,
        mot_de_passe,
      });
      localStorage.setItem('hotel_token', data.token);
      localStorage.setItem('hotel_user', JSON.stringify(data.user));
      setUser(data.user);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    api.post('/auth/logout').catch(() => {});
    localStorage.removeItem('hotel_token');
    localStorage.removeItem('hotel_user');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}

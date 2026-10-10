import React, { createContext, useContext, useState, useCallback } from 'react';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const login = useCallback(async (username, password) => {
    const r = await window.api.auth.login(username, password);
    if (r.success) {
      setUser(r.user);
      // Caisse reliée : le caissier connecté s'affiche en direct sur le Poste principal.
      window.api.station.setCurrentUser(r.user.username).catch(() => {});
    }
    return r;
  }, []);
  const logout = useCallback(() => {
    if (user) window.api.activity.session('logout', user.username).catch(() => {});
    setUser(null);
    window.api.station.setCurrentUser(null).catch(() => {});
  }, [user]);
  const isSuperAdmin = user?.role === 'superadmin';
  const isAdmin = user?.role === 'admin' || isSuperAdmin;
  const isUser = user?.role === 'user';

  return (
    <AuthContext.Provider value={{ user, login, logout, isSuperAdmin, isAdmin, isUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être dans AuthProvider');
  return ctx;
}

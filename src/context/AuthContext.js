import { createContext, useContext, useEffect, useState } from "react";
import api, { setAuthToken } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Nothing is remembered between page loads → always start logged out
  useEffect(() => {
    localStorage.removeItem("token");
    sessionStorage.removeItem("token");
    setLoading(false);
  }, []);

  // credentials = { userType, method, identifier, password }
  async function login(credentials) {
    const res = await api.post("/auth/login", credentials);
    setAuthToken(res.data.token); // kept in memory only
    setUser(res.data.user);
    return res.data.user;
  }

  // data = { fullName, fatherName, motherName, phone, personalEmail, password, secretCode }
  async function register(data) {
    const res = await api.post("/auth/register", data);
    setAuthToken(res.data.token); // logged in straight away
    setUser(res.data.user);
    return res.data.user;
  }

  function logout() {
    setAuthToken(null);
    setUser(null);
  }

  // Called when the user clicks "Got it" on the welcome popup
  async function markPidSeen() {
    await api.patch("/auth/pid-seen");
    setUser((u) => ({ ...u, pidSeen: true }));
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, markPidSeen }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
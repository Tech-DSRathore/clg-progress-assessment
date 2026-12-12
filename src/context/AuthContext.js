import { createContext, useContext, useEffect, useState } from "react";
import api from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On page load: if a token is saved, ask the server who we are
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => localStorage.removeItem("token"))
      .finally(() => setLoading(false));
  }, []);

  // credentials = { userType, method, identifier, password }
  async function login(credentials) {
    const res = await api.post("/auth/login", credentials);
    localStorage.setItem("token", res.data.token);
    setUser(res.data.user);
    return res.data.user;
  }

  // data = { fullName, fatherName, motherName, phone, personalEmail, password, secretCode }
  async function register(data) {
    const res = await api.post("/auth/register", data);
    localStorage.setItem("token", res.data.token); // logged in straight away
    setUser(res.data.user);
    return res.data.user;
  }

  function logout() {
    localStorage.removeItem("token");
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
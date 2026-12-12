import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const TYPES = [
  { key: "student", label: "Student" },
  { key: "teacher", label: "Teacher" },
  { key: "parent", label: "Parent" },
];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [userType, setUserType] = useState("student");
  const [method, setMethod] = useState("id");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  function changeMethod(m) {
    setMethod(m);
    setIdentifier("");
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login({ userType, method, identifier, password });
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>College Progress</h1>
        <p className="muted">Log in to continue</p>

        <div className="tabs">
          {TYPES.map((t) => (
            <button
              type="button"
              key={t.key}
              className={userType === t.key ? "tab active" : "tab"}
              onClick={() => { setUserType(t.key); setError(""); }}
            >
              {t.label}
            </button>
          ))}
        </div>
        {userType === "teacher" && (
          <p className="muted note">Faculty, HOD and Admin log in here</p>
        )}

        <div className="radio-row">
          <label>
            <input type="radio" checked={method === "id"} onChange={() => changeMethod("id")} />
            Login by PID
          </label>
          <label>
            <input type="radio" checked={method === "email"} onChange={() => changeMethod("email")} />
            Login by College Email
          </label>
        </div>

        <label>{method === "id" ? "PID" : "College email"}</label>
        <input
          type={method === "email" ? "email" : "text"}
          inputMode={method === "id" ? "numeric" : undefined}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder={method === "id" ? "Enter your PID (e.g. 260001)" : "yourname@test.com"}
          required
        />

        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

        {error && <p className="error">{error}</p>}
        <button disabled={busy}>{busy ? "Logging in..." : "Login"}</button>

        <p className="muted note">
          Your PID and college email are shown after sign up and on your Profile page.
        </p>

        <div className="auth-switch">
          New student or teacher? <Link to="/signup">Sign up with your secret code</Link>
        </div>
      </form>
    </div>
  );
}
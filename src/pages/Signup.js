import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const EMPTY = {
  fullName: "",
  fatherName: "",
  motherName: "",
  phone: "",
  personalEmail: "",
  password: "",
  confirmPassword: "",
  secretCode: "",
};

export default function Signup() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (form.password !== form.confirmPassword) {
      return setError("Passwords do not match");
    }

    setBusy(true);
    try {
      const { confirmPassword, ...data } = form; // don't send confirmPassword
      await register(data);
      navigate("/"); // the welcome popup shows the new PID + college email
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card wide" onSubmit={handleSubmit}>
        <h1>Create your account</h1>
        <p className="muted">For college students and teachers. You need the secret code given by the college.</p>

        <label>Full name</label>
        <input value={form.fullName} onChange={update("fullName")} required />

        <div className="two-col">
          <div>
            <label>Father's name</label>
            <input value={form.fatherName} onChange={update("fatherName")} required />
          </div>
          <div>
            <label>Mother's name</label>
            <input value={form.motherName} onChange={update("motherName")} required />
          </div>
        </div>

        <div className="two-col">
          <div>
            <label>Phone number</label>
            <input inputMode="numeric" maxLength={10} pattern="\d{10}" title="10 digits"
                   value={form.phone} onChange={update("phone")} required />
          </div>
          <div>
            <label>Personal email</label>
            <input type="email" value={form.personalEmail} onChange={update("personalEmail")}
                   placeholder="you@gmail.com" required />
          </div>
        </div>

        <div className="two-col">
          <div>
            <label>Password</label>
            <input type="password" minLength={6} value={form.password} onChange={update("password")} required />
          </div>
          <div>
            <label>Confirm password</label>
            <input type="password" minLength={6} value={form.confirmPassword}
                   onChange={update("confirmPassword")} required />
          </div>
        </div>

        <label>Secret code</label>
        <input inputMode="numeric" maxLength={4} value={form.secretCode}
               onChange={update("secretCode")} placeholder="Code from the college" required />
        <p className="muted note">Each code works only once.</p>

        {error && <p className="error">{error}</p>}
        <button disabled={busy}>{busy ? "Creating account..." : "Sign up"}</button>

        <p className="muted">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </div>
  );
}
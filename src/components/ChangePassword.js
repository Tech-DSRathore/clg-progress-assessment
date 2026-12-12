import { useState } from "react";
import api from "../api";

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" };

export default function ChangePassword() {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (form.newPassword !== form.confirmPassword) {
      return setError("New passwords do not match");
    }

    setBusy(true);
    try {
      const res = await api.patch("/auth/change-password", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setSuccess(res.data.message);
      setForm(EMPTY); // clear the fields
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form section-gap" onSubmit={handleSubmit}>
      <h2 className="card-title">Change password</h2>

      <label>Current password</label>
      <input type="password" value={form.currentPassword} onChange={update("currentPassword")} required />

      <label>New password (min 6 characters)</label>
      <input type="password" minLength={6} value={form.newPassword} onChange={update("newPassword")} required />

      <label>Confirm new password</label>
      <input type="password" minLength={6} value={form.confirmPassword} onChange={update("confirmPassword")} required />

      {error && <p className="error">{error}</p>}
      {success && <p className="success">{success}</p>}
      <button disabled={busy}>{busy ? "Saving..." : "Change password"}</button>
    </form>
  );
}
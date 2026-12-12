import { useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";

const EMPTY = { department: "", experienceYears: "", statement: "" };

export default function ApplyHod() {
  const dialog = useDialog();
  const [departments, setDepartments] = useState([]);
  const [apps, setApps] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api.get("/departments").then((res) => setDepartments(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    api
      .get("/hod-applications/mine")
      .then((res) => setApps(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [reload]);

  const hasPending = apps.some((a) => a.status === "pending");
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const dept = departments.find((d) => d._id === form.department);
    const ok = await dialog.confirm({
      type: "info",
      title: "Submit application?",
      message: `Apply to become HOD of ${dept?.code} - ${dept?.name}? You can't edit it after submitting.`,
      confirmText: "Submit",
    });
    if (!ok) return;

    setBusy(true);
    try {
      await api.post("/hod-applications", form);
      setForm(EMPTY);
      setReload((n) => n + 1);
      await dialog.alert({
        type: "success",
        title: "Application submitted",
        message: "The admin will review your application.",
      });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1>Apply for HOD</h1>

      {hasPending ? (
        <div className="card">
          <p>You have a <b>pending</b> application. Please wait for the admin's decision.</p>
        </div>
      ) : (
        <form className="card form" onSubmit={handleSubmit}>
          <label>Department</label>
          <select value={form.department} onChange={update("department")} required>
            <option value="">-- select department --</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.code} - {d.name} {d.hod ? `(current HOD: ${d.hod.name})` : "(no HOD yet)"}
              </option>
            ))}
          </select>

          <label>Years of teaching experience</label>
          <input type="number" min="0" value={form.experienceYears}
                 onChange={update("experienceYears")} required />

          <label>Your work and why you should be HOD</label>
          <textarea rows="5" value={form.statement} onChange={update("statement")} required
                    placeholder="Subjects taught, results, research, events organised, responsibilities handled..." />

          {error && <p className="error">{error}</p>}
          <button disabled={busy}>{busy ? "Submitting..." : "Submit application"}</button>
        </form>
      )}

      <h2>My applications</h2>
      <table>
        <thead>
          <tr><th>Department</th><th>Applied on</th><th>Status</th><th>Admin remark</th></tr>
        </thead>
        <tbody>
          {apps.map((a) => (
            <tr key={a._id}>
              <td>{a.department?.code} - {a.department?.name}</td>
              <td>{new Date(a.createdAt).toLocaleDateString("en-IN")}</td>
              <td><span className={`status ${a.status}`}>{a.status}</span></td>
              <td>{a.adminRemark || "-"}</td>
            </tr>
          ))}
          {apps.length === 0 && (
            <tr><td colSpan="4" className="muted">No applications yet</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
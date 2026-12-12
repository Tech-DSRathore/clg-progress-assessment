 import { useEffect, useState } from "react";
import api from "../../api";

const ROLE_OPTIONS = [
  { value: "student", label: "Student" },
  { value: "faculty", label: "Faculty" },
  { value: "parent", label: "Parent" },
  { value: "admin", label: "Admin" },
];

const EMPTY = {
  role: "student",
  name: "",
  email: "",
  password: "",
  department: "",
  childIds: "",
  admissionYear: String(new Date().getFullYear()),
};

export default function AddUser() {
  const [form, setForm] = useState(EMPTY);
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  // Load departments for the dropdown
  useEffect(() => {
    api.get("/departments").then((res) => setDepartments(res.data)).catch(() => {});
  }, []);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const body = {
        ...form,
        department: form.department || null,
        childIds: form.role === "parent" ? form.childIds.split(",") : [],
      };
      const res = await api.post("/admin/users", body);
      setSuccess(`${res.data.message}. PID: ${res.data.loginId} — share this with the user.`);
      // Clear the form but keep role and year, so adding many students is quick
      setForm({ ...EMPTY, role: form.role, admissionYear: form.admissionYear });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  const needsDepartment = form.role === "student" || form.role === "faculty";

  return (
    <div>
      <h1>Add User</h1>

      <form className="card form" onSubmit={handleSubmit}>
        <label>Role</label>
        <select value={form.role} onChange={update("role")}>
          {ROLE_OPTIONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>

        <label>Full name</label>
        <input value={form.name} onChange={update("name")} required />

        <label>Email (Gmail)</label>
        <input type="email" value={form.email} onChange={update("email")} required />

        <label>Initial password (min 6 characters)</label>
        <input type="text" minLength={6} value={form.password} onChange={update("password")} required />

        {needsDepartment && (
          <>
            <label>Department</label>
            <select value={form.department} onChange={update("department")}>
              <option value="">-- select --</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.code} - {d.name}</option>
              ))}
            </select>
          </>
        )}

        {form.role === "student" && (
          <>
            <label>Admission year</label>
            <input type="number" min="2000" max={new Date().getFullYear() + 1}
                   value={form.admissionYear} onChange={update("admissionYear")} required />
            <p className="muted note">PID starts with the last 2 digits, e.g. 2024 → 24xxxx</p>
          </>
        )}

        {form.role === "parent" && (
          <>
            <label>Child's PID(s)</label>
            <input value={form.childIds} onChange={update("childIds")}
                   placeholder="e.g. 240001, 240002" required />
            <p className="muted note">Separate with commas for more than one child. Create the student first.</p>
          </>
        )}

        <p className="muted note">The PID is generated automatically.</p>

        {error && <p className="error">{error}</p>}
        {success && <p className="success">{success}</p>}
        <button disabled={busy}>{busy ? "Creating..." : "Create account"}</button>
      </form>
    </div>
  );
}
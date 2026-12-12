import { useEffect, useState } from "react";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";
import { useDialog } from "../../context/DialogContext";

const ROLES = ["student", "faculty", "hod", "admin", "parent"];

// One table row with its own edit state
function UserRow({ u, departments, isMe, onSaved }) {
  const dialog = useDialog();
  const [role, setRole] = useState(u.role);
  const [department, setDepartment] = useState(u.department?._id || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const changed = role !== u.role || department !== (u.department?._id || "");

  async function save() {
    const deptName = departments.find((d) => d._id === department)?.code || "no department";
    const ok = await dialog.confirm({
      type: role === "admin" ? "danger" : "warning", // making someone admin = red warning
      title: role === "admin" ? "Give ADMIN access?" : "Update user?",
      message:
        role !== u.role
          ? `Change ${u.name}'s role from ${u.role} to ${role} (${deptName})?`
          : `Move ${u.name} to ${deptName}?`,
      confirmText: "Update",
    });
    if (!ok) return;

    setSaving(true);
    setError("");
    try {
      await api.patch(`/admin/users/${u._id}`, { role, department: department || null });
      onSaved();
      await dialog.alert({ type: "success", message: `${u.name} updated successfully` });
    } catch (err) {
      setError(err.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr>
      <td><b>{u.loginId}</b></td>
      <td>
        {u.name} {isMe && <span className="muted">(you)</span>}
      </td>
      <td>{u.email}</td>
      <td>
        <select value={role} onChange={(e) => setRole(e.target.value)} disabled={isMe}>
          {ROLES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </td>
      <td>
        <select value={department} onChange={(e) => setDepartment(e.target.value)}>
          <option value="">— none —</option>
          {departments.map((d) => (
            <option key={d._id} value={d._id}>{d.code} - {d.name}</option>
          ))}
        </select>
      </td>
      <td>
        {changed && (
          <button className="small" onClick={save} disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        )}
        {error && <div className="error">{error}</div>}
      </td>
    </tr>
  );
}

export default function Users() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [filters, setFilters] = useState({ role: "", search: "" });
  const [searchText, setSearchText] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api.get("/departments").then((res) => setDepartments(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const params = {};
    if (filters.role) params.role = filters.role;
    if (filters.search) params.search = filters.search;
    api
      .get("/admin/users", { params })
      .then((res) => {
        setUsers(res.data);
        setError("");
      })
      .catch((err) => setError(err.response?.data?.message || "Could not load users"));
  }, [filters, reload]);

  return (
    <div>
      <h1>Users & Roles</h1>

      <div className="card form-row">
        <select value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })}>
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <input placeholder="Search name, email or PID" value={searchText}
               onChange={(e) => setSearchText(e.target.value)} />
        <button className="small" onClick={() => setFilters({ ...filters, search: searchText })}>
          Search
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      <table>
        <thead>
          <tr><th>PID</th><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th></th></tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <UserRow
              key={u._id + u.role + (u.department?._id || "")}
              u={u}
              departments={departments}
              isMe={u._id === me.id}
              onSaved={() => setReload((n) => n + 1)}
            />
          ))}
          {users.length === 0 && (
            <tr><td colSpan="6" className="muted">No users found</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
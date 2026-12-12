import { useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";

export default function Departments() {
  const dialog = useDialog();
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({ name: "", code: "" });
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api
      .get("/departments")
      .then((res) => setDepartments(res.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load departments"));
  }, [reload]);

  async function handleAdd(e) {
    e.preventDefault();
    setError("");
    try {
      await api.post("/departments", form);
      const added = form.name;
      setForm({ name: "", code: "" });
      setReload((n) => n + 1);
      await dialog.alert({ type: "success", message: `${added} added successfully` });
    } catch (err) {
      setError(err.response?.data?.message || "Could not add department");
    }
  }

  async function handleDelete(d) {
    const ok = await dialog.confirm({
      title: "Delete department?",
      message: `${d.name} (${d.code}) will be permanently deleted.`,
      confirmText: "Delete",
    });
    if (!ok) return;

    setError("");
    try {
      await api.delete(`/departments/${d._id}`);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete");
    }
  }

  return (
    <div>
      <h1>Departments</h1>

      <form className="card form-row" onSubmit={handleAdd}>
        <input placeholder="Department name (e.g. Computer Engineering)" value={form.name}
               onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input placeholder="Code (e.g. COMP)" value={form.code}
               onChange={(e) => setForm({ ...form, code: e.target.value })} required />
        <button className="small">Add</button>
      </form>

      {error && <p className="error">{error}</p>}

      <table>
        <thead>
          <tr><th>Code</th><th>Name</th><th>HOD</th><th></th></tr>
        </thead>
        <tbody>
          {departments.map((d) => (
            <tr key={d._id}>
              <td><b>{d.code}</b></td>
              <td>{d.name}</td>
              <td>{d.hod ? d.hod.name : <span className="muted">Not assigned</span>}</td>
              <td><button className="small danger" onClick={() => handleDelete(d)}>Delete</button></td>
            </tr>
          ))}
          {departments.length === 0 && (
            <tr><td colSpan="4" className="muted">No departments yet. Add one above.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
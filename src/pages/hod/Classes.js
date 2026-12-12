import { useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";

// Dec 2026 → "2026-27"; Mar 2027 → still "2026-27" (the year starts in June)
function currentAcademicYear() {
  const now = new Date();
  const start = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

const EMPTY = { semester: "1", division: "", academicYear: currentAcademicYear(), capacity: "60" };

// One row with its own "edit capacity" box
function ClassRow({ c, onChanged, onError }) {
  const dialog = useDialog();
  const [capacity, setCapacity] = useState(String(c.capacity));
  const changed = Number(capacity) !== c.capacity;
  const percent = Math.min(100, Math.round((c.studentCount / c.capacity) * 100));

  async function saveCapacity() {
    const ok = await dialog.confirm({
      type: "warning",
      title: "Update capacity?",
      message: `Change Sem ${c.semester} - ${c.division} capacity from ${c.capacity} to ${capacity}?`,
      confirmText: "Update",
    });
    if (!ok) return;

    try {
      await api.patch(`/classes/${c._id}`, { capacity: Number(capacity) });
      onChanged();
      await dialog.alert({ type: "success", message: "Capacity updated successfully" });
    } catch (err) {
      onError(err.response?.data?.message || err.message);
    }
  }

  async function remove() {
    const ok = await dialog.confirm({
      title: "Delete class?",
      message: `Sem ${c.semester} - ${c.division} (${c.academicYear}) will be deleted.`,
      confirmText: "Delete",
    });
    if (!ok) return;

    try {
      await api.delete(`/classes/${c._id}`);
      onChanged();
    } catch (err) {
      onError(err.response?.data?.message || err.message);
    }
  }

  return (
    <tr>
      <td><b>Sem {c.semester} - {c.division}</b></td>
      <td>{c.academicYear}</td>
      <td style={{ minWidth: 160 }}>
        {c.studentCount} / {c.capacity}
        <div className="bar"><div className="bar-fill" style={{ width: `${percent}%` }} /></div>
      </td>
      <td>
        <div className="form-row">
          <input type="number" min="1" max="200" value={capacity}
                 onChange={(e) => setCapacity(e.target.value)} style={{ maxWidth: 90, minWidth: 0 }} />
          {changed && <button className="small" onClick={saveCapacity}>Save</button>}
        </div>
      </td>
      <td><button className="small danger" onClick={remove}>Delete</button></td>
    </tr>
  );
}

export default function Classes() {
  const dialog = useDialog();
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api
      .get("/classes")
      .then((res) => setClasses(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [reload]);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    try {
      await api.post("/classes", form);
      const name = `Sem ${form.semester} - ${form.division.toUpperCase()}`;
      setForm({ ...EMPTY, academicYear: form.academicYear });
      setReload((n) => n + 1);
      await dialog.alert({ type: "success", message: `Class ${name} created` });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  return (
    <div>
      <h1>Classes</h1>

      <form className="card form-row" onSubmit={handleCreate}>
        <select value={form.semester} onChange={update("semester")}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
            <option key={s} value={s}>Semester {s}</option>
          ))}
        </select>
        <input placeholder="Division (A, B...)" value={form.division} onChange={update("division")}
               maxLength={3} required style={{ maxWidth: 140, minWidth: 0 }} />
        <input placeholder="Academic year" value={form.academicYear} onChange={update("academicYear")}
               required style={{ maxWidth: 130, minWidth: 0 }} />
        <input type="number" min="1" max="200" placeholder="Capacity" value={form.capacity}
               onChange={update("capacity")} required style={{ maxWidth: 110, minWidth: 0 }} />
        <button className="small">Create class</button>
      </form>

      {error && <p className="error">{error}</p>}

      <table>
        <thead>
          <tr><th>Class</th><th>Year</th><th>Students</th><th>Capacity</th><th></th></tr>
        </thead>
        <tbody>
          {classes.map((c) => (
            <ClassRow
              key={c._id + c.capacity}
              c={c}
              onChanged={() => { setError(""); setReload((n) => n + 1); }}
              onError={setError}
            />
          ))}
          {classes.length === 0 && (
            <tr><td colSpan="5" className="muted">No classes yet. Create one above.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
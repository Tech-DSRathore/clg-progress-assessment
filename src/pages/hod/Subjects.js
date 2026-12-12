import { useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";

const EMPTY = { semester: "1", code: "", name: "", credits: "3" };

export default function Subjects() {
  const dialog = useDialog();
  const [subjects, setSubjects] = useState([]);
  const [semFilter, setSemFilter] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [selectedId, setSelectedId] = useState(null);
  const [moduleForm, setModuleForm] = useState({ title: "", description: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api
      .get("/subjects", { params: semFilter ? { semester: semFilter } : {} })
      .then((res) => setSubjects(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [semFilter, reload]);

  const selected = subjects.find((s) => s._id === selectedId);

  // Put the updated subject (returned by the server) back into the list
  const replace = (updated) =>
    setSubjects((list) => list.map((s) => (s._id === updated._id ? updated : s)));

  // Runs an API call and shows errors in one place
  async function act(fn, okMessage) {
    setError("");
    setMessage("");
    try {
      const res = await fn();
      if (okMessage) setMessage(okMessage);
      return res;
    } catch (err) {
      setError(err.response?.data?.message || err.message);
      return null;
    }
  }

  async function createSubject(e) {
    e.preventDefault();
    const res = await act(() => api.post("/subjects", form), `${form.code.toUpperCase()} added`);
    if (res) {
      setForm({ ...EMPTY, semester: form.semester });
      setSelectedId(res.data._id);
      setReload((n) => n + 1);
    }
  }

  async function deleteSubject(s) {
    const ok = await dialog.confirm({
      title: "Delete subject?",
      message: `${s.code} - ${s.name} and all its modules will be deleted.`,
      confirmText: "Delete",
    });
    if (!ok) return;

    const res = await act(() => api.delete(`/subjects/${s._id}`), `${s.code} deleted`);
    if (res) {
      if (selectedId === s._id) setSelectedId(null);
      setReload((n) => n + 1);
    }
  }

  async function addModule(e) {
    e.preventDefault();
    const res = await act(() => api.post(`/subjects/${selected._id}/modules`, moduleForm));
    if (res) {
      replace(res.data);
      setModuleForm({ title: "", description: "" });
    }
  }

  async function editModule(m) {
    const title = await dialog.prompt({
      title: `Edit Module ${m.number}`,
      message: "Module title",
      defaultValue: m.title,
      required: true,
      confirmText: "Next",
    });
    if (title === null) return;

    const description = await dialog.prompt({
      title: `Edit Module ${m.number}`,
      message: "Description (optional)",
      defaultValue: m.description,
      confirmText: "Save",
    });
    if (description === null) return;

    const res = await act(() =>
      api.patch(`/subjects/${selected._id}/modules/${m._id}`, { title, description })
    );
    if (res) {
      replace(res.data);
      await dialog.alert({ type: "success", message: `Module ${m.number} updated successfully` });
    }
  }

  async function deleteModule(m) {
    const ok = await dialog.confirm({
      title: "Delete module?",
      message: `Module ${m.number}: ${m.title} will be deleted.`,
      confirmText: "Delete",
    });
    if (!ok) return;

    const res = await act(() => api.delete(`/subjects/${selected._id}/modules/${m._id}`));
    if (res) replace(res.data);
  }

  return (
    <div>
      <h1>Subjects & Modules</h1>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}

      <div className="split">
        {/* LEFT: add + list subjects */}
        <div className="card">
          <h2 className="card-title">Add subject</h2>
          <form className="form" onSubmit={createSubject}>
            <div className="two-col">
              <div>
                <label>Semester</label>
                <select value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Semester {s}</option>)}
                </select>
              </div>
              <div>
                <label>Credits</label>
                <input type="number" min="0" max="10" value={form.credits}
                       onChange={(e) => setForm({ ...form, credits: e.target.value })} />
              </div>
            </div>
            <label>Subject code</label>
            <input placeholder="e.g. CSC501" value={form.code}
                   onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            <label>Subject name</label>
            <input placeholder="e.g. Theory of Computer Science" value={form.name}
                   onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <button>Add subject</button>
          </form>

          <div className="form-row section-gap">
            <select value={semFilter} onChange={(e) => setSemFilter(e.target.value)}>
              <option value="">All semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Semester {s}</option>)}
            </select>
            <span className="muted">{subjects.length} subject(s)</span>
          </div>

          {subjects.map((s) => (
            <div key={s._id}
                 className={`list-row subject-row ${s._id === selectedId ? "active" : ""}`}
                 onClick={() => setSelectedId(s._id)}>
              <span>
                <b className="mono">{s.code}</b> {s.name}
                <div className="muted note">Sem {s.semester} · {s.credits} credits · {s.modules.length} modules</div>
              </span>
              <button className="small danger"
                      onClick={(e) => { e.stopPropagation(); deleteSubject(s); }}>
                Delete
              </button>
            </div>
          ))}
          {subjects.length === 0 && <p className="muted">No subjects yet.</p>}
        </div>

        {/* RIGHT: modules of the selected subject */}
        <div className="card">
          {!selected ? (
            <p className="muted">Click a subject on the left to manage its modules.</p>
          ) : (
            <>
              <h2 className="card-title">{selected.code} — {selected.name}</h2>
              <p className="muted note">Semester {selected.semester} · {selected.credits} credits</p>

              {selected.modules.length === 0 && <p className="muted">No modules yet.</p>}
              {selected.modules.map((m) => (
                <div key={m._id} className="list-row">
                  <span>
                    <b>Module {m.number}:</b> {m.title}
                    {m.description && <div className="muted note">{m.description}</div>}
                  </span>
                  <span className="form-row">
                    <button className="small" onClick={() => editModule(m)}>Edit</button>
                    <button className="small danger" onClick={() => deleteModule(m)}>Delete</button>
                  </span>
                </div>
              ))}

              <form className="form section-gap" onSubmit={addModule}>
                <label>New module title</label>
                <input placeholder="e.g. Finite Automata" value={moduleForm.title}
                       onChange={(e) => setModuleForm({ ...moduleForm, title: e.target.value })} required />
                <label>Description (optional)</label>
                <textarea rows="2" value={moduleForm.description}
                          onChange={(e) => setModuleForm({ ...moduleForm, description: e.target.value })} />
                <button>Add module {selected.modules.length + 1}</button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
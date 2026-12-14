import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";
import { useDialog } from "../../context/DialogContext";
import { TYPE_LABEL, toDateInput } from "../../utils/testHelpers";
import { formatDate } from "../../utils/taskHelpers";

const EMPTY = { assignment: "", type: "unit_test", module: "", title: "", date: toDateInput(), maxMarks: "20" };

export default function TestsExams() {
  const { user } = useAuth();
  const dialog = useDialog();
  const navigate = useNavigate();
  const base = user.role === "hod" ? "/hod" : "/faculty"; // HODs use the same pages

  const [teaching, setTeaching] = useState([]);
  const [tests, setTests] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  // Classes + subjects the HOD assigned to me
  useEffect(() => {
    api.get("/assessments/teaching").then((res) => setTeaching(res.data)).catch(() => {});
  }, []);

  // My tests
  useEffect(() => {
    api
      .get("/assessments")
      .then((res) => setTests(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [reload]);

  const selected = teaching.find((a) => a._id === form.assignment);
  const modules = selected?.subject.modules || [];
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function create(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api.post("/assessments", {
        classRoom: selected.classRoom._id,
        subject: selected.subject._id,
        type: form.type,
        module: form.module,
        title: form.title,
        date: form.date,
        maxMarks: form.maxMarks,
      });
      const title = form.title;
      setForm({ ...EMPTY, assignment: form.assignment, type: form.type });
      setReload((n) => n + 1);
      await dialog.alert({ type: "success", message: `"${title}" created` });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(t) {
    const ok = await dialog.confirm({
      title: "Delete test?",
      message: `"${t.title}" and all ${t.entered} mark(s) entered for it will be deleted.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      await api.delete(`/assessments/${t._id}`);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  if (teaching.length === 0) {
    return (
      <div>
        <h1>Tests & Exams</h1>
        <div className="card muted">
          You aren't assigned to any class yet. Your HOD assigns classes on <b>Assign Faculty</b>.
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1>Tests & Exams</h1>

      <form className="card form" onSubmit={create}>
        <h2 className="card-title">Create a test</h2>

        <label>Class & subject</label>
        <select value={form.assignment} required
                onChange={(e) => setForm({ ...form, assignment: e.target.value, module: "" })}>
          <option value="">-- choose --</option>
          {teaching.map((a) => (
            <option key={a._id} value={a._id}>
              Sem {a.classRoom.semester} - {a.classRoom.division} · {a.subject.code} {a.subject.name}
            </option>
          ))}
        </select>

        <div className="two-col">
          <div>
            <label>Type</label>
            <select value={form.type} onChange={update("type")}>
              {Object.entries(TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label>Module (optional)</label>
            <select value={form.module} onChange={update("module")} disabled={!selected}>
              <option value="">-- whole subject --</option>
              {modules.map((m) => (
                <option key={m._id} value={m.title}>Module {m.number}: {m.title}</option>
              ))}
            </select>
          </div>
        </div>

        <label>Title</label>
        <input placeholder="e.g. Unit Test 1" value={form.title} onChange={update("title")} required />

        <div className="two-col">
          <div>
            <label>Date</label>
            <input type="date" value={form.date} onChange={update("date")} required />
          </div>
          <div>
            <label>Max marks</label>
            <input type="number" min="1" max="200" value={form.maxMarks} onChange={update("maxMarks")} required />
          </div>
        </div>

        {error && <p className="error">{error}</p>}
        <button disabled={busy}>{busy ? "Creating..." : "Create test"}</button>
      </form>

      <h2>My tests</h2>
      <table>
        <thead>
          <tr><th>Date</th><th>Class · Subject</th><th>Test</th><th>Max</th><th>Marks</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          {tests.map((t) => (
            <tr key={t._id}>
              <td>{formatDate(t.date)}</td>
              <td>
                Sem {t.classRoom?.semester} - {t.classRoom?.division} ·{" "}
                <b className="mono">{t.subject?.code}</b>
              </td>
              <td>
                <b>{t.title}</b>
                <div className="muted note">
                  {TYPE_LABEL[t.type]}{t.module && ` · ${t.module}`}
                </div>
              </td>
              <td>{t.maxMarks}</td>
              <td>{t.entered} entered</td>
              <td>
                <span className={`status ${t.published ? "approved" : "pending"}`}>
                  {t.published ? "Published" : "Draft"}
                </span>
              </td>
              <td>
                <div className="form-row">
                  <button className="small" onClick={() => navigate(`${base}/marks?test=${t._id}`)}>
                    {t.published ? "View marks" : "Enter marks"}
                  </button>
                  <button className="small danger" onClick={() => remove(t)}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
          {tests.length === 0 && (
            <tr><td colSpan="7" className="muted">No tests yet. Create one above.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
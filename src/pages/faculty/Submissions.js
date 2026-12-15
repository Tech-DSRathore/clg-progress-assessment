import { useCallback, useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import ClassSubjectPicker from "../../components/ClassSubjectPicker";
import {
  ACCEPT, MAX_FILE_BYTES, downloadFile, fileErrorMessage, formatSize, fmtDate, todayString,
} from "../../utils/files";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";
const EMPTY = { title: "", description: "", dueDate: "", maxMarks: 10, allowLate: true };

export default function Submissions() {
  const dialog = useDialog();
  const [current, setCurrent] = useState(null);
  const [list, setList] = useState([]);
  const [openId, setOpenId] = useState(null); // assignment being reviewed
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!current) return setList([]);
    try {
      const res = await api.get("/assignments", {
        params: { classRoom: current.classRoom._id, subject: current.subject._id },
      });
      setList(res.data);
      setError("");
    } catch (err) {
      setError(errMsg(err));
    }
  }, [current]);

  useEffect(() => { setOpenId(null); load(); }, [load]);

  const change = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  const create = async (e) => {
    e.preventDefault();
    if (file && file.size > MAX_FILE_BYTES) {
      return dialog.alert({ type: "warning", title: "File too large", message: "Maximum size is 10 MB." });
    }
    const fd = new FormData();
    fd.append("classRoom", current.classRoom._id);
    fd.append("subject", current.subject._id);
    fd.append("title", form.title);
    fd.append("description", form.description);
    fd.append("dueDate", form.dueDate);
    fd.append("maxMarks", form.maxMarks);
    fd.append("allowLate", String(form.allowLate));
    if (file) fd.append("file", file);

    setBusy(true);
    try {
      const res = await api.post("/assignments", fd);
      setForm(EMPTY);
      setFile(null);
      setFileKey((k) => k + 1);
      setShowForm(false);
      await dialog.alert({ type: "success", title: "Created", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not create", message: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a) => {
    const ok = await dialog.confirm({
      type: "danger",
      title: "Delete assignment?",
      message: `"${a.title}" and all ${a.submitted} submission(s) will be deleted permanently.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/assignments/${a._id}`);
      await dialog.alert({ type: "success", title: "Deleted", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not delete", message: errMsg(err) });
    }
  };

  // ---------- Review screen ----------
  if (openId) {
    return <Review id={openId} onBack={() => { setOpenId(null); load(); }} />;
  }

  return (
    <div>
      <h2>Submissions</h2>
      <ClassSubjectPicker onChange={setCurrent} />
      {error && <p className="error">{error}</p>}

      {current && (
        <>
          <div className="att-bar-row">
            <button onClick={() => setShowForm(!showForm)}>
              {showForm ? "Cancel" : "+ New assignment"}
            </button>
          </div>

          {showForm && (
            <form className="card file-form" onSubmit={create}>
              <h3>New assignment</h3>
              <label className="full">
                Title *
                <input name="title" value={form.title} onChange={change} maxLength={150} required />
              </label>
              <label className="full">
                Instructions
                <textarea name="description" value={form.description} onChange={change} rows={3} maxLength={2000} />
              </label>
              <label>
                Due date *
                <input type="date" name="dueDate" value={form.dueDate} min={todayString()} onChange={change} required />
              </label>
              <label>
                Max marks *
                <input type="number" name="maxMarks" value={form.maxMarks} min={1} max={100} onChange={change} required />
              </label>
              <label className="check">
                <input type="checkbox" name="allowLate" checked={form.allowLate} onChange={change} />
                Allow late submission
              </label>
              <label className="full">
                Question file <span className="muted">(optional, max 10 MB)</span>
                <input key={fileKey} type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files[0] || null)} />
              </label>
              <div className="full">
                <button type="submit" disabled={busy}>{busy ? "Creating..." : "Create assignment"}</button>
              </div>
            </form>
          )}

          <div className="card">
            <h3>Assignments ({list.length})</h3>
            {list.length === 0 ? (
              <p>No assignments yet.</p>
            ) : (
              <table className="marks-table">
                <thead>
                  <tr><th>Title</th><th>Due</th><th>Marks</th><th>Submitted</th><th>Graded</th><th></th></tr>
                </thead>
                <tbody>
                  {list.map((a) => (
                    <tr key={a._id}>
                      <td>
                        <b>{a.title}</b>
                        {!a.allowLate && <div className="muted">No late submissions</div>}
                      </td>
                      <td className={todayString() > a.dueDate ? "att-red" : ""}>{fmtDate(a.dueDate)}</td>
                      <td>{a.maxMarks}</td>
                      <td>{a.submitted} / {a.studentCount}</td>
                      <td>{a.graded} / {a.submitted}</td>
                      <td className="att-actions">
                        <button onClick={() => setOpenId(a._id)}>Review</button>
                        <button className="danger" onClick={() => remove(a)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ================= REVIEW ONE ASSIGNMENT =================
function Review({ id, onBack }) {
  const dialog = useDialog();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/assignments/${id}/submissions`);
      setData(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (error) return (<div><button onClick={onBack}>← Back</button><p className="error">{error}</p></div>);
  if (!data) return <p>Loading...</p>;

  const { assignment: a, rows } = data;
  const submitted = rows.filter((r) => r.submission).length;
  const graded = rows.filter((r) => r.submission?.status === "graded").length;
  const late = rows.filter((r) => r.submission?.late).length;

  const downloadQuestion = async () => {
    try {
      await downloadFile(`/assignments/${a._id}/file`, a.file.name);
    } catch (err) {
      dialog.alert({ type: "danger", title: "Download failed", message: await fileErrorMessage(err) });
    }
  };

  return (
    <div>
      <button onClick={onBack}>← Back to assignments</button>
      <h2>{a.title}</h2>
      <p className="muted">
        {a.subject?.code} {a.subject?.name} · Due {fmtDate(a.dueDate)} · Max {a.maxMarks} marks
        {!a.allowLate && " · No late submissions"}
      </p>
      {a.description && <div className="card">{a.description}</div>}
      {a.file && <button onClick={downloadQuestion}>Download question file</button>}

      <div className="stats-grid">
        <div className="stat"><span>Students</span><b>{rows.length}</b></div>
        <div className="stat"><span>Submitted</span><b>{submitted}</b></div>
        <div className="stat"><span>Late</span><b>{late}</b></div>
        <div className="stat"><span>Not submitted</span><b>{rows.length - submitted}</b></div>
        <div className="stat"><span>Graded</span><b>{graded}</b></div>
      </div>

      <div className="card">
        <table className="marks-table">
          <thead>
            <tr><th>PID</th><th>Name</th><th>Status</th><th>File</th><th>Marks</th><th>Feedback</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <GradeRow key={r.student._id} row={r} assignment={a} onDone={load} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GradeRow({ row, assignment, onDone }) {
  const dialog = useDialog();
  const sub = row.submission;
  const [marks, setMarks] = useState(sub?.marks ?? "");
  const [feedback, setFeedback] = useState(sub?.feedback ?? "");
  const [saving, setSaving] = useState(false);

  const download = async () => {
    try {
      await downloadFile(`/assignments/submissions/${sub._id}/file`, `${row.student.loginId}_${sub.file.name}`);
    } catch (err) {
      dialog.alert({ type: "danger", title: "Download failed", message: await fileErrorMessage(err) });
    }
  };

  const grade = async () => {
    setSaving(true);
    try {
      await api.patch(`/assignments/submissions/${sub._id}/grade`, { marks, feedback });
      onDone();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not grade", message: errMsg(err) });
    } finally {
      setSaving(false);
    }
  };

  // Not submitted
  if (!sub) {
    const overdue = todayString() > assignment.dueDate;
    return (
      <tr className={overdue ? "row-absent" : ""}>
        <td>{row.student.loginId}</td>
        <td>{row.student.name}</td>
        <td><span className={`st-badge ${overdue ? "st-red" : "st-grey"}`}>Not submitted</span></td>
        <td colSpan={4}>-</td>
      </tr>
    );
  }

  const isGraded = sub.status === "graded";
  return (
    <tr>
      <td>{row.student.loginId}</td>
      <td>
        {row.student.name}
        {sub.comment && <div className="muted">“{sub.comment}”</div>}
      </td>
      <td>
        {isGraded ? (
          <span className="st-badge st-blue">Graded</span>
        ) : sub.late ? (
          <span className="st-badge st-orange">Late</span>
        ) : (
          <span className="st-badge st-green">Submitted</span>
        )}
        <div className="muted">{new Date(sub.submittedAt).toLocaleString("en-IN")}</div>
      </td>
      <td>
        <button onClick={download}>Download</button>
        <div className="muted">{formatSize(sub.file.size)}</div>
      </td>
      <td>
        <input
          type="number" className="marks-input" value={marks}
          min={0} max={assignment.maxMarks} step="0.5"
          onChange={(e) => setMarks(e.target.value)}
        /> / {assignment.maxMarks}
      </td>
      <td>
        <input value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Optional" maxLength={1000} />
      </td>
      <td>
        <button onClick={grade} disabled={saving || marks === ""}>
          {saving ? "..." : isGraded ? "Update" : "Grade"}
        </button>
      </td>
    </tr>
  );
}
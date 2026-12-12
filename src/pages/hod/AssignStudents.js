import { useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";

export default function AssignStudents() {
  const dialog = useDialog();
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState("");
  const [inClass, setInClass] = useState([]);
  const [waiting, setWaiting] = useState([]);
  const [selected, setSelected] = useState(new Set()); // HASH SET of ticked student ids
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  // Load classes once, select the first one
  useEffect(() => {
    api
      .get("/classes")
      .then((res) => {
        setClasses(res.data);
        setClassId((id) => id || res.data[0]?._id || "");
      })
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, []);

  // Load the class list + waiting queue whenever the class changes or after an action
  useEffect(() => {
    if (!classId) return;
    Promise.all([api.get(`/classes/${classId}/students`), api.get("/classes/unassigned-students")])
      .then(([cls, queue]) => {
        setInClass(cls.data);
        setWaiting(queue.data);
        setSelected(new Set());
      })
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [classId, reload]);

  const cls = classes.find((c) => c._id === classId);
  const className = cls ? `Sem ${cls.semester} - ${cls.division}` : "";
  const free = cls ? cls.capacity - inClass.length : 0;

  function toggle(id) {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id); // O(1) add / remove / check
    setSelected(next);
  }

  // Ask first (popup) → run the action → show success popup → refresh
  async function run(action, confirmOptions) {
    const ok = await dialog.confirm(confirmOptions);
    if (!ok) return;

    setError("");
    setBusy(true);
    try {
      const res = await action();
      setReload((n) => n + 1);
      await dialog.alert({ type: "success", message: res.data.message });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  if (classes.length === 0) {
    return (
      <div>
        <h1>Assign Students</h1>
        <div className="card muted">No classes yet. Create one on the <b>Classes</b> page first.</div>
      </div>
    );
  }

  const autofillCount = Math.min(free, waiting.length);

  return (
    <div>
      <h1>Assign Students</h1>

      <div className="card form-row">
        <label style={{ margin: 0 }}>Class</label>
        <select value={classId} onChange={(e) => setClassId(e.target.value)}>
          {classes.map((c) => (
            <option key={c._id} value={c._id}>
              Sem {c.semester} - {c.division} ({c.academicYear})
            </option>
          ))}
        </select>
        {cls && (
          <span className="muted">
            {inClass.length} / {cls.capacity} students · <b>{free}</b> seat(s) free
          </span>
        )}
      </div>

      {error && <p className="error">{error}</p>}

      <div className="split section-gap">
        {/* LEFT: students already in the class */}
        <div className="card">
          <h2 className="card-title">In this class ({inClass.length})</h2>
          {inClass.length === 0 && <p className="muted">No students yet.</p>}
          {inClass.map((s) => (
            <div key={s._id} className="list-row">
              <span><b className="mono">{s.loginId}</b> {s.name}</span>
              <button
                className="small danger"
                disabled={busy}
                onClick={() =>
                  run(() => api.delete(`/classes/${classId}/students/${s._id}`), {
                    title: "Remove student?",
                    message: `${s.name} (${s.loginId}) will be removed from ${className} and go back to the waiting list.`,
                    confirmText: "Remove",
                  })
                }
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        {/* RIGHT: the waiting queue (oldest sign-up first) */}
        <div className="card">
          <h2 className="card-title">Waiting — first come, first served ({waiting.length})</h2>
          {waiting.length === 0 && <p className="muted">No unassigned students.</p>}
          {waiting.map((s, i) => (
            <label key={s._id} className="list-row check-row">
              <span>
                <input type="checkbox" checked={selected.has(s._id)} onChange={() => toggle(s._id)} />{" "}
                <span className="muted">#{i + 1}</span> <b className="mono">{s.loginId}</b> {s.name}
              </span>
              <span className="muted">{new Date(s.createdAt).toLocaleDateString("en-IN")}</span>
            </label>
          ))}

          <div className="form-row section-gap">
            <button
              className="small"
              disabled={busy || selected.size === 0}
              onClick={() =>
                run(() => api.post(`/classes/${classId}/students`, { studentIds: [...selected] }), {
                  type: "info",
                  title: "Add students?",
                  message: `Add ${selected.size} selected student(s) to ${className}?`,
                  confirmText: "Add",
                })
              }
            >
              Add selected ({selected.size})
            </button>
            <button
              className="small"
              disabled={busy || autofillCount <= 0}
              onClick={() =>
                run(() => api.post(`/classes/${classId}/autofill`), {
                  type: "info",
                  title: "Auto-fill class?",
                  message: `The first ${autofillCount} student(s) in the waiting list (earliest sign-ups) will be added to ${className}.`,
                  confirmText: "Auto-fill",
                })
              }
            >
              Auto-fill {autofillCount > 0 ? `${autofillCount} seat(s)` : ""} (FCFS)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
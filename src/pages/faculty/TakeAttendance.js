import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";

// Today as "YYYY-MM-DD" (local time)
function todayString() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

const errMsg = (err) => err.response?.data?.message || "Something went wrong";
const fmtDate = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const LECTURES = [1, 2, 3, 4, 5, 6, 7, 8];

export default function TakeAttendance() {
  const dialog = useDialog();

  const [teaching, setTeaching] = useState([]);   // my class + subject pairs
  const [pick, setPick] = useState("");           // selected teaching assignment id
  const [date, setDate] = useState(todayString());
  const [lecture, setLecture] = useState(1);
  const [rows, setRows] = useState(null);         // null = sheet not loaded yet
  const [exists, setExists] = useState(false);    // was this lecture already taken?
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("take");
  const [sessions, setSessions] = useState([]);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  const current = teaching.find((t) => t._id === pick);

  // 1. My class + subject list
  useEffect(() => {
    api
      .get("/assessments/teaching")
      .then((res) => setTeaching(res.data))
      .catch((err) => setError(errMsg(err)));
  }, []);

  // 2. History + report for the selected class + subject
  const refreshExtras = useCallback(async () => {
    if (!current) return;
    const params = { classRoom: current.classRoom._id, subject: current.subject._id };
    try {
      const [s, r] = await Promise.all([
        api.get("/attendance/sessions", { params }),
        api.get("/attendance/report", { params }),
      ]);
      setSessions(s.data);
      setReport(r.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, [current]);

  useEffect(() => {
    setRows(null);
    setSessions([]);
    setReport(null);
    refreshExtras();
  }, [refreshExtras]);

  // 3. Load the register for one date + lecture
  const loadSheet = async (d = date, l = lecture) => {
    if (!current) return setError("Choose a class and subject first");
    setError("");
    setLoading(true);
    try {
      const res = await api.get("/attendance/sheet", {
        params: { classRoom: current.classRoom._id, subject: current.subject._id, date: d, lecture: l },
      });
      setRows(res.data.rows);
      setExists(res.data.exists);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  const toggle = (i) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, present: !r.present } : r)));
  const setAll = (present) => setRows((prev) => prev.map((r) => ({ ...r, present })));

  const counts = useMemo(() => {
    if (!rows) return { present: 0, absent: 0 };
    const present = rows.filter((r) => r.present).length;
    return { present, absent: rows.length - present };
  }, [rows]);

  // 4. Save
  const save = async () => {
    const ok = await dialog.confirm({
      type: exists ? "warning" : "info",
      title: exists ? "Update attendance?" : "Save attendance?",
      message: `${fmtDate(date)} · Lecture ${lecture} · ${counts.present} present, ${counts.absent} absent`,
      confirmText: exists ? "Update" : "Save",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const res = await api.put("/attendance/sheet", {
        classRoom: current.classRoom._id,
        subject: current.subject._id,
        date,
        lecture,
        records: rows.map((r) => ({ student: r.student._id, present: r.present })),
      });
      setExists(true);
      await dialog.alert({ type: "success", title: "Saved", message: res.data.message });
      refreshExtras();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not save", message: errMsg(err) });
    } finally {
      setSaving(false);
    }
  };

  // 5. History actions
  const openSession = (s) => {
    setDate(s.date);
    setLecture(s.lecture);
    setTab("take");
    loadSheet(s.date, s.lecture);
  };

  const deleteSession = async (s) => {
    const ok = await dialog.confirm({
      type: "danger",
      title: "Delete this lecture?",
      message: `${fmtDate(s.date)} · Lecture ${s.lecture} will be removed from everyone's attendance.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/attendance/sessions/${s._id}`);
      if (s.date === date && s.lecture === Number(lecture)) setRows(null);
      await dialog.alert({ type: "success", title: "Deleted", message: res.data.message });
      refreshExtras();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not delete", message: errMsg(err) });
    }
  };

  const defaulters = report ? report.rows.filter((r) => r.percent !== null && r.percent < 75).length : 0;

  return (
    <div>
      <h2>Take Attendance</h2>
      {error && <p className="error">{error}</p>}

      {/* Class + subject picker */}
      <div className="card att-controls">
        <label>
          Class &amp; subject
          <select value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">-- choose --</option>
            {teaching.map((t) => (
              <option key={t._id} value={t._id}>
                Sem {t.classRoom?.semester}-{t.classRoom?.division} · {t.subject?.code} {t.subject?.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {current && (
        <>
          <div className="att-tabs">
            <button className={tab === "take" ? "active" : ""} onClick={() => setTab("take")}>Take</button>
            <button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}>
              History ({sessions.length})
            </button>
            <button className={tab === "report" ? "active" : ""} onClick={() => setTab("report")}>
              Report {defaulters > 0 && <span className="att-badge">{defaulters}</span>}
            </button>
          </div>

          {/* ---------- TAKE ---------- */}
          {tab === "take" && (
            <div className="card">
              <div className="att-controls">
                <label>
                  Date
                  <input
                    type="date"
                    value={date}
                    max={todayString()}
                    onChange={(e) => { setDate(e.target.value); setRows(null); }}
                  />
                </label>
                <label>
                  Lecture
                  <select value={lecture} onChange={(e) => { setLecture(Number(e.target.value)); setRows(null); }}>
                    {LECTURES.map((l) => <option key={l} value={l}>Lecture {l}</option>)}
                  </select>
                </label>
                <button onClick={() => loadSheet()} disabled={loading}>
                  {loading ? "Loading..." : "Load register"}
                </button>
              </div>

              {rows && rows.length === 0 && <p>No students in this class yet.</p>}

              {rows && rows.length > 0 && (
                <>
                  {exists && (
                    <p className="att-note">
                      Already taken. Saving again will <b>update</b> it.
                    </p>
                  )}

                  <div className="att-bar-row">
                    <button onClick={() => setAll(true)}>All present</button>
                    <button onClick={() => setAll(false)}>All absent</button>
                    <span className="att-count">
                      <b className="att-green">{counts.present}</b> present ·{" "}
                      <b className="att-red">{counts.absent}</b> absent
                    </span>
                  </div>

                  <table className="marks-table">
                    <thead>
                      <tr><th>#</th><th>PID</th><th>Name</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={r.student._id} className={r.present ? "" : "row-absent"}>
                          <td>{i + 1}</td>
                          <td>{r.student.loginId}</td>
                          <td>{r.student.name}</td>
                          <td>
                            <button
                              className={`att-toggle ${r.present ? "is-present" : "is-absent"}`}
                              onClick={() => toggle(i)}
                            >
                              {r.present ? "Present" : "Absent"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="att-save">
                    <button onClick={save} disabled={saving}>
                      {saving ? "Saving..." : exists ? "Update attendance" : "Save attendance"}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ---------- HISTORY ---------- */}
          {tab === "history" && (
            <div className="card">
              {sessions.length === 0 ? (
                <p>No lectures taken yet.</p>
              ) : (
                <table className="marks-table">
                  <thead>
                    <tr><th>Date</th><th>Lecture</th><th>Present</th><th></th></tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s._id}>
                        <td>{fmtDate(s.date)}</td>
                        <td>{s.lecture}</td>
                        <td>{s.present} / {s.total}</td>
                        <td className="att-actions">
                          <button onClick={() => openSession(s)}>Edit</button>
                          <button className="danger" onClick={() => deleteSession(s)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ---------- REPORT ---------- */}
          {tab === "report" && report && (
            <div className="card">
              <p>
                Total lectures: <b>{report.totalLectures}</b> · Below 75%:{" "}
                <b className="att-red">{defaulters}</b>
              </p>
              <table className="marks-table">
                <thead>
                  <tr><th>PID</th><th>Name</th><th>Attended</th><th>%</th></tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => {
                    const low = r.percent !== null && r.percent < 75;
                    return (
                      <tr key={r.student._id} className={low ? "row-low" : ""}>
                        <td>{r.student.loginId}</td>
                        <td>{r.student.name}</td>
                        <td>{r.attended} / {r.total}</td>
                        <td>{r.percent === null ? "-" : `${r.percent}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
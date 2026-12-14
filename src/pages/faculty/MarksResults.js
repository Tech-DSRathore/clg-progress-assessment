import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import { TYPE_LABEL } from "../../utils/testHelpers";
import { formatDate } from "../../utils/taskHelpers";

export default function MarksResults() {
  const dialog = useDialog();
  const [params, setParams] = useSearchParams();
  const testId = params.get("test") || ""; // e.g. /faculty/marks?test=abc123

  const [tests, setTests] = useState([]);
  const [test, setTest] = useState(null);
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false); // unsaved changes?
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  // All my tests (for the dropdown)
  useEffect(() => {
    api.get("/assessments").then((res) => setTests(res.data)).catch(() => {});
  }, [reload]);

  // The chosen test's students + marks
  useEffect(() => {
    if (!testId) {
      setTest(null);
      setRows([]);
      return;
    }
    api
      .get(`/assessments/${testId}/marks`)
      .then((res) => {
        setTest(res.data.test);
        setRows(res.data.rows.map((r) => ({ ...r, marks: r.marks ?? "" })));
        setDirty(false);
        setError("");
      })
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [testId, reload]);

  const max = test?.maxMarks || 0;
  const isInvalid = (r) =>
    !r.absent && r.marks !== "" && (Number(r.marks) < 0 || Number(r.marks) > max);

  // Live class statistics (recalculated whenever a mark changes)
  const stats = useMemo(() => {
    const scored = rows.filter((r) => !r.absent && r.marks !== "" && !isInvalid(r)).map((r) => Number(r.marks));
    const absent = rows.filter((r) => r.absent).length;
    const result = { total: rows.length, entered: scored.length + absent, absent };
    if (scored.length === 0) return result;
    const sum = scored.reduce((a, b) => a + b, 0);
    const passMark = max * 0.4; // 40% to pass
    return {
      ...result,
      avg: (sum / scored.length).toFixed(1),
      high: Math.max(...scored),
      low: Math.min(...scored),
      pass: Math.round((scored.filter((m) => m >= passMark).length / scored.length) * 100),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, max]);

  async function chooseTest(id) {
    if (dirty) {
      const ok = await dialog.confirm({
        type: "warning",
        title: "Unsaved marks",
        message: "You have unsaved changes. Switch test and lose them?",
        confirmText: "Switch",
      });
      if (!ok) return;
    }
    setParams(id ? { test: id } : {});
  }

  function updateRow(i, field, value) {
    setRows((rs) =>
      rs.map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, [field]: value };
        if (field === "absent" && value) next.marks = ""; // absent → clear marks
        return next;
      })
    );
    setDirty(true);
  }

  async function save() {
    const bad = rows.find(isInvalid);
    if (bad) {
      await dialog.alert({
        type: "danger",
        title: "Invalid marks",
        message: `${bad.student.name}: marks must be between 0 and ${max}.`,
      });
      return;
    }

    setBusy(true);
    setError("");
    try {
      const res = await api.put(`/assessments/${testId}/marks`, {
        marks: rows.map((r) => ({
          student: r.student._id,
          marks: r.marks === "" ? null : Number(r.marks),
          absent: r.absent,
          remarks: r.remarks,
        })),
      });
      setDirty(false);
      setReload((n) => n + 1);
      await dialog.alert({ type: "success", message: res.data.message });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function setPublished(value) {
    if (dirty) {
      await dialog.alert({ type: "warning", title: "Save first", message: "Save your marks before publishing." });
      return;
    }
    const className = `Sem ${test.classRoom.semester} - ${test.classRoom.division}`;
    const ok = await dialog.confirm(
      value
        ? {
            type: "info",
            title: "Publish results?",
            message: `Students of ${className} will see their marks for "${test.title}". Marks can't be edited while published.`,
            confirmText: "Publish",
          }
        : {
            type: "warning",
            title: "Unpublish results?",
            message: "Students won't see these marks until you publish again.",
            confirmText: "Unpublish",
          }
    );
    if (!ok) return;

    try {
      const res = await api.patch(`/assessments/${testId}/publish`, { published: value });
      setReload((n) => n + 1);
      await dialog.alert({ type: "success", message: res.data.message });
    } catch (err) {
      await dialog.alert({
        type: "danger",
        title: "Can't publish yet",
        message: err.response?.data?.message || err.message,
      });
    }
  }

  const locked = test?.published;

  return (
    <div>
      <h1>Marks & Results</h1>

      <div className="card form-row">
        <label style={{ margin: 0 }}>Test</label>
        <select value={testId} onChange={(e) => chooseTest(e.target.value)}>
          <option value="">-- choose a test --</option>
          {tests.map((t) => (
            <option key={t._id} value={t._id}>
              {formatDate(t.date)} · Sem {t.classRoom?.semester}-{t.classRoom?.division} ·{" "}
              {t.subject?.code} · {t.title} {t.published ? "(published)" : ""}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="error">{error}</p>}
      {!test && !error && <p className="muted section-gap">Choose a test to enter marks.</p>}

      {test && (
        <>
          <div className="card section-gap">
            <div className="app-head">
              <div>
                <h2 className="card-title">{test.title}</h2>
                <p className="muted note">
                  {TYPE_LABEL[test.type]}{test.module && ` · ${test.module}`} ·{" "}
                  Sem {test.classRoom.semester} - {test.classRoom.division} · {test.subject.code} {test.subject.name} ·{" "}
                  {formatDate(test.date)} · <b>out of {test.maxMarks}</b>
                </p>
              </div>
              <span className={`status ${locked ? "approved" : "pending"}`}>
                {locked ? "Published" : "Draft"}
              </span>
            </div>

            <div className="stats-grid">
              <div className="stat"><span>Entered</span><b>{stats.entered} / {stats.total}</b></div>
              <div className="stat"><span>Average</span><b>{stats.avg ?? "-"}</b></div>
              <div className="stat"><span>Highest</span><b>{stats.high ?? "-"}</b></div>
              <div className="stat"><span>Lowest</span><b>{stats.low ?? "-"}</b></div>
              <div className="stat"><span>Pass (40%)</span><b>{stats.pass !== undefined ? `${stats.pass}%` : "-"}</b></div>
              <div className="stat"><span>Absent</span><b>{stats.absent}</b></div>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="card muted section-gap">No students in this class yet.</div>
          ) : (
            <table className="marks-table">
              <thead>
                <tr><th>#</th><th>PID</th><th>Name</th><th>Marks / {max}</th><th>Absent</th><th>Remarks</th></tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.student._id} className={r.absent ? "row-absent" : ""}>
                    <td className="muted">{i + 1}</td>
                    <td className="mono">{r.student.loginId}</td>
                    <td>{r.student.name}</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max={max}
                        step="0.5"
                        value={r.marks}
                        disabled={locked || r.absent}
                        className={isInvalid(r) ? "invalid" : ""}
                        onChange={(e) => updateRow(i, "marks", e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={r.absent}
                        disabled={locked}
                        onChange={(e) => updateRow(i, "absent", e.target.checked)}
                      />
                    </td>
                    <td>
                      <input
                        value={r.remarks}
                        disabled={locked}
                        placeholder="optional"
                        onChange={(e) => updateRow(i, "remarks", e.target.value)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="form-row section-gap">
            {!locked && (
              <button className="small" onClick={save} disabled={busy || !dirty}>
                {busy ? "Saving..." : dirty ? "Save marks" : "Saved ✓"}
              </button>
            )}
            {!locked ? (
              <button className="small" onClick={() => setPublished(true)} disabled={rows.length === 0}>
                Publish results
              </button>
            ) : (
              <button className="small danger" onClick={() => setPublished(false)}>
                Unpublish to edit
              </button>
            )}
            {dirty && <span className="overdue">Unsaved changes</span>}
          </div>
        </>
      )}
    </div>
  );
}
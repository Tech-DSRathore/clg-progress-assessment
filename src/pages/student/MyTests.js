import { useEffect, useState } from "react";
import api from "../../api";
import { TYPE_LABEL } from "../../utils/testHelpers";
import { formatDate } from "../../utils/taskHelpers";

const PASS_PERCENT = 40;
const DAY = 24 * 60 * 60 * 1000;

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// "Today", "Tomorrow", "in 6 days"
function whenText(date) {
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  const days = Math.round((target - startOfToday()) / DAY);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `in ${days} days`;
}

export default function MyTests() {
  const [tests, setTests] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [subject, setSubject] = useState("");

  useEffect(() => {
    api
      .get("/assessments/student")
      .then((res) => setTests(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message))
      .finally(() => setLoaded(true));
  }, []);

  // Unique subjects for the filter (a Map removes duplicates by id)
  const subjects = [...new Map(tests.filter((t) => t.subject).map((t) => [t.subject._id, t.subject])).values()];

  const shown = subject ? tests.filter((t) => t.subject?._id === subject) : tests;
  const today = startOfToday();

  const upcoming = shown
    .filter((t) => !t.published && new Date(t.date) >= today)
    .sort((a, b) => new Date(a.date) - new Date(b.date)); // nearest first
  const waiting = shown.filter((t) => !t.published && new Date(t.date) < today);
  const results = shown.filter((t) => t.published);

  // Summary: only tests the student actually wrote (not absent)
  const attempted = results.filter((t) => t.result && !t.result.absent && t.result.marks !== null);
  const totalGot = attempted.reduce((sum, t) => sum + t.result.marks, 0);
  const totalMax = attempted.reduce((sum, t) => sum + t.maxMarks, 0);
  const average = totalMax ? Math.round((totalGot / totalMax) * 100) : null;
  const absentCount = results.filter((t) => t.result?.absent).length;

  if (!loaded) return <p>Loading...</p>;

  return (
    <div>
      <div className="app-head">
        <h1>My Tests</h1>
        {subjects.length > 0 && (
          <select value={subject} onChange={(e) => setSubject(e.target.value)} style={{ width: "auto" }}>
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s._id} value={s._id}>{s.code} - {s.name}</option>
            ))}
          </select>
        )}
      </div>

      {error && <p className="error">{error}</p>}

      {tests.length === 0 && !error && (
        <div className="card muted">
          No tests yet. If you haven't been placed in a class, your HOD will assign you soon.
        </div>
      )}

      {/* Summary */}
      {results.length > 0 && (
        <div className="stats-grid">
          <div className="stat"><span>Results published</span><b>{results.length}</b></div>
          <div className="stat"><span>Average score</span><b>{average !== null ? `${average}%` : "-"}</b></div>
          <div className="stat"><span>Absent</span><b>{absentCount}</b></div>
          <div className="stat"><span>Upcoming</span><b>{upcoming.length}</b></div>
        </div>
      )}

      {/* Upcoming */}
      {upcoming.length > 0 && (
        <>
          <h2>Upcoming tests</h2>
          {upcoming.map((t) => (
            <div key={t._id} className="list-row card-row">
              <span>
                <b>{formatDate(t.date)}</b> · <span className="mono">{t.subject?.code}</span> · {t.title}
                <div className="muted note">
                  {TYPE_LABEL[t.type]}{t.module && ` · ${t.module}`} · out of {t.maxMarks}
                </div>
              </span>
              <span className="status pending">{whenText(t.date)}</span>
            </div>
          ))}
        </>
      )}

      {/* Results */}
      {results.length > 0 && (
        <>
          <h2>Results</h2>
          <table>
            <thead>
              <tr><th>Date</th><th>Subject</th><th>Test</th><th>Marks</th><th>Percentage</th><th>Result</th><th>Remarks</th></tr>
            </thead>
            <tbody>
              {results.map((t) => {
                const r = t.result;
                const absent = r?.absent;
                const pct = r && !absent && r.marks !== null ? Math.round((r.marks / t.maxMarks) * 100) : null;
                const pass = pct !== null && pct >= PASS_PERCENT;
                return (
                  <tr key={t._id}>
                    <td>{formatDate(t.date)}</td>
                    <td><b className="mono">{t.subject?.code}</b></td>
                    <td>
                      {t.title}
                      <div className="muted note">{TYPE_LABEL[t.type]}{t.module && ` · ${t.module}`}</div>
                    </td>
                    <td>{absent ? <span className="muted">Absent</span> : r ? <b>{r.marks} / {t.maxMarks}</b> : "-"}</td>
                    <td style={{ minWidth: 130 }}>
                      {pct !== null ? (
                        <>
                          {pct}%
                          <div className="bar">
                            <div className={`bar-fill ${pass ? "" : "bar-fail"}`} style={{ width: `${pct}%` }} />
                          </div>
                        </>
                      ) : "-"}
                    </td>
                    <td>
                      {absent ? (
                        <span className="status used">Absent</span>
                      ) : pct !== null ? (
                        <span className={`status ${pass ? "approved" : "rejected"}`}>{pass ? "Pass" : "Fail"}</span>
                      ) : "-"}
                    </td>
                    <td className="muted">{r?.remarks || "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

      {/* Written but not published yet */}
      {waiting.length > 0 && (
        <>
          <h2>Waiting for results</h2>
          {waiting.map((t) => (
            <div key={t._id} className="list-row card-row">
              <span>
                {formatDate(t.date)} · <span className="mono">{t.subject?.code}</span> · {t.title}
              </span>
              <span className="muted">Not published yet</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api";
import { Kpi, PercentBars, MiniBar, COLORS } from "../../components/Charts";
import { TYPE_LABEL } from "../../utils/testHelpers";

const fmtDate = (d) =>
  new Date(String(d).length === 10 ? `${d}T00:00:00` : d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

const daysUntil = (d) => {
  const day = new Date(String(d).length === 10 ? `${d}T00:00:00` : d);
  day.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((day - today) / 86400000);
};
const whenText = (d) => {
  const n = daysUntil(d);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
};

// The student's own dashboard
export default function StudentDashboard() {
  const [dash, setDash] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/dashboard/student")
      .then((res) => setDash(res.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load dashboard"));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!dash) return <p>Loading...</p>;

  return (
    <div>
      <h2>My Dashboard</h2>
      <StudentOverview dash={dash} self />
    </div>
  );
}

// Shared with the parent portal. `self` = the student is looking (shows links).
// `section` = "all" | "attendance" | "marks"
export function StudentOverview({ dash, self = false, section = "all" }) {
  if (dash.noClass) {
    return <div className="card"><p>{self ? "You are" : `${dash.student.name} is`} not assigned to a class yet. The HOD will assign the class.</p></div>;
  }

  const r = dash.report;
  const limits = dash.limits;
  const chartData = (r?.subjects || []).map((s) => ({
    code: s.subject.code,
    Attendance: s.attendance,
    Marks: s.marksPercent,
  }));

  const showAtt = section === "all" || section === "attendance";
  const showMarks = section === "all" || section === "marks";

  return (
    <>
      <p className="muted">
        Sem {dash.classRoom?.semester}-{dash.classRoom?.division} · {dash.classRoom?.academicYear} · PID {dash.student.loginId}
      </p>

      {r?.atRisk && (
        <div className="risk-banner">
          ⚠ <b>Needs attention:</b> {r.risks.join(" · ")}. Minimum {limits.attendance}% attendance and {limits.pass}% marks.
        </div>
      )}

      {/* KPI row */}
      <div className="kpi-grid">
        {showAtt && (
          <Kpi label="Attendance" value={r?.attendance !== null && r?.attendance !== undefined ? `${r.attendance}%` : "-"}
            sub={`${r?.attended || 0} of ${r?.totalLectures || 0} lectures`}
            tone={r?.attendance !== null && r?.attendance < limits.attendance ? "bad" : "good"} />
        )}
        {showMarks && (
          <Kpi label="Average marks" value={r?.marksPercent !== null && r?.marksPercent !== undefined ? `${r.marksPercent}%` : "-"}
            sub="published tests, incl. grace"
            tone={r?.marksPercent !== null && r?.marksPercent < limits.pass ? "bad" : "good"} />
        )}
        {section === "all" && (
          <>
            <Kpi label="Upcoming tests" value={dash.upcomingTests.length} sub="from today" />
            <Kpi label="Work to submit" value={dash.pendingWork.length} sub="not submitted yet"
              tone={dash.pendingWork.length ? "warn" : undefined} />
          </>
        )}
      </div>

      {/* Chart */}
      <div className="card">
        <h3>Subject-wise performance</h3>
        <PercentBars
          data={chartData}
          labelKey="code"
          bars={[
            ...(showAtt ? [{ key: "Attendance", name: "Attendance %", color: COLORS.brand }] : []),
            ...(showMarks ? [{ key: "Marks", name: "Marks %", color: COLORS.brandLight }] : []),
          ]}
          lines={[
            ...(showAtt ? [{ y: limits.attendance, label: `${limits.attendance}% attendance`, color: COLORS.danger }] : []),
            ...(showMarks ? [{ y: limits.pass, label: `${limits.pass}% pass`, color: COLORS.warn }] : []),
          ]}
        />
      </div>

      {/* Subject table */}
      <div className="card">
        <h3>Subjects</h3>
        {(r?.subjects || []).length === 0 ? <p className="muted">No attendance or published marks yet.</p> : (
          <table className="marks-table">
            <thead>
              <tr>
                <th>Subject</th>
                {showAtt && <th>Attendance</th>}
                {showMarks && <th>Marks</th>}
              </tr>
            </thead>
            <tbody>
              {r.subjects.map((s) => (
                <tr key={s.subject._id}>
                  <td><b>{s.subject.code}</b> {s.subject.name}</td>
                  {showAtt && <td><MiniBar value={s.attendance} limit={limits.attendance} label={`(${s.attended}/${s.lectures})`} /></td>}
                  {showMarks && <td><MiniBar value={s.marksPercent} limit={limits.pass} label={`(${s.tests} test${s.tests === 1 ? "" : "s"})`} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="dash-two">
        {(section === "all" || section === "marks") && (
          <div className="card">
            <h3>Recent results</h3>
            {dash.recentResults.length === 0 ? <p className="muted">No published results yet.</p> : (
              <ul className="dash-list">
                {dash.recentResults.map((t) => {
                  const p = t.marks === null ? null : Math.round((t.marks / t.maxMarks) * 100);
                  return (
                    <li key={t._id}>
                      <span><b>{t.subject?.code}</b> {t.title}</span>
                      <span className={p !== null && p < limits.pass ? "att-red" : "att-green"}>
                        {t.absent ? "Absent" : t.marks === null ? "-" : `${t.marks}/${t.maxMarks}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {self && <Link to="/student/tests">All results →</Link>}
          </div>
        )}

        {section === "all" && (
          <div className="card">
            <h3>Coming up</h3>
            {dash.upcomingTests.length === 0 && dash.pendingWork.length === 0 ? (
              <p className="muted">Nothing scheduled. 🎉</p>
            ) : (
              <ul className="dash-list">
                {dash.upcomingTests.map((t) => (
                  <li key={t._id}>
                    <span>📝 <b>{t.subject?.code}</b> {TYPE_LABEL[t.type] || t.type}: {t.title}</span>
                    <span className="muted">{fmtDate(t.date)} ({whenText(t.date)})</span>
                  </li>
                ))}
                {dash.pendingWork.map((a) => (
                  <li key={a._id}>
                    <span>📎 <b>{a.subject?.code}</b> {a.title}</span>
                    <span className={daysUntil(a.dueDate) <= 1 ? "att-red" : "muted"}>due {fmtDate(a.dueDate)} ({whenText(a.dueDate)})</span>
                  </li>
                ))}
              </ul>
            )}
            {self && <Link to="/student/submit">Submit work →</Link>}
          </div>
        )}
      </div>
    </>
  );
}

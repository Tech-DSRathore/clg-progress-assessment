import { useMemo, useState } from "react";
import { useHodDashboard } from "./HodDashboard";
import { PercentBars, MiniBar, COLORS } from "../../components/Charts";

// HOD: class table, subject averages, and the at-risk student list
export default function BatchPerformance() {
  const { dash, error } = useHodDashboard();
  const [classFilter, setClassFilter] = useState("");
  const [search, setSearch] = useState("");

  const atRisk = useMemo(() => {
    if (!dash?.atRisk) return [];
    const q = search.trim().toLowerCase();
    return dash.atRisk.filter(
      (r) =>
        (!classFilter || String(r.student.classRoom) === classFilter) &&
        (!q || r.student.name.toLowerCase().includes(q) || String(r.student.loginId).includes(q))
    );
  }, [dash, classFilter, search]);

  if (error) return <p className="error">{error}</p>;
  if (!dash) return <p>Loading...</p>;
  if (dash.noDepartment) return <div className="card">You are not linked to a department yet.</div>;

  const { classStats, subjectStats, limits } = dash;

  return (
    <div>
      <h2>Batch Performance</h2>
      <p className="muted">
        At risk = attendance below {limits.attendance}% or average marks below {limits.pass}% (overall or in any subject).
      </p>

      {/* Classes */}
      <div className="card">
        <h3>Classes</h3>
        {classStats.length === 0 ? <p className="muted">No classes yet.</p> : (
          <table className="marks-table">
            <thead>
              <tr><th>Class</th><th>Students</th><th>Avg attendance</th><th>Avg marks</th><th>Pass rate</th><th>At risk</th></tr>
            </thead>
            <tbody>
              {classStats.map((c) => (
                <tr key={c._id}>
                  <td><b>{c.label}</b><div className="muted">{c.academicYear}</div></td>
                  <td>{c.students} / {c.capacity}</td>
                  <td><MiniBar value={c.attendance} limit={limits.attendance} /></td>
                  <td><MiniBar value={c.marksPercent} limit={limits.pass} /></td>
                  <td>{c.passRate === null ? "-" : `${c.passRate}%`}</td>
                  <td>{c.atRisk ? <span className="att-badge">{c.atRisk}</span> : "0"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Subjects */}
      <div className="card">
        <h3>Subject averages</h3>
        <PercentBars
          data={subjectStats.map((s) => ({ code: s.subject.code, Attendance: s.attendance, Marks: s.marksPercent }))}
          labelKey="code"
          bars={[
            { key: "Attendance", name: "Avg attendance %", color: COLORS.brand },
            { key: "Marks", name: "Avg marks %", color: COLORS.brandLight },
          ]}
          lines={[
            { y: limits.attendance, label: `${limits.attendance}% attendance`, color: COLORS.danger },
            { y: limits.pass, label: `${limits.pass}% pass`, color: COLORS.warn },
          ]}
        />
      </div>

      {/* At risk */}
      <div className="card">
        <h3>At-risk students ({dash.atRisk.length})</h3>
        <div className="att-controls">
          <label>
            Class
            <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
              <option value="">All classes</option>
              {classStats.map((c) => <option key={c._id} value={c._id}>{c.label}</option>)}
            </select>
          </label>
          <label>
            Search
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or PID" />
          </label>
        </div>

        {atRisk.length === 0 ? (
          <p className="muted">{dash.atRisk.length === 0 ? "No students at risk 🎉" : "No match."}</p>
        ) : (
          <table className="marks-table">
            <thead>
              <tr><th>PID</th><th>Name</th><th>Class</th><th>Attendance</th><th>Marks</th><th>Why</th></tr>
            </thead>
            <tbody>
              {atRisk.map((r) => (
                <tr key={r.student._id} className="row-low">
                  <td>{r.student.loginId}</td>
                  <td>{r.student.name}</td>
                  <td>{r.classLabel}</td>
                  <td>{r.attendance === null ? "-" : `${r.attendance}%`}</td>
                  <td>{r.marksPercent === null ? "-" : `${r.marksPercent}%`}</td>
                  <td>{r.risks.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

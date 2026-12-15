import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";
import { Kpi, PercentBars, COLORS } from "../../components/Charts";

// Both HOD pages use the same data
export function useHodDashboard() {
  const [dash, setDash] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get("/dashboard/hod")
      .then((res) => setDash(res.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load dashboard"));
  }, []);
  return { dash, error };
}

// HOD home: department overview + what needs action
export default function HodDashboard() {
  const { user } = useAuth();
  const { dash, error } = useHodDashboard();

  if (error) return <p className="error">{error}</p>;
  if (!dash) return <p>Loading...</p>;
  if (dash.noDepartment) return <div className="card">You are not linked to a department yet. Ask the admin.</div>;

  const { totals, pending, classStats, limits } = dash;

  return (
    <div>
      <h2>Welcome, {user.name.split(" ")[0]}</h2>
      <p className="muted">Department overview</p>

      <div className="kpi-grid">
        <Kpi label="Classes" value={totals.classes} />
        <Kpi label="Students" value={totals.students} />
        <Kpi label="Teachers" value={totals.teachers} />
        <Kpi label="Avg attendance" value={totals.attendance !== null ? `${totals.attendance}%` : "-"}
          tone={totals.attendance !== null && totals.attendance < limits.attendance ? "bad" : "good"} />
        <Kpi label="Avg marks" value={totals.marksPercent !== null ? `${totals.marksPercent}%` : "-"}
          tone={totals.marksPercent !== null && totals.marksPercent < limits.pass ? "bad" : "good"} />
        <Kpi label="At-risk students" value={totals.atRisk} tone={totals.atRisk ? "bad" : "good"} />
      </div>

      <div className="card dash-actions">
        <b>Needs your attention:</b>
        {pending.grace > 0 ? <Link to="/hod/grace">{pending.grace} grace request(s)</Link> : <span className="muted">No grace requests</span>}
        {pending.committees > 0 ? <Link to="/hod/committees">{pending.committees} committee(s) to approve</Link> : <span className="muted">No committees waiting</span>}
        {pending.openTasks > 0 ? (
          <Link to="/hod/faculty-tasks">
            {pending.openTasks} open faculty task(s){pending.overdueTasks > 0 ? `, ${pending.overdueTasks} overdue` : ""}
          </Link>
        ) : (
          <span className="muted">No open faculty tasks</span>
        )}
        {totals.atRisk > 0 && <Link to="/hod/batch">See {totals.atRisk} at-risk student(s)</Link>}
      </div>

      <div className="card">
        <h3>Classes compared</h3>
        <PercentBars
          data={classStats.map((c) => ({ label: c.label, Attendance: c.attendance, Marks: c.marksPercent, "Pass rate": c.passRate }))}
          labelKey="label"
          bars={[
            { key: "Attendance", name: "Avg attendance %", color: COLORS.brand },
            { key: "Marks", name: "Avg marks %", color: COLORS.brandLight },
            { key: "Pass rate", name: "Pass rate %", color: COLORS.warn },
          ]}
          lines={[{ y: limits.attendance, label: `${limits.attendance}%`, color: COLORS.danger }]}
        />
        <Link to="/hod/batch">Full batch performance →</Link>
      </div>
    </div>
  );
}

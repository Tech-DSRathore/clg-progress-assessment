import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api";
import { Kpi, Donut, PercentBars, COLORS } from "../../components/Charts";

// Admin home: college-wide counts
export default function AdminDashboard() {
  const [dash, setDash] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/dashboard/admin")
      .then((res) => setDash(res.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load dashboard"));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!dash) return <p>Loading...</p>;

  const { roles, pending, departments } = dash;

  return (
    <div>
      <h2>Admin Dashboard</h2>

      <div className="kpi-grid">
        <Kpi label="Students" value={roles.student} />
        <Kpi label="Teachers" value={roles.faculty + roles.hod} sub={`${roles.hod} HOD(s)`} />
        <Kpi label="Parents" value={roles.parent} />
        <Kpi label="Departments" value={departments.length} />
        <Kpi label="Classes" value={dash.classes} />
        <Kpi label="New sign-ups" value={dash.newThisWeek} sub="last 7 days" />
      </div>

      {(pending.hodApplications > 0 || pending.unassignedStudents > 0) && (
        <div className="card dash-actions">
          <b>Needs attention:</b>
          {pending.hodApplications > 0 && <Link to="/admin/hod-applications">{pending.hodApplications} HOD application(s)</Link>}
          {pending.unassignedStudents > 0 && (
            <span className="muted">{pending.unassignedStudents} student(s) not in a class yet (HODs assign them)</span>
          )}
          <Link to="/admin/registrations">See new registrations</Link>
        </div>
      )}

      <div className="dash-two">
        <div className="card">
          <h3>Users by role</h3>
          <Donut
            data={[
              { name: "Students", value: roles.student, color: COLORS.brand },
              { name: "Faculty", value: roles.faculty, color: COLORS.brandLight },
              { name: "HODs", value: roles.hod, color: COLORS.warn },
              { name: "Parents", value: roles.parent, color: COLORS.grey },
              { name: "Admins", value: roles.admin, color: COLORS.danger },
            ]}
          />
        </div>

        <div className="card">
          <h3>Students per department</h3>
          <PercentBars
            data={departments.map((d) => ({ code: d.code, Students: d.students }))}
            labelKey="code"
            bars={[{ key: "Students", name: "Students", color: COLORS.brand }]}
            height={240}
            percent={false}
          />
        </div>
      </div>

      <div className="card">
        <h3>Departments</h3>
        {departments.length === 0 ? <p className="muted">No departments yet. <Link to="/admin/departments">Add one →</Link></p> : (
          <table className="marks-table">
            <thead><tr><th>Code</th><th>Name</th><th>HOD</th><th>Students</th></tr></thead>
            <tbody>
              {departments.map((d) => (
                <tr key={d._id}>
                  <td><b>{d.code}</b></td>
                  <td>{d.name}</td>
                  <td>{d.hod || <span className="att-red">No HOD yet</span>}</td>
                  <td>{d.students}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

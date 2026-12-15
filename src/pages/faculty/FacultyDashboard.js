import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";
import { Kpi, PercentBars, MiniBar, COLORS } from "../../components/Charts";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "No due date");

// Teacher's home: my classes with live attendance + marks, and what needs action
export default function FacultyDashboard() {
  const { user } = useAuth();
  const base = user.role === "hod" ? "/hod" : "/faculty";
  const [dash, setDash] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/dashboard/faculty")
      .then((res) => setDash(res.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load dashboard"));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!dash) return <p>Loading...</p>;

  const { classes, pending, tasks, limits } = dash;
  const chartData = classes.map((c) => ({
    label: `${c.subject.code} ${c.classRoom.semester}-${c.classRoom.division}`,
    Attendance: c.attendance,
    Marks: c.marksPercent,
  }));

  return (
    <div>
      <h2>Welcome, {user.name.split(" ")[0]}</h2>

      <div className="kpi-grid">
        <Kpi label="Classes I teach" value={classes.length} />
        <Kpi label="Re-evaluations" value={pending.reeval} sub="waiting for you" tone={pending.reeval ? "warn" : undefined} />
        <Kpi label="Submissions to grade" value={pending.toGrade} tone={pending.toGrade ? "warn" : undefined} />
        <Kpi label="Tests not published" value={pending.unpublished} />
        <Kpi label="Open tasks" value={pending.tasks} sub="from your HOD" tone={pending.tasks ? "warn" : undefined} />
      </div>

      {(pending.reeval > 0 || pending.toGrade > 0 || pending.unpublished > 0) && (
        <div className="card dash-actions">
          <b>To do:</b>
          {pending.reeval > 0 && <Link to={`${base}/re-eval`}>Review {pending.reeval} re-evaluation request(s)</Link>}
          {pending.toGrade > 0 && <Link to={`${base}/submissions`}>Grade {pending.toGrade} submission(s)</Link>}
          {pending.unpublished > 0 && <Link to={`${base}/marks`}>Publish {pending.unpublished} test result(s)</Link>}
        </div>
      )}

      {classes.length === 0 ? (
        <div className="card muted">You haven't been assigned any classes yet. Your HOD will assign them.</div>
      ) : (
        <>
          <div className="card">
            <h3>My classes at a glance</h3>
            <PercentBars
              data={chartData}
              labelKey="label"
              bars={[
                { key: "Attendance", name: "Avg attendance %", color: COLORS.brand },
                { key: "Marks", name: "Avg marks %", color: COLORS.brandLight },
              ]}
              lines={[{ y: limits.attendance, label: `${limits.attendance}%`, color: COLORS.danger }]}
            />
          </div>

          <div className="class-cards">
            {classes.map((c) => (
              <div key={c._id} className="card class-card">
                <span className="badge">Sem {c.classRoom.semester} - {c.classRoom.division}</span>
                <h3 className="mono">{c.subject.code}</h3>
                <p>{c.subject.name}</p>
                <p className="muted note">{c.students} students · {c.classRoom.academicYear}</p>
                <div className="muted">Attendance</div>
                <MiniBar value={c.attendance} limit={limits.attendance} />
                <div className="muted">Marks</div>
                <MiniBar value={c.marksPercent} limit={limits.pass} />
                {c.lowAttendance > 0 && (
                  <p className="att-red">{c.lowAttendance} student(s) below {limits.attendance}%</p>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {tasks.length > 0 && (
        <div className="card">
          <h3>My open tasks</h3>
          <ul className="dash-list">
            {tasks.map((t) => (
              <li key={t._id}>
                <span>{t.title}</span>
                <span className={t.dueDate && new Date(t.dueDate) < new Date() ? "att-red" : "muted"}>{fmtDate(t.dueDate)}</span>
              </li>
            ))}
          </ul>
          {user.role === "faculty" && <Link to="/faculty/tasks">All tasks →</Link>}
        </div>
      )}
    </div>
  );
}

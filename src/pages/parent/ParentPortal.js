import { useEffect, useState } from "react";
import api from "../../api";
import { StudentOverview } from "../student/StudentDashboard";

const TITLES = { all: "Dashboard", attendance: "Attendance", marks: "Marks & Results" };

// Used for /parent, /parent/attendance and /parent/marks (only `section` changes)
export default function ParentPortal({ section = "all" }) {
  const [children, setChildren] = useState(null);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/dashboard/parent")
      .then((res) => setChildren(res.data.children))
      .catch((err) => setError(err.response?.data?.message || "Could not load"));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!children) return <p>Loading...</p>;

  if (children.length === 0) {
    return (
      <div>
        <h2>{TITLES[section]}</h2>
        <div className="card"><p>No child is linked to your account yet. Please contact the college admin.</p></div>
      </div>
    );
  }

  const child = children[Math.min(selected, children.length - 1)];

  return (
    <div>
      <h2>{TITLES[section]}</h2>

      {children.length > 1 && (
        <div className="att-tabs">
          {children.map((c, i) => (
            <button key={c.student._id} className={i === selected ? "active" : ""} onClick={() => setSelected(i)}>
              {c.student.name} {c.report?.atRisk && <span className="att-badge">!</span>}
            </button>
          ))}
        </div>
      )}

      <h3 style={{ marginBottom: 4 }}>{child.student.name}</h3>
      <StudentOverview dash={child} section={section} />
    </div>
  );
}

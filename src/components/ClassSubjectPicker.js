import { useEffect, useState } from "react";
import api from "../api";

// Calls onChange(teachingAssignment) or onChange(null)
export default function ClassSubjectPicker({ onChange }) {
  const [list, setList] = useState([]);
  const [pick, setPick] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/assessments/teaching")
      .then((res) => setList(res.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load your classes"))
      .finally(() => setLoaded(true));
  }, []);

  const choose = (id) => {
    setPick(id);
    onChange(list.find((t) => t._id === id) || null);
  };

  return (
    <div className="card att-controls">
      <label>
        Class &amp; subject
        <select value={pick} onChange={(e) => choose(e.target.value)}>
          <option value="">-- choose --</option>
          {list.map((t) => (
            <option key={t._id} value={t._id}>
              Sem {t.classRoom?.semester}-{t.classRoom?.division} · {t.subject?.code} {t.subject?.name}
            </option>
          ))}
        </select>
      </label>
      {loaded && !error && list.length === 0 && (
        <span className="muted">You are not assigned to any subject yet. Ask your HOD.</span>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
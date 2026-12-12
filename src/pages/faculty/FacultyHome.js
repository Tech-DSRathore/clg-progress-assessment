import { useEffect, useState } from "react";
import api from "../../api";
import { useAuth } from "../../context/AuthContext";

export default function FacultyHome() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/teaching")
      .then((res) => setList(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, []);

  return (
    <div>
      <h1>Welcome, {user.name.split(" ")[0]}</h1>
      <h2>My Classes</h2>
      {error && <p className="error">{error}</p>}

      {list.length === 0 ? (
        <div className="card muted">You haven't been assigned any classes yet. Your HOD will assign them.</div>
      ) : (
        <div className="class-cards">
          {list.map((a) => (
            <div key={a._id} className="card class-card">
              <span className="badge">Sem {a.classRoom?.semester} - {a.classRoom?.division}</span>
              <h3 className="mono">{a.subject?.code}</h3>
              <p>{a.subject?.name}</p>
              <p className="muted note">{a.classRoom?.academicYear}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
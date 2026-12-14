import { useEffect, useMemo, useState } from "react";
import api from "../../api";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";
const fmtDate = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const pct = (attended, total) => (total ? Math.round((attended / total) * 100) : 0);

// The 75% rule
function advice(attended, total) {
  if (!total) return { low: false, text: "No lectures yet" };
  if (attended / total < 0.75) {
    const need = 3 * total - 4 * attended; // from (A + N) / (T + N) = 0.75
    return { low: true, text: `⚠ Attend the next ${need} lecture${need > 1 ? "s" : ""} in a row to reach 75%` };
  }
  const canMiss = Math.floor((4 * attended - 3 * total) / 3); // from A / (T + k) >= 0.75
  return {
    low: false,
    text: canMiss > 0
      ? `✓ Safe: you can miss ${canMiss} lecture${canMiss > 1 ? "s" : ""} and stay at 75%`
      : "✓ Right at the limit: don't miss the next lecture",
  };
}

export default function MyAttendance() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/attendance/student")
      .then((res) => setData(res.data))
      .catch((err) => setError(errMsg(err)));
  }, []);

  const overall = useMemo(() => {
    if (!data) return null;
    const total = data.subjects.reduce((sum, s) => sum + s.total, 0);
    const attended = data.subjects.reduce((sum, s) => sum + s.attended, 0);
    return { total, attended, percent: pct(attended, total) };
  }, [data]);

  // Lowest % first: risky subjects on top
  const subjects = useMemo(
    () => (data ? [...data.subjects].sort((a, b) => a.attended / a.total - b.attended / b.total) : []),
    [data]
  );

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p>Loading...</p>;

  if (data.subjects.length === 0) {
    return (
      <div>
        <h2>My Attendance</h2>
        <div className="card"><p>No attendance has been taken for your class yet.</p></div>
      </div>
    );
  }

  const overallAdvice = advice(overall.attended, overall.total);

  return (
    <div>
      <h2>My Attendance</h2>

      {/* Overall */}
      <div className={`card att-overall ${overallAdvice.low ? "is-low" : ""}`}>
        <div className="att-big">{overall.percent}%</div>
        <div>
          <div>Overall: {overall.attended} of {overall.total} lectures attended</div>
          <div className={overallAdvice.low ? "att-red" : "att-green"}>{overallAdvice.text}</div>
        </div>
      </div>

      {/* Per subject */}
      <div className="card">
        <h3>Subject-wise</h3>
        {subjects.map((s) => {
          const p = pct(s.attended, s.total);
          const a = advice(s.attended, s.total);
          return (
            <div key={s.subject?._id} className="att-subject">
              <div className="att-subject-head">
                <span><b>{s.subject?.code}</b> {s.subject?.name}</span>
                <span>{p}% ({s.attended}/{s.total})</span>
              </div>
              <div className="att-track">
                <div className={`att-fill ${a.low ? "is-low" : ""}`} style={{ width: `${p}%` }} />
                <div className="att-mark" title="75%" />
              </div>
              <div className={`att-advice ${a.low ? "att-red" : "att-green"}`}>{a.text}</div>
            </div>
          );
        })}
      </div>

      {/* Recent absences */}
      <div className="card">
        <h3>Recent absences</h3>
        {data.recentAbsences.length === 0 ? (
          <p>No absences. Keep it up!</p>
        ) : (
          <table className="marks-table">
            <thead><tr><th>Date</th><th>Lecture</th><th>Subject</th></tr></thead>
            <tbody>
              {data.recentAbsences.map((r, i) => (
                <tr key={i}>
                  <td>{fmtDate(r.date)}</td>
                  <td>{r.lecture}</td>
                  <td>{r.subject?.code} {r.subject?.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
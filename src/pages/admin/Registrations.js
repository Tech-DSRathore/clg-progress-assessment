import { useEffect, useState } from "react";
import api from "../../api";

export default function Registrations() {
  const [list, setList] = useState([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  // The server sends them oldest first = first come, first served
  useEffect(() => {
    api
      .get("/admin/registrations")
      .then((res) => setList(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, []);

  // Keep each person's queue position (#1, #2...) even when searching
  const q = search.trim().toLowerCase();
  const shown = list
    .map((u, i) => ({ ...u, position: i + 1 }))
    .filter(
      (u) =>
        !q ||
        [u.name, u.loginId, u.email, u.personalEmail, u.phone, u.fatherName, u.motherName]
          .some((v) => String(v || "").toLowerCase().includes(q))
    );

  return (
    <div>
      <h1>Registrations</h1>
      <p className="muted">
        Everyone who signed up with a secret code, in arrival order (first come, first served).
        PIDs and college emails were assigned automatically in this order.
      </p>

      <div className="card form-row">
        <input placeholder="Search name, PID, email, phone, parent name"
               value={search} onChange={(e) => setSearch(e.target.value)} />
        <span className="muted">{shown.length} of {list.length}</span>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th><th>Signed up</th><th>PID</th><th>Name</th><th>Role</th>
              <th>Father</th><th>Mother</th><th>Phone</th>
              <th>Personal email</th><th>College email</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u._id}>
                <td className="muted">{u.position}</td>
                <td>{new Date(u.createdAt).toLocaleString("en-IN")}</td>
                <td><b className="mono">{u.loginId}</b></td>
                <td>{u.name}</td>
                <td className="cap">{u.role === "faculty" ? "teacher" : u.role}</td>
                <td>{u.fatherName}</td>
                <td>{u.motherName}</td>
                <td>{u.phone}</td>
                <td>{u.personalEmail}</td>
                <td>{u.email}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan="10" className="muted">No registrations yet</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
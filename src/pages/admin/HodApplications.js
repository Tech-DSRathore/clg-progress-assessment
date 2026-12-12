import { useEffect, useState } from "react";
import api from "../../api";

const TABS = ["pending", "approved", "rejected", ""]; // "" = all

export default function HodApplications() {
  const [apps, setApps] = useState([]);
  const [status, setStatus] = useState("pending");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api
      .get("/hod-applications", { params: status ? { status } : {} })
      .then((res) => setApps(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [status, reload]);

  async function decide(app, approve) {
    const remark = window.prompt(
      approve
        ? `Approve ${app.applicant?.name} as HOD of ${app.department?.code}? Add a remark (optional):`
        : `Reason for rejecting ${app.applicant?.name}:`
    );
    if (remark === null) return; // admin clicked Cancel

    setError("");
    setMessage("");
    setBusyId(app._id);
    try {
      const res = await api.patch(`/hod-applications/${app._id}/decision`, { approve, remark });
      setMessage(res.data.message);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h1>HOD Applications</h1>

      <div className="tabs admin-tabs">
        {TABS.map((t) => (
          <button key={t || "all"} type="button"
                  className={status === t ? "tab active" : "tab"}
                  onClick={() => setStatus(t)}>
            {t ? t[0].toUpperCase() + t.slice(1) : "All"}
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}

      {apps.length === 0 && <div className="card section-gap muted">No applications here.</div>}

      {apps.map((a) => (
        <div key={a._id} className="card app-card section-gap">
          <div className="app-head">
            <div>
              <b>{a.applicant?.name}</b>{" "}
              <span className="muted">· PID {a.applicant?.loginId} · {a.applicant?.email}</span>
            </div>
            <span className={`status ${a.status}`}>{a.status}</span>
          </div>

          <div className="app-grid">
            <span className="muted">Department</span>
            <span>
              {a.department?.code} - {a.department?.name}{" "}
              <span className="muted">
                (current HOD: {a.department?.hod?.name || "none"})
              </span>
            </span>
            <span className="muted">Experience</span>
            <span>{a.experienceYears} years</span>
            <span className="muted">Applied on</span>
            <span>{new Date(a.createdAt).toLocaleString("en-IN")}</span>
            {a.adminRemark && (
              <>
                <span className="muted">Remark</span>
                <span>{a.adminRemark}</span>
              </>
            )}
          </div>

          <p className="statement">{a.statement}</p>

          {a.status === "pending" && (
            <div className="app-actions">
              <button className="small" disabled={busyId === a._id} onClick={() => decide(a, true)}>
                Approve
              </button>
              <button className="small danger" disabled={busyId === a._id} onClick={() => decide(a, false)}>
                Reject
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
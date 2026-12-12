import { useEffect, useState } from "react";
import api from "../api";

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Always load fresh details from the server
  useEffect(() => {
    api
      .get("/auth/me")
      .then((res) => setProfile(res.data.user))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, []);

  async function copyPid() {
    await navigator.clipboard.writeText(profile.loginId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (error) return <p className="error">{error}</p>;
  if (!profile) return <p>Loading...</p>;

  return (
    <div>
      <h1>My Profile</h1>

      <div className="card pid-box">
        <span className="muted">Your PID (use it to log in)</span>
        <div className="pid-row">
          <span className="pid">{profile.loginId}</span>
          <button className="small" onClick={copyPid}>{copied ? "Copied ✓" : "Copy"}</button>
        </div>
      </div>

      <div className="card profile-grid">
        <span className="muted">Name</span>
        <span>{profile.name}</span>

        <span className="muted">Email</span>
        <span>{profile.email}</span>

        <span className="muted">Role</span>
        <span className="cap">{profile.role}</span>

        {profile.department && (
          <>
            <span className="muted">Department</span>
            <span>{profile.department.code} - {profile.department.name}</span>
          </>
        )}

        {profile.role === "student" && profile.admissionYear && (
          <>
            <span className="muted">Admission year</span>
            <span>{profile.admissionYear}</span>
          </>
        )}

        {profile.role === "parent" && (
          <>
            <span className="muted">Children</span>
            <span>
              {profile.children?.map((c) => (
                <div key={c._id}>{c.name} (PID {c.loginId})</div>
              ))}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
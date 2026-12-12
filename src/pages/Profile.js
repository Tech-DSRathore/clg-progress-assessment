import { useEffect, useState } from "react";
import api from "../api";
import ChangePassword from "../components/ChangePassword";

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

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

  // Small helper so empty fields don't show up
  const Row = ({ label, value }) =>
    value ? (
      <>
        <span className="muted">{label}</span>
        <span>{value}</span>
      </>
    ) : null;

  return (
    <div>
      <h1>My Profile</h1>

      {/* Login details given by the college */}
      <div className="card pid-box">
        <span className="muted">Your PID (use it to log in)</span>
        <div className="pid-row">
          <span className="pid">{profile.loginId}</span>
          <button className="small" onClick={copyPid}>{copied ? "Copied ✓" : "Copy"}</button>
        </div>
        <span className="muted">College email (also works for login)</span>
        <p className="college-email">{profile.email}</p>
      </div>

      {/* Personal details the user entered */}
      <div className="card profile-grid">
        <Row label="Full name" value={profile.name} />
        <Row label="Father's name" value={profile.fatherName} />
        <Row label="Mother's name" value={profile.motherName} />
        <Row label="Phone" value={profile.phone} />
        <Row label="Personal email" value={profile.personalEmail} />
        <Row label="Role" value={<span className="cap">{profile.role === "faculty" ? "teacher" : profile.role}</span>} />
        <Row
          label="Department"
          value={profile.department && `${profile.department.code} - ${profile.department.name}`}
        />
        <Row
          label="Admission year"
          value={profile.role === "student" && profile.admissionYear}
        />
        {profile.role === "parent" && profile.children?.length > 0 && (
          <>
            <span className="muted">Children</span>
            <span>
              {profile.children.map((c) => (
                <div key={c._id}>{c.name} (PID {c.loginId})</div>
              ))}
            </span>
          </>
        )}
      </div>

      {/* Change password form */}
      <ChangePassword />
    </div>
  );
}
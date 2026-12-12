import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// "Dhruv Singh Rathore" → "DS"
function initials(name = "") {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join("") || "?"
  );
}

export default function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef(null);

  // Close when clicking outside the menu or pressing Esc
  useEffect(() => {
    function handleClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    }
    function handleKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  async function copyPid() {
    await navigator.clipboard.writeText(user.loginId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="profile-menu" ref={menuRef}>
      <button
        className="avatar-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label="Open profile menu"
        aria-expanded={open}
      >
        <span className="avatar">{initials(user.name)}</span>
        <span className="caret">▾</span>
      </button>

      {open && (
        <div className="profile-dropdown">
          <div className="pd-head">
            <span className="avatar large">{initials(user.name)}</span>
            <div>
              <div className="pd-name">{user.name}</div>
              <span className="badge">{user.role}</span>
            </div>
          </div>

          <div className="pd-pid">
            <span className="muted">PID</span>
            <span className="pd-pid-value">{user.loginId}</span>
            <button className="small" onClick={copyPid}>{copied ? "Copied ✓" : "Copy"}</button>
          </div>

          <div className="pd-rows">
            <span className="muted">Email</span>
            <span>{user.email}</span>

            {user.department?.name && (
              <>
                <span className="muted">Department</span>
                <span>{user.department.code} - {user.department.name}</span>
              </>
            )}

            {user.role === "student" && user.admissionYear && (
              <>
                <span className="muted">Batch</span>
                <span>{user.admissionYear}</span>
              </>
            )}

            {user.role === "parent" && user.children?.length > 0 && (
              <>
                <span className="muted">Children</span>
                <span>
                  {user.children.map((c) => (
                    <div key={c._id}>{c.name} ({c.loginId})</div>
                  ))}
                </span>
              </>
            )}
          </div>

          <div className="pd-actions">
            <Link to="/profile" onClick={() => setOpen(false)}>View full profile</Link>
            <button className="small danger" onClick={logout}>Logout</button>
          </div>
        </div>
      )}
    </div>
  );
}
import { useState } from "react";
import { useAuth } from "../context/AuthContext";

export default function WelcomePid() {
  const { user, markPidSeen } = useAuth();
  const [copied, setCopied] = useState(false);
  const [closing, setClosing] = useState(false);

  async function copyPid() {
    await navigator.clipboard.writeText(user.loginId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function close() {
    setClosing(true);
    try {
      await markPidSeen();
    } catch {
      setClosing(false); // keep the popup open if saving failed
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal">
        <h2>🎉 Welcome to College Progress, {user.name}!</h2>

        <p className="muted">Your PID is:</p>
        <div className="pid-row">
          <span className="pid">{user.loginId}</span>
          <button className="small" onClick={copyPid}>{copied ? "Copied ✓" : "Copy"}</button>
        </div>

        <p>
          Next time, you can log in with this <b>PID</b> or your <b>email</b>.
          You can always find it again on your <b>My Profile</b> page.
        </p>

        <div className="modal-actions">
          <button onClick={close} disabled={closing}>
            {closing ? "Saving..." : "Got it"}
          </button>
        </div>
      </div>
    </div>
  );
}
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { MENU } from "../menu";
import WelcomePid from "./WelcomePid";

export default function Layout() {
  const { user, logout } = useAuth();
  const links = MENU[user.role] || [];

  return (
    <div className="layout">
      <aside className="sidebar">
        <h2>College Progress</h2>
        <nav>
          {links.map((l) => (
            <NavLink key={l.path} to={l.path} end>
              {l.label}
            </NavLink>
          ))}
          <NavLink to="/calendar">Calendar</NavLink>
          <NavLink to="/profile">My Profile</NavLink>
        </nav>
      </aside>

      <div className="main">
        <header className="topbar">
          <span>
            {user.name} <span className="muted">· PID {user.loginId}</span>{" "}
            <span className="badge">{user.role}</span>
          </span>
          <button className="small" onClick={logout}>Logout</button>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
            {!user.pidSeen && <WelcomePid />}
    </div>
  );
}
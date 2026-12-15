import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { MENU } from "../menu";
import WelcomePid from "./WelcomePid";
import ProfileMenu from "./ProfileMenu";
import NoticeBadge from "./NoticeBadge";

export default function Layout() {
  const { user } = useAuth();
  const links = MENU[user.role] || [];
  const firstName = user.name.split(" ")[0];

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
          <span className="greeting">Hello, {firstName} 👋</span>
          <ProfileMenu />
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>

      {/* First login: show the PID popup until the user clicks "Got it" */}
      {!user.pidSeen && <WelcomePid />}
    </div>
  );
}
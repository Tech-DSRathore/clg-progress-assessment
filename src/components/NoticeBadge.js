import { useEffect, useState } from "react";
import api from "../api";

export const NOTICES_CHANGED = "notices-changed";

// Call this after reading / posting / deleting a notice
export const announceNoticesChanged = () => window.dispatchEvent(new Event(NOTICES_CHANGED));

// Red unread count shown next to "Notices" in the sidebar
export default function NoticeBadge() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .get("/notices/unread-count")
        .then((res) => alive && setCount(res.data.count))
        .catch(() => {});

    load();
    window.addEventListener(NOTICES_CHANGED, load); // SUBSCRIBE
    const timer = setInterval(load, 60000);         // also refresh every minute

    return () => {
      alive = false;
      window.removeEventListener(NOTICES_CHANGED, load);
      clearInterval(timer);
    };
  }, []);

  if (!count) return null;
  return <span className="nav-badge">{count > 99 ? "99+" : count}</span>;
}
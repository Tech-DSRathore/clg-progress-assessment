import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  CartesianGrid, ReferenceLine, PieChart, Pie, Cell,
} from "recharts";

// Same colours as App.css
export const COLORS = {
  brand: "#1a6b0c",
  brandLight: "#8bbf7f",
  danger: "#b3121b",
  warn: "#d98c00",
  grey: "#9aa0a6",
};

// Small number box used on every dashboard
export function Kpi({ label, value, sub, tone }) {
  return (
    <div className={`kpi ${tone ? `kpi-${tone}` : ""}`}>
      <span>{label}</span>
      <b>{value ?? "-"}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

// Grouped bars (e.g. attendance % and marks % per subject) with target lines.
// percent={false} → plain numbers (e.g. counts) instead of 0–100 %
export function PercentBars({ data, labelKey, bars, lines = [], height = 280, percent = true }) {
  if (!data.length) return <p className="muted">No data yet.</p>;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey={labelKey} tick={{ fontSize: 12 }} />
        <YAxis domain={percent ? [0, 100] : [0, "auto"]} allowDecimals={false} tick={{ fontSize: 12 }} unit={percent ? "%" : ""} />
        <Tooltip formatter={(v) => (v === null || v === undefined ? "No data" : percent ? `${v}%` : v)} />
        <Legend />
        {lines.map((l) => (
          <ReferenceLine key={l.y} y={l.y} stroke={l.color} strokeDasharray="5 4"
            label={{ value: l.label, position: "insideTopRight", fontSize: 11, fill: l.color }} />
        ))}
        {bars.map((b) => (
          <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color} maxBarSize={38} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

// Donut chart, e.g. users by role
export function Donut({ data, height = 240 }) {
  const rows = data.filter((d) => d.value > 0);
  if (!rows.length) return <p className="muted">No data yet.</p>;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={rows} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
          {rows.map((d) => <Cell key={d.name} fill={d.color} />)}
        </Pie>
        <Tooltip />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  );
}

// Thin progress bar with % text (reuses the attendance bar styles)
export function MiniBar({ value, limit, label }) {
  const p = value ?? 0;
  const low = value !== null && value !== undefined && value < limit;
  return (
    <div className="mini-bar">
      <div className="att-track">
        <div className={`att-fill ${low ? "is-low" : ""}`} style={{ width: `${p}%` }} />
      </div>
      <span className={low ? "att-red" : ""}>{value === null || value === undefined ? "-" : `${value}%`}{label ? ` ${label}` : ""}</span>
    </div>
  );
}

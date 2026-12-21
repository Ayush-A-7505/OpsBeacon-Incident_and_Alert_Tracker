export function StatCard({ label, value, subtext, icon: Icon, tone = "" }) {
  return (
    <div className={`stat-card ${tone ? `tone-${tone}` : ""}`}>
      <div className="stat-top">
        <span>{label}</span>
        {Icon ? <Icon size={16} /> : null}
      </div>
      <div className="stat-value">{value}</div>
      {subtext ? <div className="stat-sub">{subtext}</div> : null}
    </div>
  );
}

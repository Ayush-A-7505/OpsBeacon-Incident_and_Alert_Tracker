export function EmptyState({ icon: Icon, title, message, action }) {
  return (
    <div className="empty-state">
      {Icon ? <Icon size={28} strokeWidth={1.6} /> : null}
      <h3>{title}</h3>
      {message ? <p style={{ margin: "0 0 14px", fontSize: "0.88rem" }}>{message}</p> : null}
      {action}
    </div>
  );
}

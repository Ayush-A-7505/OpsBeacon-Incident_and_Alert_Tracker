import { Activity, LayoutDashboard, ListFilter, Plus, Webhook } from "lucide-react";
import { NavLink } from "react-router-dom";

export function Layout({
  children,
  operatorName = "Operator",
  onOperatorChange,
  onOpenCreate,
  onOpenSimulate,
}) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Activity size={19} strokeWidth={2.2} />
          </div>
          <div>
            <div className="brand-name">OpsBeacon</div>
            <div className="brand-sub">Incident &amp; SLA Console</div>
          </div>
        </div>

        <nav className="nav-links" aria-label="Main navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
          >
            <LayoutDashboard size={17} />
            Dashboard
          </NavLink>
          <NavLink
            to="/incidents"
            className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
          >
            <ListFilter size={17} />
            Incidents
          </NavLink>
        </nav>

        <div className="sidebar-actions">
          <div className="form-field" style={{ marginBottom: 4 }}>
            <label
              className="form-label"
              htmlFor="sidebar-operator"
              style={{ fontSize: "0.72rem" }}
            >
              Acting as
            </label>
            <input
              id="sidebar-operator"
              className="input"
              style={{ padding: "6px 9px", fontSize: "0.82rem" }}
              value={operatorName}
              onChange={(e) => onOperatorChange?.(e.target.value)}
              placeholder="Operator name"
            />
          </div>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={onOpenCreate}
          >
            <Plus size={16} />
            New Incident
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={onOpenSimulate}
          >
            <Webhook size={16} />
            Simulate Alert
          </button>
          <div className="sidebar-note">
            MERN demo &bull; Auto deduplication &amp; SLA tracking
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="mobile-topbar">
          <div className="brand" style={{ padding: 0 }}>
            <div className="brand-icon" style={{ width: 30, height: 30 }}>
              <Activity size={16} />
            </div>
            <span className="brand-name">OpsBeacon</span>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `btn btn-sm ${isActive ? "btn-primary" : "btn-ghost"}`
              }
            >
              Dashboard
            </NavLink>
            <NavLink
              to="/incidents"
              className={({ isActive }) =>
                `btn btn-sm ${isActive ? "btn-primary" : "btn-ghost"}`
              }
            >
              Incidents
            </NavLink>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenCreate}
              aria-label="Create incident"
            >
              <Plus size={15} />
            </button>
          </div>
        </header>

        <main className="page-container">{children}</main>
      </div>
    </div>
  );
}

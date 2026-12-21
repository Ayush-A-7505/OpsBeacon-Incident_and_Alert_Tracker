import { useCallback, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { IncidentModal } from "./components/IncidentModal.jsx";
import { Layout } from "./components/Layout.jsx";
import { SimulateAlertModal } from "./components/SimulateAlertModal.jsx";
import { ToastStack } from "./components/Toast.jsx";
import { DashboardPage } from "./pages/DashboardPage.jsx";
import { IncidentDetailPage } from "./pages/IncidentDetailPage.jsx";
import { IncidentsPage } from "./pages/IncidentsPage.jsx";

export default function App() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [showCreate, setShowCreate] = useState(false);
  const [showSimulate, setShowSimulate] = useState(false);
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message, tone = "success") => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  const bumpRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  return (
    <Layout
      onOpenCreate={() => setShowCreate(true)}
      onOpenSimulate={() => setShowSimulate(true)}
    >
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage
              refreshKey={refreshKey}
              onOpenSimulate={() => setShowSimulate(true)}
            />
          }
        />
        <Route
          path="/incidents"
          element={
            <IncidentsPage
              refreshKey={refreshKey}
              onOpenCreate={() => setShowCreate(true)}
              onOpenSimulate={() => setShowSimulate(true)}
            />
          }
        />
        <Route
          path="/incidents/:id"
          element={
            <IncidentDetailPage
              notify={notify}
              onDataChanged={bumpRefresh}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {showCreate ? (
        <IncidentModal
          onClose={() => setShowCreate(false)}
          onSaved={(result) => {
            setShowCreate(false);
            bumpRefresh();
            notify(
              result.message,
              result.deduplicated ? "dedup" : "success"
            );
          }}
        />
      ) : null}

      {showSimulate ? (
        <SimulateAlertModal
          onClose={() => setShowSimulate(false)}
          onAlertSent={(result) => {
            bumpRefresh();
            notify(
              result.message,
              result.deduplicated ? "dedup" : "success"
            );
          }}
        />
      ) : null}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </Layout>
  );
}

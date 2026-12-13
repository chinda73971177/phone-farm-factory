import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { Shell } from "./components/Shell";
import { LoginPage } from "./pages/LoginPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PhonesPage } from "./pages/PhonesPage";
import { CreatePhonePage } from "./pages/CreatePhonePage";
import { ImagesPage } from "./pages/ImagesPage";
import { ProfilesPage } from "./pages/ProfilesPage";
import { AppsPage } from "./pages/AppsPage";
import { NetworksPage } from "./pages/NetworksPage";
import { StoragePage } from "./pages/StoragePage";
import { SnapshotsPage } from "./pages/SnapshotsPage";
import { BackupsPage } from "./pages/BackupsPage";
import { TasksPage } from "./pages/TasksPage";
import { MonitoringPage } from "./pages/MonitoringPage";
import { UsersPage } from "./pages/UsersPage";
import { AgentsPage } from "./pages/AgentsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { PhoneConsolePage } from "./pages/PhoneConsolePage";

function Private({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <Private>
            <Shell>
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/phones" element={<PhonesPage />} />
                <Route path="/phones/create" element={<CreatePhonePage />} />
                <Route path="/phones/:id/console" element={<PhoneConsolePage />} />
                <Route path="/images" element={<ImagesPage />} />
                <Route path="/profiles" element={<ProfilesPage />} />
                <Route path="/apps" element={<AppsPage />} />
                <Route path="/networks" element={<NetworksPage />} />
                <Route path="/storage" element={<StoragePage />} />
                <Route path="/snapshots" element={<SnapshotsPage />} />
                <Route path="/backups" element={<BackupsPage />} />
                <Route path="/tasks" element={<TasksPage />} />
                <Route path="/monitoring" element={<MonitoringPage />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/agents" element={<AgentsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Routes>
            </Shell>
          </Private>
        }
      />
    </Routes>
  );
}

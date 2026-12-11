import { createBrowserRouter } from "react-router";
import { Shell } from "./components/Shell";
import { ProjectLayout } from "./components/ProjectLayout";
import { LoginPage, RequireAuth, RootRedirect } from "./routes/Login";
import { Home } from "./routes/Home";
import { ProjectsPage } from "./routes/TeamOverview";
import { DeploymentsPage } from "./routes/Deployments";
import { LogsPage } from "./routes/Logs";
import { AnalyticsPage } from "./routes/Analytics";
import { DomainsPage } from "./routes/Domains";
import { UsagePage } from "./routes/Usage";
import { TeamSettings } from "./routes/TeamSettings";
import { StoragePage } from "./routes/Storage";
import { FirewallPage } from "./routes/Firewall";
import { ProjectOverview } from "./routes/ProjectOverview";
import { DeploymentDetail } from "./routes/DeploymentDetail";
import { ProjectSettings } from "./routes/ProjectSettings";
import { NewProject, ImportProject } from "./routes/NewProject";
import { NotFound } from "./routes/NotFound";
import { RecentsPage } from "./routes/Recents";

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/", element: <RequireAuth><RootRedirect /></RequireAuth> },
  {
    path: "/new",
    element: <RequireAuth><Shell /></RequireAuth>,
    children: [
      { index: true, element: <NewProject /> },
      { path: "import", element: <ImportProject /> },
    ],
  },
  {
    path: "/:team",
    element: <RequireAuth><Shell /></RequireAuth>,
    children: [
      { index: true, element: <Home /> },
      { path: "projects", element: <ProjectsPage /> },
      { path: "recents", element: <RecentsPage /> },
      { path: "deployments", element: <DeploymentsPage /> },
      { path: "logs", element: <LogsPage /> },
      { path: "analytics", element: <AnalyticsPage /> },
      { path: "storage", element: <StoragePage /> },
      { path: "domains", element: <DomainsPage /> },
      { path: "firewall", element: <FirewallPage /> },
      { path: "usage", element: <UsagePage /> },
      { path: "settings/*", element: <TeamSettings /> },
      {
        path: ":project",
        element: <ProjectLayout />,
        children: [
          { index: true, element: <ProjectOverview /> },
          { path: "deployments", element: <DeploymentsPage /> },
          { path: "deployments/:deployment", element: <DeploymentDetail /> },
          { path: "analytics", element: <AnalyticsPage /> },
          { path: "logs", element: <LogsPage /> },
          { path: "domains", element: <DomainsPage /> },
          { path: "storage", element: <StoragePage /> },
          { path: "settings", element: <ProjectSettings /> },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

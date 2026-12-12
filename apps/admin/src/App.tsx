import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Content from "./pages/Content";
import PaperEditor from "./pages/PaperEditor";
import Classes from "./pages/Classes";
import Users from "./pages/Users";
import ImportPage from "./pages/ImportPage";
import { Spinner } from "./components/ui";

function Protected({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Checking session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "STUDENT") return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== "ADMIN") return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/content" element={<Content />} />
        <Route path="/content/papers/:id" element={<PaperEditor />} />
        <Route path="/classes" element={<Classes />} />
        <Route path="/import" element={<ImportPage />} />
        <Route
          path="/users"
          element={
            <Protected adminOnly>
              <Users />
            </Protected>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

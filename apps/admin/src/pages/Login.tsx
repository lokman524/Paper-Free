import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ErrorBanner } from "../components/ui";

export default function Login() {
  const { user, login, logout } = useAuth();
  const navigate = useNavigate();
  const isDev = import.meta.env.DEV;
  const [email, setEmail] = useState(isDev ? "admin@paperfree.local" : "");
  const [password, setPassword] = useState(isDev ? "Admin123!" : "");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  if (user && user.role !== "STUDENT") return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-screen">
      <div className="hidden flex-1 flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <div className="text-2xl font-bold">Paper-Free</div>
        <div>
          <h1 className="text-5xl font-bold leading-tight">The school exam platform that keeps everything in one place.</h1>
          <p className="mt-6 max-w-lg text-lg text-slate-300">
            Manage subjects, papers and questions, track class progress, and give students a clean practice experience.
          </p>
        </div>
        <p className="text-sm text-slate-400">Paper-Free · Admin console</p>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md">
          <h2 className="text-3xl font-bold text-slate-900">Sign in</h2>
          <p className="mt-2 text-sm text-slate-500">Use your school admin or teacher account.</p>

          <form
            className="mt-8 space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setError(null);
              try {
                const nextUser = await login(email.trim(), password);
                if (nextUser.role === "STUDENT") {
                  await logout();
                  setError(new Error("Student accounts use the Paper-Free mobile app."));
                  return;
                }
                navigate("/", { replace: true });
              } catch (err) {
                setError(err);
              } finally {
                setBusy(false);
              }
            }}
          >
            <ErrorBanner error={error} />
            <div>
              <label className="label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <button className="btn-primary w-full" type="submit" disabled={busy}>
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </form>

          {isDev && (
            <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
              <p className="font-semibold text-slate-700">Demo accounts</p>
              <p className="mt-2">Admin: admin@paperfree.local / Admin123!</p>
              <p>Teacher: teacher@paperfree.local / Teacher123!</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

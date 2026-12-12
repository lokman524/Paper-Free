import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { BookOpen, GraduationCap, LayoutDashboard, LogOut, School, Upload, Users } from "lucide-react";
import { useAuth } from "../lib/auth";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
    isActive ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
  }`;

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "ADMIN";

  return (
    <div className="min-h-screen bg-paper">
      <aside className="fixed inset-y-0 left-0 w-64 border-r border-slate-200 bg-white px-4 py-6">
        <div className="mb-8 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white">
            P
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Paper-Free</p>
            <p className="text-xs text-slate-500">School admin</p>
          </div>
        </div>

        <nav className="space-y-1">
          <NavLink to="/" end className={linkClass}>
            <LayoutDashboard size={18} /> Dashboard
          </NavLink>
          <NavLink to="/content" className={linkClass}>
            <BookOpen size={18} /> Content
          </NavLink>
          <NavLink to="/classes" className={linkClass}>
            <School size={18} /> Classes
          </NavLink>
          <NavLink to="/import" className={linkClass}>
            <Upload size={18} /> Import
          </NavLink>
          {isAdmin && (
            <NavLink to="/users" className={linkClass}>
              <Users size={18} /> Users
            </NavLink>
          )}
        </nav>

        <div className="absolute inset-x-4 bottom-6">
          <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="truncate text-sm font-semibold text-slate-800">{user?.name}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
            <span className="badge mt-2 bg-slate-200 text-slate-700">{user?.role}</span>
          </div>
          <button
            className="btn-secondary w-full"
            onClick={async () => {
              await logout();
              navigate("/login");
            }}
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      <main className="ml-64 min-h-screen p-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

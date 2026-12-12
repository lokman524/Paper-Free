import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, Search } from "lucide-react";
import type { AdminUser } from "@paper-free/shared";
import { api } from "../lib/api";
import { ErrorBanner, Modal, PageHeader, Spinner } from "../components/ui";

export default function Users() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [resetUser, setResetUser] = useState<AdminUser | null>(null);

  const usersQuery = useQuery({
    queryKey: ["admin-users", search],
    queryFn: () => api<{ users: AdminUser[] }>(`/admin/users?search=${encodeURIComponent(search)}`),
  });

  const createUser = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api("/admin/users", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      setShowCreate(false);
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
  });

  const resetPassword = useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      api(`/admin/users/${id}/reset-password`, { method: "POST", body: JSON.stringify({ password }) }),
    onSuccess: () => {
      setResetUser(null);
      alert("Password reset. Share the new password with the user.");
    },
  });

  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      api(`/admin/users/${id}/role`, { method: "PATCH", body: JSON.stringify({ role }) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Admins, teachers and student accounts."
        actions={
          <button className="btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={16} /> New user
          </button>
        }
      />
      <ErrorBanner error={usersQuery.error || createUser.error || resetPassword.error || changeRole.error} />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
        <Search size={18} className="text-slate-400" />
        <input
          className="w-full border-0 bg-transparent text-sm outline-none"
          placeholder="Search by name or email..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {usersQuery.isLoading ? (
        <Spinner />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <table className="w-full">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-2">User</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Created</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {usersQuery.data?.users.map((user) => (
                <tr key={user.id}>
                  <td className="table-cell">
                    <p className="font-medium text-slate-800">{user.name}</p>
                    <p className="text-xs text-slate-500">{user.email}</p>
                  </td>
                  <td className="table-cell">
                    <select
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      value={user.role}
                      onChange={(event) => changeRole.mutate({ id: user.id, role: event.target.value })}
                    >
                      <option value="STUDENT">Student</option>
                      <option value="TEACHER">Teacher</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </td>
                  <td className="table-cell text-slate-500">{new Date(user.createdAt).toLocaleDateString()}</td>
                  <td className="table-cell text-right">
                    <button className="btn-secondary" onClick={() => setResetUser(user)}>
                      <KeyRound size={14} /> Reset password
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <Modal title="New user" onClose={() => setShowCreate(false)}>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              createUser.mutate({
                name: String(form.get("name") ?? ""),
                email: String(form.get("email") ?? ""),
                password: String(form.get("password") ?? ""),
                role: String(form.get("role") ?? "STUDENT"),
              });
            }}
          >
            <div>
              <label className="label">Name</label>
              <input className="input" name="name" required />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" name="email" type="email" required />
            </div>
            <div>
              <label className="label">Temporary password</label>
              <input className="input" name="password" minLength={8} required />
            </div>
            <div>
              <label className="label">Role</label>
              <select className="input" name="role" defaultValue="STUDENT">
                <option value="STUDENT">Student</option>
                <option value="TEACHER">Teacher</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </button>
              <button className="btn-primary" disabled={createUser.isPending}>
                Create user
              </button>
            </div>
          </form>
        </Modal>
      )}

      {resetUser && (
        <Modal title={`Reset password — ${resetUser.name}`} onClose={() => setResetUser(null)}>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              resetPassword.mutate({ id: resetUser.id, password: String(form.get("password") ?? "") });
            }}
          >
            <div>
              <label className="label">New password</label>
              <input className="input" name="password" minLength={8} required />
            </div>
            <p className="text-xs text-slate-500">All existing sessions for this user will be signed out.</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setResetUser(null)}>
                Cancel
              </button>
              <button className="btn-primary" disabled={resetPassword.isPending}>
                Reset password
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, School, Trash2, UserPlus } from "lucide-react";
import type { AdminClass, AdminUser } from "@paper-free/shared";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ErrorBanner, Modal, PageHeader, Spinner } from "../components/ui";

interface ClassAnalytics {
  class: { id: string; name: string; joinCode: string };
  students: Array<{ id: string; name: string; email: string; attempts: number; answered: number; correct: number; accuracy: number }>;
  totals: { attempts: number; answered: number; correct: number };
}

export default function Classes() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [showCreate, setShowCreate] = useState(false);
  const [activeClass, setActiveClass] = useState<AdminClass | null>(null);

  const classesQuery = useQuery({
    queryKey: ["admin-classes"],
    queryFn: () => api<{ classes: AdminClass[] }>("/admin/classes"),
  });

  const teachersQuery = useQuery({
    queryKey: ["admin-teachers"],
    queryFn: () => api<{ users: AdminUser[] }>("/admin/users?role=TEACHER"),
    enabled: isAdmin,
  });

  const createClass = useMutation({
    mutationFn: (input: { name: string; teacherId?: string }) =>
      api("/admin/classes", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => {
      setShowCreate(false);
      void queryClient.invalidateQueries({ queryKey: ["admin-classes"] });
    },
  });

  const rotate = useMutation({
    mutationFn: (id: string) => api<{ joinCode: string }>(`/admin/classes/${id}/rotate-code`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-classes"] });
      if (activeClass) void queryClient.invalidateQueries({ queryKey: ["admin-class-analytics", activeClass.id] });
    },
  });

  const deleteClass = useMutation({
    mutationFn: (id: string) => api(`/admin/classes/${id}`, { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin-classes"] }),
  });

  if (classesQuery.isLoading) return <Spinner />;

  return (
    <div>
      <PageHeader
        title="Classes"
        subtitle="Join codes, students and class progress."
        actions={
          <button className="btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={16} /> New class
          </button>
        }
      />
      <ErrorBanner error={classesQuery.error || createClass.error || rotate.error || deleteClass.error} />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {classesQuery.data?.classes.map((entry) => (
          <div key={entry.id} className="card">
            <div className="flex items-start justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <School size={20} />
              </div>
              <span className="badge bg-slate-100 text-slate-600">{entry.studentCount} students</span>
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">{entry.name}</h2>
            <p className="text-sm text-slate-500">{entry.teacherName ?? "No teacher assigned"}</p>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 p-3">
              <div>
                <p className="text-xs text-slate-500">Join code</p>
                <p className="font-mono text-lg font-bold tracking-widest text-slate-900">{entry.joinCode}</p>
              </div>
              <button className="btn-secondary" onClick={() => rotate.mutate(entry.id)} title="Rotate join code">
                <KeyRound size={16} />
              </button>
            </div>

            <div className="mt-4 flex gap-2">
              <button className="btn-secondary flex-1" onClick={() => setActiveClass(entry)}>
                View class
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  if (confirm(`Delete ${entry.name}?`)) deleteClass.mutate(entry.id);
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
        {!classesQuery.data?.classes.length && (
          <div className="card md:col-span-2 xl:col-span-3 py-16 text-center text-slate-500">
            No classes yet. Create one and share its join code with students.
          </div>
        )}
      </div>

      {showCreate && (
        <Modal title="New class" onClose={() => setShowCreate(false)}>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const teacherId = String(form.get("teacherId") ?? "");
              createClass.mutate({
                name: String(form.get("name") ?? ""),
                teacherId: teacherId || undefined,
              });
            }}
          >
            <div>
              <label className="label">Class name</label>
              <input className="input" name="name" placeholder="Form 6A — DSE 2026" required />
            </div>
            {isAdmin && (
              <div>
                <label className="label">Teacher (optional)</label>
                <select className="input" name="teacherId" defaultValue="">
                  <option value="">Unassigned</option>
                  {teachersQuery.data?.users.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.name} ({teacher.email})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </button>
              <button className="btn-primary" disabled={createClass.isPending}>
                Create class
              </button>
            </div>
          </form>
        </Modal>
      )}

      {activeClass && <ClassDetailPanel entry={activeClass} onClose={() => setActiveClass(null)} />}
    </div>
  );
}

function ClassDetailPanel({ entry, onClose }: { entry: AdminClass; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");

  const analyticsQuery = useQuery({
    queryKey: ["admin-class-analytics", entry.id],
    queryFn: () => api<ClassAnalytics>(`/admin/analytics/classes/${entry.id}`),
  });

  const addStudent = useMutation({
    mutationFn: () =>
      api(`/admin/classes/${entry.id}/students`, {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      }),
    onSuccess: () => {
      setEmail("");
      void queryClient.invalidateQueries({ queryKey: ["admin-class-analytics", entry.id] });
      void queryClient.invalidateQueries({ queryKey: ["admin-classes"] });
    },
  });

  const removeStudent = useMutation({
    mutationFn: (studentId: string) =>
      api(`/admin/classes/${entry.id}/students/${studentId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-class-analytics", entry.id] });
      void queryClient.invalidateQueries({ queryKey: ["admin-classes"] });
    },
  });

  const data = analyticsQuery.data;

  return (
    <Modal title={entry.name} onClose={onClose} wide>
      <ErrorBanner error={analyticsQuery.error || addStudent.error || removeStudent.error} />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Students</p>
          <p className="text-xl font-bold">{data?.students.length ?? entry.studentCount}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Attempts</p>
          <p className="text-xl font-bold">{data?.totals.attempts ?? 0}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Questions answered</p>
          <p className="text-xl font-bold">{data?.totals.answered ?? 0}</p>
        </div>
      </div>

      <form
        className="mb-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          addStudent.mutate();
        }}
      >
        <input
          className="input"
          placeholder="student@email.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          type="email"
          required
        />
        <button className="btn-primary shrink-0" disabled={addStudent.isPending}>
          <UserPlus size={16} /> Add
        </button>
      </form>

      {analyticsQuery.isLoading ? (
        <Spinner />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-2">Student</th>
                <th className="px-4 py-2">Attempts</th>
                <th className="px-4 py-2">Accuracy</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {data?.students.map((student) => (
                <tr key={student.id}>
                  <td className="table-cell">
                    <p className="font-medium text-slate-800">{student.name}</p>
                    <p className="text-xs text-slate-500">{student.email}</p>
                  </td>
                  <td className="table-cell">{student.attempts}</td>
                  <td className="table-cell">{student.accuracy}%</td>
                  <td className="table-cell text-right">
                    <button
                      className="text-xs font-semibold text-red-600 hover:underline"
                      onClick={() => {
                        if (confirm(`Remove ${student.name} from this class?`)) removeStudent.mutate(student.id);
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
              {!data?.students.length && (
                <tr>
                  <td className="table-cell text-slate-500" colSpan={4}>
                    No students have joined yet. Share code {entry.joinCode}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

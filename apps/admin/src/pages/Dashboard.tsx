import { useQuery } from "@tanstack/react-query";
import { BookOpen, CheckCircle2, FileText, GraduationCap, School, Users } from "lucide-react";
import type { AdminStats } from "@paper-free/shared";
import { api } from "../lib/api";
import { PageHeader, Spinner, ErrorBanner } from "../components/ui";
import { useAuth } from "../lib/auth";

export default function Dashboard() {
  const { user } = useAuth();
  const statsQuery = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => api<{ stats: AdminStats }>("/admin/stats"),
  });

  if (statsQuery.isLoading) return <Spinner />;

  const stats = statsQuery.data?.stats;
  const cards = [
    { label: "Students", value: stats?.students ?? 0, icon: GraduationCap, tone: "bg-blue-50 text-blue-700" },
    { label: "Teachers", value: stats?.teachers ?? 0, icon: Users, tone: "bg-violet-50 text-violet-700" },
    { label: "Subjects", value: stats?.subjects ?? 0, icon: School, tone: "bg-amber-50 text-amber-700" },
    { label: "Papers", value: stats?.papers ?? 0, icon: BookOpen, tone: "bg-emerald-50 text-emerald-700" },
    { label: "Questions", value: stats?.questions ?? 0, icon: FileText, tone: "bg-rose-50 text-rose-700" },
    { label: "Accuracy", value: `${stats?.accuracy ?? 0}%`, icon: CheckCircle2, tone: "bg-teal-50 text-teal-700" },
  ];

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${user?.name?.split(" ")[0] ?? "there"}`}
        subtitle="Here is what is happening across the school."
      />
      <ErrorBanner error={statsQuery.error} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="card">
            <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${card.tone}`}>
              <card.icon size={22} />
            </div>
            <p className="text-3xl font-bold text-slate-900">{card.value}</p>
            <p className="mt-1 text-sm text-slate-500">{card.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="text-lg font-semibold text-slate-900">Attempts</h2>
          <p className="mt-1 text-sm text-slate-500">Quiz activity across all students.</p>
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-2xl font-bold text-slate-900">{stats?.attempts ?? 0}</p>
              <p className="text-xs text-slate-500">Started</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-2xl font-bold text-slate-900">{stats?.completedAttempts ?? 0}</p>
              <p className="text-xs text-slate-500">Completed</p>
            </div>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-slate-900">Quick start</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            <li>1. Create a subject under Content.</li>
            <li>2. Add a paper and its questions.</li>
            <li>3. Publish the paper so students can see it.</li>
            <li>4. Share the class join code from the Classes page.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

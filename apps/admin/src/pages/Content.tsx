import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { BookOpen, Plus } from "lucide-react";
import type { PaperSummary, Subject } from "@paper-free/shared";
import { api } from "../lib/api";
import { EmptyState, ErrorBanner, Modal, PageHeader, Spinner } from "../components/ui";

export default function Content() {
  const queryClient = useQueryClient();
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [showPaperModal, setShowPaperModal] = useState(false);

  const subjectsQuery = useQuery({
    queryKey: ["admin-subjects"],
    queryFn: () => api<{ subjects: Subject[] }>("/admin/subjects"),
  });

  const subjects = subjectsQuery.data?.subjects ?? [];
  const activeSubjectId = selectedSubjectId ?? subjects[0]?.id ?? null;

  const papersQuery = useQuery({
    queryKey: ["admin-papers", activeSubjectId],
    queryFn: () =>
      api<{ papers: PaperSummary[] }>(`/admin/papers?subjectId=${encodeURIComponent(activeSubjectId!)}`),
    enabled: Boolean(activeSubjectId),
  });

  const createSubject = useMutation({
    mutationFn: (body: { code: string; nameZh: string; nameEn: string }) =>
      api("/admin/subjects", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      setShowSubjectModal(false);
      void queryClient.invalidateQueries({ queryKey: ["admin-subjects"] });
    },
  });

  const createPaper = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api("/admin/papers", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      setShowPaperModal(false);
      void queryClient.invalidateQueries({ queryKey: ["admin-papers"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
  });

  if (subjectsQuery.isLoading) return <Spinner />;

  return (
    <div>
      <PageHeader
        title="Content"
        subtitle="Subjects, exam papers and their questions."
        actions={
          <>
            <button className="btn-secondary" onClick={() => setShowSubjectModal(true)}>
              <Plus size={16} /> Subject
            </button>
            <button
              className="btn-primary"
              onClick={() => setShowPaperModal(true)}
              disabled={!activeSubjectId}
            >
              <Plus size={16} /> Paper
            </button>
          </>
        }
      />

      <ErrorBanner error={subjectsQuery.error || papersQuery.error || createSubject.error || createPaper.error} />

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="card h-fit p-3">
          <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Subjects</p>
          <div className="space-y-1">
            {subjects.map((subject) => (
              <button
                key={subject.id}
                onClick={() => setSelectedSubjectId(subject.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
                  subject.id === activeSubjectId
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>
                  <span className="font-medium">{subject.nameEn}</span>
                  <span className="ml-2 text-xs opacity-70">{subject.code}</span>
                </span>
                <span className="text-xs opacity-70">{subject.paperCount ?? 0}</span>
              </button>
            ))}
            {!subjects.length && <p className="p-3 text-sm text-slate-500">No subjects yet.</p>}
          </div>
        </aside>

        <section>
          {papersQuery.isLoading ? (
            <Spinner />
          ) : !papersQuery.data?.papers.length ? (
            <EmptyState
              title="No papers yet"
              description="Create the first paper for this subject, then add questions to it."
              action={
                <button className="btn-primary" onClick={() => setShowPaperModal(true)}>
                  <Plus size={16} /> New paper
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {papersQuery.data.papers.map((paper) => (
                <Link
                  key={paper.id}
                  to={`/content/papers/${paper.id}`}
                  className="card flex items-center justify-between gap-4 transition hover:border-slate-300"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      <BookOpen size={20} />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{paper.titleEn}</p>
                      <p className="text-sm text-slate-500">
                        {paper.titleZh} · {paper.year ?? "No year"} · {paper.questionCount} questions ·{" "}
                        {paper.durationMinutes} min
                      </p>
                    </div>
                  </div>
                  <span className={`badge ${paper.published ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                    {paper.published ? "Published" : "Draft"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {showSubjectModal && (
        <Modal title="New subject" onClose={() => setShowSubjectModal(false)}>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              createSubject.mutate({
                code: String(form.get("code") ?? ""),
                nameZh: String(form.get("nameZh") ?? ""),
                nameEn: String(form.get("nameEn") ?? ""),
              });
            }}
          >
            <div>
              <label className="label">Code</label>
              <input className="input" name="code" placeholder="MATH" required />
            </div>
            <div>
              <label className="label">English name</label>
              <input className="input" name="nameEn" placeholder="Mathematics" required />
            </div>
            <div>
              <label className="label">Chinese name</label>
              <input className="input" name="nameZh" placeholder="數學" required />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setShowSubjectModal(false)}>
                Cancel
              </button>
              <button className="btn-primary" disabled={createSubject.isPending}>
                Create subject
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showPaperModal && activeSubjectId && (
        <Modal title="New paper" onClose={() => setShowPaperModal(false)} wide>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              createPaper.mutate({
                subjectId: activeSubjectId,
                titleEn: String(form.get("titleEn") ?? ""),
                titleZh: String(form.get("titleZh") ?? ""),
                year: form.get("year") ? Number(form.get("year")) : null,
                source: String(form.get("source") ?? "") || null,
                durationMinutes: Number(form.get("durationMinutes") ?? 60),
                language: String(form.get("language") ?? "EN"),
                markingMode: String(form.get("markingMode") ?? "END"),
                published: false,
              });
            }}
          >
            <div className="sm:col-span-2">
              <label className="label">English title</label>
              <input className="input" name="titleEn" required />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Chinese title</label>
              <input className="input" name="titleZh" required />
            </div>
            <div>
              <label className="label">Year</label>
              <input className="input" name="year" type="number" min="1900" max="2100" />
            </div>
            <div>
              <label className="label">Source</label>
              <input className="input" name="source" placeholder="DSE / school mock" />
            </div>
            <div>
              <label className="label">Duration (minutes)</label>
              <input className="input" name="durationMinutes" type="number" defaultValue={60} min="1" required />
            </div>
            <div>
              <label className="label">Language</label>
              <select className="input" name="language" defaultValue="EN">
                <option value="EN">English</option>
                <option value="ZH_HK">Traditional Chinese</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label">Long-answer self-marking</label>
              <select className="input" name="markingMode" defaultValue="END">
                <option value="END">At the end of the quiz</option>
                <option value="IMMEDIATE">Immediately after each answer</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" className="btn-secondary" onClick={() => setShowPaperModal(false)}>
                Cancel
              </button>
              <button className="btn-primary" disabled={createPaper.isPending}>
                Create paper
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

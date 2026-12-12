import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowUp, Image as ImageIcon, Plus, Trash2 } from "lucide-react";
import type { AdminPaperDetail, AdminQuestion } from "@paper-free/shared";
import { api, uploadImage } from "../lib/api";
import { ErrorBanner, Modal, PageHeader, Spinner } from "../components/ui";

type ImageField = "imageKey" | "answerImageKey" | "schemeImageKey";

export default function PaperEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminQuestion | "new" | null>(null);

  const paperQuery = useQuery({
    queryKey: ["admin-paper", id],
    queryFn: () => api<{ paper: AdminPaperDetail }>(`/admin/papers/${id}`),
    enabled: Boolean(id),
  });

  const paper = paperQuery.data?.paper;

  const updatePaper = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`/admin/papers/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-paper", id] });
      void queryClient.invalidateQueries({ queryKey: ["admin-papers"] });
    },
  });

  const deletePaper = useMutation({
    mutationFn: () => api(`/admin/papers/${id}`, { method: "DELETE" }),
    onSuccess: () => navigate("/content"),
  });

  const deleteQuestion = useMutation({
    mutationFn: (questionId: string) => api(`/admin/questions/${questionId}`, { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin-paper", id] }),
  });

  const reorder = useMutation({
    mutationFn: (questionIds: string[]) =>
      api(`/admin/papers/${id}/questions/reorder`, {
        method: "POST",
        body: JSON.stringify({ questionIds }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin-paper", id] }),
  });

  const [meta, setMeta] = useState({
    titleEn: "",
    titleZh: "",
    year: "",
    source: "",
    durationMinutes: "60",
    language: "EN",
    markingMode: "END",
    published: false,
  });

  useEffect(() => {
    if (!paper) return;
    setMeta({
      titleEn: paper.titleEn,
      titleZh: paper.titleZh,
      year: paper.year?.toString() ?? "",
      source: paper.source ?? "",
      durationMinutes: String(paper.durationMinutes),
      language: paper.language,
      markingMode: paper.markingMode,
      published: paper.published,
    });
  }, [paper?.id]);

  const totalMarks = useMemo(
    () => paper?.questions.reduce((sum, question) => sum + question.marks, 0) ?? 0,
    [paper?.questions]
  );

  if (paperQuery.isLoading) return <Spinner />;
  if (paperQuery.error) return <ErrorBanner error={paperQuery.error} />;
  if (!paper) return null;

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const next = [...paper.questions];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    reorder.mutate(next.map((question) => question.id));
  };

  return (
    <div>
      <PageHeader
        title={paper.titleEn}
        subtitle={`${paper.subject?.nameEn ?? ""} · ${paper.questionCount} questions · ${totalMarks} marks`}
        actions={
          <>
            <button className="btn-secondary" onClick={() => navigate("/content")}>
              <ArrowLeft size={16} /> Back
            </button>
            <button
              className="btn-secondary"
              onClick={async () => {
                const data = await api(`/admin/export/papers/${paper.id}`);
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = `${paper.titleEn.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`;
                link.click();
                URL.revokeObjectURL(url);
              }}
            >
              Export
            </button>
            <button className="btn-primary" onClick={() => setEditing("new")}>
              <Plus size={16} /> Question
            </button>
          </>
        }
      />

      <ErrorBanner error={paperQuery.error || updatePaper.error || deletePaper.error || deleteQuestion.error || reorder.error} />

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <section className="card h-fit">
          <h2 className="text-lg font-semibold text-slate-900">Paper settings</h2>
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              updatePaper.mutate({
                titleEn: meta.titleEn,
                titleZh: meta.titleZh,
                year: meta.year ? Number(meta.year) : null,
                source: meta.source || null,
                durationMinutes: Number(meta.durationMinutes),
                language: meta.language,
                markingMode: meta.markingMode,
                published: meta.published,
              });
            }}
          >
            <div>
              <label className="label">English title</label>
              <input className="input" value={meta.titleEn} onChange={(event) => setMeta({ ...meta, titleEn: event.target.value })} required />
            </div>
            <div>
              <label className="label">Chinese title</label>
              <input className="input" value={meta.titleZh} onChange={(event) => setMeta({ ...meta, titleZh: event.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Year</label>
                <input className="input" type="number" value={meta.year} onChange={(event) => setMeta({ ...meta, year: event.target.value })} />
              </div>
              <div>
                <label className="label">Duration (min)</label>
                <input className="input" type="number" value={meta.durationMinutes} onChange={(event) => setMeta({ ...meta, durationMinutes: event.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Source</label>
              <input className="input" value={meta.source} onChange={(event) => setMeta({ ...meta, source: event.target.value })} />
            </div>
            <div>
              <label className="label">Language</label>
              <select className="input" value={meta.language} onChange={(event) => setMeta({ ...meta, language: event.target.value })}>
                <option value="EN">English</option>
                <option value="ZH_HK">Traditional Chinese</option>
              </select>
            </div>
            <div>
              <label className="label">Self-marking</label>
              <select className="input" value={meta.markingMode} onChange={(event) => setMeta({ ...meta, markingMode: event.target.value })}>
                <option value="END">At the end</option>
                <option value="IMMEDIATE">Immediately</option>
              </select>
            </div>
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm">
              <input type="checkbox" checked={meta.published} onChange={(event) => setMeta({ ...meta, published: event.target.checked })} />
              Published (visible to students)
            </label>
            <button className="btn-primary w-full" disabled={updatePaper.isPending}>
              Save paper
            </button>
            <button
              type="button"
              className="btn-danger w-full"
              onClick={() => {
                if (confirm("Delete this paper and all of its questions?")) deletePaper.mutate();
              }}
            >
              <Trash2 size={16} /> Delete paper
            </button>
          </form>
        </section>

        <section className="space-y-3">
          {paper.questions.length === 0 ? (
            <div className="card py-16 text-center">
              <ImageIcon className="mx-auto text-slate-300" size={36} />
              <p className="mt-3 text-lg font-semibold text-slate-800">No questions yet</p>
              <p className="mt-1 text-sm text-slate-500">Add the first question to this paper.</p>
              <button className="btn-primary mt-4" onClick={() => setEditing("new")}>
                <Plus size={16} /> Add question
              </button>
            </div>
          ) : (
            paper.questions.map((question, index) => (
              <div key={question.id} className="card">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge bg-slate-100 text-slate-700">Q{index + 1}</span>
                      <span className="badge bg-blue-50 text-blue-700">{question.type === "MC" ? "Multiple choice" : "Long answer"}</span>
                      <span className="badge bg-amber-50 text-amber-700">{question.marks} mark{question.marks === 1 ? "" : "s"}</span>
                      {question.topic && <span className="badge bg-slate-100 text-slate-500">{question.topic}</span>}
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm font-medium text-slate-800">{question.prompt}</p>
                    {question.type === "MC" && (
                      <div className="mt-3 grid gap-1 text-sm text-slate-600">
                        {question.options.map((option) => (
                          <p key={option.id} className={option.isCorrect ? "font-semibold text-emerald-700" : ""}>
                            {String.fromCharCode(65 + option.order)}. {option.label}
                          </p>
                        ))}
                      </div>
                    )}
                    {question.type === "LONG" && question.modelAnswer && (
                      <p className="mt-2 text-xs text-slate-500">Model answer added</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => moveQuestion(index, -1)}>
                      <ArrowUp size={16} />
                    </button>
                    <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => moveQuestion(index, 1)}>
                      <ArrowDown size={16} />
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="btn-secondary" onClick={() => setEditing(question)}>
                    Edit
                  </button>
                  <button
                    className="btn-danger"
                    onClick={() => {
                      if (confirm("Delete this question?")) deleteQuestion.mutate(question.id);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>

      {editing && (
        <QuestionModal
          paperId={paper.id}
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function QuestionModal({
  paperId,
  initial,
  onClose,
}: {
  paperId: string;
  initial: AdminQuestion | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<"MC" | "LONG">(initial?.type ?? "MC");
  const [prompt, setPrompt] = useState(initial?.prompt ?? "");
  const [marks, setMarks] = useState(String(initial?.marks ?? 1));
  const [topic, setTopic] = useState(initial?.topic ?? "");
  const [language, setLanguage] = useState(initial?.language ?? "EN");
  const [modelAnswer, setModelAnswer] = useState(initial?.modelAnswer ?? "");
  const [markingScheme, setMarkingScheme] = useState(initial?.markingScheme ?? "");
  const [imageKey, setImageKey] = useState(initial?.imageKey ?? "");
  const [answerImageKey, setAnswerImageKey] = useState(initial?.answerImageKey ?? "");
  const [schemeImageKey, setSchemeImageKey] = useState(initial?.schemeImageKey ?? "");
  const [options, setOptions] = useState(
    initial?.type === "MC"
      ? initial.options.map((option) => ({ label: option.label, isCorrect: option.isCorrect }))
      : [
          { label: "", isCorrect: false },
          { label: "", isCorrect: false },
          { label: "", isCorrect: false },
          { label: "", isCorrect: false },
        ]
  );
  const [error, setError] = useState<unknown>(null);
  const [uploading, setUploading] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      initial
        ? api(`/admin/questions/${initial.id}`, { method: "PATCH", body: JSON.stringify(body) })
        : api(`/admin/papers/${paperId}/questions`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-paper", paperId] });
      void queryClient.invalidateQueries({ queryKey: ["admin-papers"] });
      onClose();
    },
    onError: setError,
  });

  const handleUpload = async (file: File, setter: (value: string) => void, folder: "questions" | "answers" | "schemes") => {
    setUploading(setter === setImageKey ? "image" : setter === setAnswerImageKey ? "answer" : "scheme");
    setError(null);
    try {
      const upload = await uploadImage(file, folder);
      setter(upload.key);
    } catch (err) {
      setError(err);
    } finally {
      setUploading(null);
    }
  };

  return (
    <Modal title={initial ? "Edit question" : "New question"} onClose={onClose} wide>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({
            type,
            prompt,
            marks: Number(marks),
            topic: topic || null,
            language,
            modelAnswer: modelAnswer || null,
            markingScheme: markingScheme || null,
            imageKey: imageKey || null,
            answerImageKey: answerImageKey || null,
            schemeImageKey: schemeImageKey || null,
            ...(type === "MC" ? { options: options.filter((option) => option.label.trim()) } : {}),
          });
        }}
      >
        <ErrorBanner error={error} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Type</label>
            <select className="input" value={type} onChange={(event) => setType(event.target.value as "MC" | "LONG")}>
              <option value="MC">Multiple choice</option>
              <option value="LONG">Long answer</option>
            </select>
          </div>
          <div>
            <label className="label">Marks</label>
            <input className="input" type="number" min="0.5" step="0.5" value={marks} onChange={(event) => setMarks(event.target.value)} required />
          </div>
          <div>
            <label className="label">Language</label>
            <select className="input" value={language} onChange={(event) => setLanguage(event.target.value as "EN" | "ZH_HK")}>
              <option value="EN">English</option>
              <option value="ZH_HK">Traditional Chinese</option>
            </select>
          </div>
        </div>

        <div>
          <label className="label">Question prompt</label>
          <textarea className="input min-h-24" value={prompt} onChange={(event) => setPrompt(event.target.value)} required />
        </div>

        <div>
          <label className="label">Topic (optional)</label>
          <input className="input" value={topic ?? ""} onChange={(event) => setTopic(event.target.value)} />
        </div>

        {type === "MC" && (
          <div>
            <label className="label">Options — choose the single correct answer</label>
            <div className="space-y-2">
              {options.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correct-option"
                    checked={option.isCorrect}
                    onChange={() =>
                      setOptions(options.map((candidate, candidateIndex) => ({ ...candidate, isCorrect: candidateIndex === index })))
                    }
                  />
                  <input
                    className="input"
                    placeholder={`Option ${String.fromCharCode(65 + index)}`}
                    value={option.label}
                    onChange={(event) =>
                      setOptions(options.map((candidate, candidateIndex) => (candidateIndex === index ? { ...candidate, label: event.target.value } : candidate)))
                    }
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                      onClick={() => setOptions(options.filter((_, candidateIndex) => candidateIndex !== index))}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button type="button" className="btn-secondary mt-2" onClick={() => setOptions([...options, { label: "", isCorrect: false }])}>
              <Plus size={16} /> Add option
            </button>
          </div>
        )}

        {type === "LONG" && (
          <>
            <div>
              <label className="label">Model answer</label>
              <textarea className="input min-h-20" value={modelAnswer ?? ""} onChange={(event) => setModelAnswer(event.target.value)} />
            </div>
            <div>
              <label className="label">Marking scheme</label>
              <textarea className="input min-h-20" value={markingScheme ?? ""} onChange={(event) => setMarkingScheme(event.target.value)} />
            </div>
          </>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Question image", key: "image", value: imageKey, setter: setImageKey, folder: "questions" as const },
            { label: "Answer image", key: "answer", value: answerImageKey, setter: setAnswerImageKey, folder: "answers" as const },
            { label: "Scheme image", key: "scheme", value: schemeImageKey, setter: setSchemeImageKey, folder: "schemes" as const },
          ].map((field) => (
            <div key={field.key} className="rounded-xl border border-dashed border-slate-300 p-3">
              <p className="text-xs font-medium text-slate-600">{field.label}</p>
              <input
                className="mt-2 block w-full text-xs"
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleUpload(file, field.setter, field.folder);
                }}
              />
              {uploading === field.key && <p className="mt-2 text-xs text-slate-500">Uploading...</p>}
              {field.value && (
                <p className="mt-2 truncate text-xs text-emerald-600" title={field.value}>
                  Uploaded
                </p>
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={save.isPending || Boolean(uploading)}>
            {initial ? "Save question" : "Add question"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

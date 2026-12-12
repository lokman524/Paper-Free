import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { PaperSummary, Subject } from "@paper-free/shared";
import { api } from "../lib/api";
import { ErrorBanner, PageHeader } from "../components/ui";

const sampleJson = `[
  {
    "type": "MC",
    "prompt": "What is 2 + 2?",
    "marks": 1,
    "topic": "Arithmetic",
    "language": "EN",
    "options": [
      { "label": "3", "isCorrect": false },
      { "label": "4", "isCorrect": true },
      { "label": "5", "isCorrect": false }
    ]
  },
  {
    "type": "LONG",
    "prompt": "Explain why the sky is blue.",
    "marks": 3,
    "language": "EN",
    "modelAnswer": "Rayleigh scattering...",
    "markingScheme": "1 mark for scattering, ..."
  }
]`;

const sampleCsv = `type,prompt,marks,topic,language,optionA,optionB,optionC,optionD,correct,modelAnswer,markingScheme
MC,"What is 2 + 2?",1,Arithmetic,EN,3,4,5,,B,,
LONG,"Explain why the sky is blue.",3,Optics,EN,,,,,,Rayleigh scattering,"1 mark for scattering, 2 for explanation"`;

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        value += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(value.trim());
      value = "";
    } else if (char === "\n") {
      row.push(value.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      value = "";
    } else if (char !== "\r") {
      value += char;
    }
  }

  row.push(value.trim());
  if (row.some((cell) => cell !== "")) rows.push(row);
  return rows;
}

function csvToQuestions(text: string) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error("CSV needs a header row and at least one question");
  const headers = rows[0].map((header) => header.toLowerCase());
  const column = (name: string) => headers.indexOf(name.toLowerCase());
  const get = (row: string[], name: string) => {
    const index = column(name);
    return index >= 0 ? (row[index] ?? "").trim() : "";
  };

  return rows.slice(1).map((row, rowIndex) => {
    const type = (get(row, "type") || "MC").toUpperCase() === "LONG" ? "LONG" : "MC";
    const options = ["A", "B", "C", "D", "E", "F"]
      .map((letter) => ({ letter, label: get(row, `option${letter}`) }))
      .filter((option) => option.label);

    const correct = get(row, "correct") || get(row, "correctoption");
    const question = {
      type,
      prompt: get(row, "prompt") || get(row, "question"),
      marks: Number(get(row, "marks") || 1),
      topic: get(row, "topic") || null,
      language: (get(row, "language") || "EN") as "EN" | "ZH_HK",
      modelAnswer: get(row, "modelanswer") || null,
      markingScheme: get(row, "markingscheme") || null,
      options:
        type === "MC"
          ? options.map((option) => ({
              label: option.label,
              isCorrect:
                correct.toUpperCase() === option.letter ||
                correct.toLowerCase() === option.label.toLowerCase(),
            }))
          : undefined,
    };

    if (!question.prompt) throw new Error(`Row ${rowIndex + 2}: prompt is required`);
    if (type === "MC" && question.options?.filter((option) => option.isCorrect).length !== 1) {
      throw new Error(`Row ${rowIndex + 2}: exactly one correct option is required`);
    }
    return question;
  });
}

export default function ImportPage() {
  const [subjectId, setSubjectId] = useState("");
  const [paperId, setPaperId] = useState("");
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [json, setJson] = useState(sampleJson);
  const [result, setResult] = useState<unknown>(null);

  const subjectsQuery = useQuery({
    queryKey: ["admin-subjects"],
    queryFn: () => api<{ subjects: Subject[] }>("/admin/subjects"),
  });

  const papersQuery = useQuery({
    queryKey: ["admin-papers", subjectId],
    queryFn: () => api<{ papers: PaperSummary[] }>(`/admin/papers?subjectId=${encodeURIComponent(subjectId)}`),
    enabled: Boolean(subjectId),
  });

  const importQuestions = useMutation({
    mutationFn: async () => {
      const questions = format === "json" ? JSON.parse(json) : csvToQuestions(json);
      return api<{ imported: number }>("/admin/import/questions", {
        method: "POST",
        body: JSON.stringify({ paperId, questions }),
      });
    },
    onSuccess: setResult,
  });

  return (
    <div>
      <PageHeader
        title="Import questions"
        subtitle="Bulk add questions to a paper using JSON or CSV. Images can be uploaded afterwards."
      />
      <ErrorBanner error={subjectsQuery.error || papersQuery.error || importQuestions.error} />

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="card h-fit space-y-4">
          <div>
            <label className="label">Subject</label>
            <select
              className="input"
              value={subjectId}
              onChange={(event) => {
                setSubjectId(event.target.value);
                setPaperId("");
              }}
            >
              <option value="">Select a subject</option>
              {subjectsQuery.data?.subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.nameEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Paper</label>
            <select className="input" value={paperId} onChange={(event) => setPaperId(event.target.value)} disabled={!subjectId}>
              <option value="">Select a paper</option>
              {papersQuery.data?.papers.map((paper) => (
                <option key={paper.id} value={paper.id}>
                  {paper.titleEn} ({paper.questionCount} questions)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Format</label>
            <div className="flex gap-2">
              <button
                type="button"
                className={format === "json" ? "btn-primary flex-1" : "btn-secondary flex-1"}
                onClick={() => {
                  setFormat("json");
                  setJson(sampleJson);
                }}
              >
                JSON
              </button>
              <button
                type="button"
                className={format === "csv" ? "btn-primary flex-1" : "btn-secondary flex-1"}
                onClick={() => {
                  setFormat("csv");
                  setJson(sampleCsv);
                }}
              >
                CSV
              </button>
            </div>
          </div>
          <button className="btn-primary w-full" disabled={!paperId || importQuestions.isPending} onClick={() => importQuestions.mutate()}>
            Import questions
          </button>
          {result ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              Imported {(result as { imported: number }).imported} questions.
            </div>
          ) : null}
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            JSON expects an array of question objects. CSV columns: type, prompt, marks, topic, language, optionA–optionF,
            correct, modelAnswer, markingScheme. MC questions need exactly one correct option.
          </div>
        </div>

        <div className="card">
          <label className="label">{format === "json" ? "Questions JSON" : "Questions CSV"}</label>
          <textarea
            className="input min-h-[480px] font-mono text-xs"
            value={json}
            onChange={(event) => setJson(event.target.value)}
          />
        </div>
      </div>
    </div>
  );
}

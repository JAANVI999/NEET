"use client";
// #genai - Admin review panel: upload images, remove images, mark text-only, fix correct answer, filter by review status.

import { useState, useRef } from "react";
import Link from "next/link";
import { AuthNav } from "@/components/AuthNav";
import { getCorrectOptions } from "@/lib/answers";
import { normalizeQuestionImageBucket } from "@/lib/questionDisplay";
import type { QuestionRecord } from "@/lib/types";

interface Props {
  questions: QuestionRecord[];
}

type Subject = "All" | "Physics" | "Chemistry" | "Botany" | "Zoology";
type ReviewFilter = "All" | "Needs Review" | "Has Image" | "No Image";
const SUBJECT_MAP: Record<number, Subject> = { 1: "Physics", 2: "Chemistry", 3: "Botany", 4: "Zoology" };

export function AdminReviewClient({ questions }: Props) {
  const [filter, setFilter] = useState<Subject>("All");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("All");
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [uploadStatus, setUploadStatus] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [imageCache, setImageCache] = useState<Record<string, string | null>>({});
  const [hasVisualCache, setHasVisualCache] = useState<Record<string, boolean>>({});
  const [needsReviewCache, setNeedsReviewCache] = useState<Record<string, boolean>>({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  function getQImage(q: QuestionRecord): string | null {
    const cached = imageCache[`${q.id}-question`];
    if (cached !== undefined) return normalizeQuestionImageBucket(cached);
    return normalizeQuestionImageBucket(q.question_image_url);
  }

  function getOImage(q: QuestionRecord): string | null {
    const cached = imageCache[`${q.id}-options`];
    if (cached !== undefined) return normalizeQuestionImageBucket(cached);
    return normalizeQuestionImageBucket(q.options_image_url);
  }

  function getHasVisual(q: QuestionRecord): boolean {
    return hasVisualCache[q.id] !== undefined ? hasVisualCache[q.id] : q.has_visual;
  }

  function getNeedsReview(q: QuestionRecord): boolean {
    return needsReviewCache[q.id] !== undefined ? needsReviewCache[q.id] : Boolean(q.needs_review);
  }

  const filtered = questions.filter((q) => {
    const subjectMatch = filter === "All" || SUBJECT_MAP[q.subject_id] === filter;
    const searchMatch =
      !search ||
      q.question_text.toLowerCase().includes(search.toLowerCase()) ||
      String(q.question_number).includes(search);
    let reviewMatch = true;
    if (reviewFilter === "Needs Review") reviewMatch = getNeedsReview(q);
    else if (reviewFilter === "Has Image") reviewMatch = Boolean(getQImage(q) || getOImage(q));
    else if (reviewFilter === "No Image") reviewMatch = !getQImage(q) && !getOImage(q);
    return subjectMatch && searchMatch && reviewMatch;
  });

  async function handleUpload(question: QuestionRecord, imageType: "question" | "options", file: File) {
    const key = `${question.id}-${imageType}`;
    setUploading((prev) => ({ ...prev, [key]: true }));
    setUploadStatus((prev) => ({ ...prev, [key]: { ok: false, message: "Uploading…" } }));

    const form = new FormData();
    form.append("file", file);
    form.append("questionId", question.id);
    form.append("questionNumber", String(question.question_number));
    form.append("imageType", imageType);

    try {
      const res = await fetch("/api/admin/upload-image", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      setUploadStatus((prev) => ({
        ...prev,
        [key]: { ok: true, message: json.note ? `Saved (${json.note})` : "Saved!" },
      }));
      setImageCache((prev) => ({ ...prev, [key]: json.publicUrl }));
    } catch (err: any) {
      setUploadStatus((prev) => ({ ...prev, [key]: { ok: false, message: err.message } }));
    } finally {
      setUploading((prev) => ({ ...prev, [key]: false }));
    }
  }

  async function handleRemoveImage(question: QuestionRecord, imageType: "question" | "options") {
    const key = `${question.id}-${imageType}`;
    setUploading((prev) => ({ ...prev, [key]: true }));
    setUploadStatus((prev) => ({ ...prev, [key]: { ok: false, message: "Removing…" } }));
    try {
      const params = new URLSearchParams({
        questionId: question.id,
        questionNumber: String(question.question_number),
        imageType,
      });
      const res = await fetch(`/api/admin/update-question?${params}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Remove failed");
      setUploadStatus((prev) => ({ ...prev, [key]: { ok: true, message: "Removed" } }));
      setImageCache((prev) => ({ ...prev, [key]: null }));
    } catch (err: any) {
      setUploadStatus((prev) => ({ ...prev, [key]: { ok: false, message: err.message } }));
    } finally {
      setUploading((prev) => ({ ...prev, [key]: false }));
    }
  }

  async function handlePatch(
    question: QuestionRecord,
    updates: Partial<{ has_visual: boolean; needs_review: boolean; is_published: boolean }>
  ) {
    const res = await fetch("/api/admin/update-question", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: question.id, updates }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(`Update failed: ${json.error}`);
      return;
    }
    if ("has_visual" in updates) setHasVisualCache((p) => ({ ...p, [question.id]: updates.has_visual! }));
    if ("needs_review" in updates) setNeedsReviewCache((p) => ({ ...p, [question.id]: updates.needs_review! }));
  }

  function triggerPick(question: QuestionRecord, imageType: "question" | "options") {
    fileInputRefs.current[`${question.id}-${imageType}`]?.click();
  }

  const needsReviewCount = questions.filter((q) => getNeedsReview(q)).length;
  const withImage = questions.filter((q) => Boolean(getQImage(q) || getOImage(q))).length;

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-sm text-indigo-600 no-underline hover:underline">
          ← Home
        </Link>
        <AuthNav />
      </div>
      <h1 className="text-2xl font-bold mb-1">Admin Review — Questions</h1>
      <p className="text-sm text-slate-500 mb-4">
        {questions.length} total · {withImage} have an image · {needsReviewCount} need review
      </p>

      {/* Search + Subject filters */}
      <div className="flex flex-wrap gap-3 mb-3">
        <input
          type="text"
          placeholder="Search by Q number or text…"
          className="border rounded px-3 py-1.5 text-sm w-56"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {(["All", "Physics", "Chemistry", "Botany", "Zoology"] as Subject[]).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded px-3 py-1.5 text-sm font-medium border transition-colors ${
              filter === s
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white text-slate-700 border-slate-300 hover:border-indigo-400"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Review status filters */}
      <div className="flex flex-wrap gap-2 mb-4">
        {(["All", "Needs Review", "Has Image", "No Image"] as ReviewFilter[]).map((r) => (
          <button
            key={r}
            onClick={() => setReviewFilter(r)}
            className={`rounded px-3 py-1.5 text-xs font-medium border transition-colors ${
              reviewFilter === r
                ? r === "Needs Review"
                  ? "bg-red-600 text-white border-red-600"
                  : "bg-slate-700 text-white border-slate-700"
                : "bg-white text-slate-600 border-slate-300 hover:border-slate-500"
            }`}
          >
            {r}
            {r === "Needs Review" && needsReviewCount > 0 && (
              <span className="ml-1.5 bg-red-100 text-red-700 rounded-full px-1.5 py-0.5 text-xs font-bold">
                {needsReviewCount}
              </span>
            )}
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-400 mb-4">Showing {filtered.length} questions</p>

      <div className="space-y-3">
        {filtered.map((q) => {
          const qKey = `${q.id}-question`;
          const oKey = `${q.id}-options`;
          const qImage = getQImage(q);
          const oImage = getOImage(q);
          const hasVisual = getHasVisual(q);
          const needsReview = getNeedsReview(q);

          return (
            <article
              key={q.id}
              className={`rounded-lg border bg-white p-4 shadow-sm ${needsReview ? "border-red-300 bg-red-50" : ""}`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-indigo-600 mb-1 flex flex-wrap items-center gap-1.5">
                    <span>Q{q.question_number}</span>
                    <span>·</span>
                    <span>{SUBJECT_MAP[q.subject_id] ?? "?"}</span>
                    <span>·</span>
                    <span>{q.chapter_name}</span>
                    {hasVisual && !qImage && (
                      <span className="rounded bg-amber-100 text-amber-700 px-1.5 py-0.5 text-xs">
                        ⚠ needs diagram
                      </span>
                    )}
                    {needsReview && (
                      <span className="rounded bg-red-100 text-red-700 px-1.5 py-0.5 text-xs font-semibold">
                        ✗ needs review
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-slate-800 line-clamp-3">{q.question_text}</p>
                  {q.options.length > 0 && (
                    <ul className="mt-1 text-xs text-slate-500 space-y-0.5">
                      {q.options.map((o) => {
                        const correctSet = new Set(getCorrectOptions(q));
                        const isCorrect = correctSet.has(o.label);
                        return (
                          <li key={o.label} className={isCorrect ? "font-semibold text-green-700" : ""}>
                            {o.label}. {o.text}
                            {isCorrect && (correctSet.size > 1 ? " ✓ (correct)" : " ✓")}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Question image preview */}
                {qImage && (
                  <img
                    src={qImage}
                    alt={`Q${q.question_number}`}
                    className="h-24 w-auto rounded border object-contain flex-shrink-0"
                  />
                )}
              </div>

              {/* Options image preview (when uploaded) */}
              {oImage && (
                <div className="mt-3 p-3 bg-slate-50 rounded border">
                  <p className="text-xs font-medium text-slate-500 mb-1.5">
                    Options image — label mapping:&nbsp;
                    <span className="font-semibold text-slate-700">A = (1) · B = (2) · C = (3) · D = (4)</span>
                  </p>
                  <img
                    src={oImage}
                    alt={`Q${q.question_number} options`}
                    className="h-28 w-auto rounded border object-contain"
                  />
                </div>
              )}

              {/* Controls */}
              <div className="mt-3 flex flex-wrap gap-2 items-center">
                {/* Hidden file inputs */}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  ref={(el) => { fileInputRefs.current[qKey] = el; }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload(q, "question", f);
                    e.target.value = "";
                  }}
                />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  ref={(el) => { fileInputRefs.current[oKey] = el; }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload(q, "options", f);
                    e.target.value = "";
                  }}
                />

                {/* Question image buttons */}
                <ActionButton
                  label={qImage ? "Replace question image" : "Upload question image"}
                  isLoading={uploading[qKey]}
                  status={uploadStatus[qKey]}
                  onClick={() => triggerPick(q, "question")}
                  color="indigo"
                />
                {qImage && (
                  <ActionButton
                    label="Remove question image"
                    isLoading={uploading[qKey]}
                    onClick={() => handleRemoveImage(q, "question")}
                    color="rose"
                    isDestructive
                  />
                )}

                {/* Options image buttons */}
                <ActionButton
                  label={oImage ? "Replace options image" : "Upload options image"}
                  isLoading={uploading[oKey]}
                  status={uploadStatus[oKey]}
                  onClick={() => triggerPick(q, "options")}
                  color="violet"
                />
                {oImage && (
                  <ActionButton
                    label="Remove options image"
                    isLoading={uploading[oKey]}
                    onClick={() => handleRemoveImage(q, "options")}
                    color="rose"
                    isDestructive
                  />
                )}

                {/* Mark text-only / restore visual flag */}
                {hasVisual ? (
                  <ActionButton
                    label="Mark as text-only (no image needed)"
                    onClick={() => handlePatch(q, { has_visual: false })}
                    color="slate"
                  />
                ) : (
                  <ActionButton
                    label="Mark as needs image"
                    onClick={() => handlePatch(q, { has_visual: true })}
                    color="amber"
                  />
                )}

                {/* Resolve / flag review */}
                {needsReview ? (
                  <ActionButton
                    label="Mark as reviewed ✓"
                    onClick={() => handlePatch(q, { needs_review: false, is_published: true })}
                    color="green"
                  />
                ) : (
                  <ActionButton
                    label="Flag for review"
                    onClick={() => handlePatch(q, { needs_review: true })}
                    color="orange"
                  />
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ─── ActionButton ────────────────────────────────────────────────────────────

type ButtonColor = "indigo" | "violet" | "rose" | "slate" | "amber" | "green" | "orange";

interface ActionButtonProps {
  label: string;
  isLoading?: boolean;
  status?: { ok: boolean; message: string };
  onClick: () => void;
  color: ButtonColor;
  isDestructive?: boolean;
}

const COLOR_MAP: Record<ButtonColor, string> = {
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100",
  violet: "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100",
  rose: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100",
  slate: "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100",
  green: "bg-green-50 text-green-700 border-green-200 hover:bg-green-100",
  orange: "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100",
};

function ActionButton({ label, isLoading, status, onClick, color, isDestructive }: ActionButtonProps) {
  return (
    <div className="flex items-center gap-1.5">
      <button
        onClick={onClick}
        disabled={isLoading}
        className={`rounded border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${COLOR_MAP[color]}`}
      >
        {isLoading ? "Working…" : label}
      </button>
      {status && (
        <span className={`text-xs ${status.ok ? "text-green-600" : "text-red-500"}`}>
          {status.message}
        </span>
      )}
    </div>
  );
}

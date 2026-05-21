// #genai - Gemini helper for deeply-structured NEET attempt analysis.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { isAnswerCorrect } from "@/lib/answers";
import { subjectLabel } from "@/lib/questions";
import { computeScore } from "@/lib/scoring";
import { type AnalysisOutput, type AttemptState, type QuestionRecord } from "@/lib/types";

// Full detail row for wrong/unanswered questions — includes explanation so Gemini knows the correct concept.
type WrongRow = {
  question_number: number;
  subject: string;
  chapter: string;
  subtopic: string;
  difficulty: "low" | "medium" | "high";
  question_text: string;
  options: string[];
  correct_option: string;
  selected_option: string | null; // null means unanswered
  explanation: string | null;
  question_image_url: string | null;
  has_visual: boolean;
  time_spent_seconds: number;
  is_marked_for_review: boolean;
  pace_flag: "fast_wrong" | "slow_wrong" | "normal" | "unanswered";
};

// Lightweight row for correctly answered questions — saves tokens; Gemini only needs performance data.
type CorrectRow = {
  question_number: number;
  subject: string;
  chapter: string;
  subtopic: string;
  difficulty: "low" | "medium" | "high";
  time_spent_seconds: number;
  pace_flag: "slow_correct" | "normal";
};

type SubjectAccuracyRow = {
  subject: string;
  total_questions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  accuracy_of_attempted_pct: number;
  accuracy_of_total_pct: number;
  total_time_seconds: number;
  avg_time_per_attempted_sec: number;
};

type ChapterAccuracyRow = {
  subject: string;
  chapter: string;
  total_questions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  accuracy_of_total_pct: number;
  total_time_seconds: number;
};

type PaceIssueRow = {
  question_number: number;
  subject: string;
  chapter: string;
  subtopic: string;
  selected_option: string;
  correct_option: string;
  time_spent_seconds: number;
  difficulty: "low" | "medium" | "high";
  has_visual: boolean;
};

// Used only for multimodal image injection

function parseModelJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const withoutFence = trimmed.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    try {
      return JSON.parse(withoutFence) as T;
    } catch {
      const firstBrace = withoutFence.indexOf("{");
      const lastBrace = withoutFence.lastIndexOf("}");
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        const maybeJson = withoutFence.slice(firstBrace, lastBrace + 1);
        return JSON.parse(maybeJson) as T;
      }
      throw new Error("Model response was not valid JSON");
    }
  }
}

function average(total: number, count: number) {
  if (count === 0) return 0;
  return Number((total / count).toFixed(2));
}

function pct(numerator: number, denominator: number) {
  if (denominator === 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(2));
}

function difficultyLabel(q: QuestionRecord): "low" | "medium" | "high" {
  return q.difficulty === "easy" ? "low" : q.difficulty === "hard" ? "high" : "medium";
}

function computeSubjectAccuracy(
  questions: QuestionRecord[],
  attempt: AttemptState,
  avgAttemptTime: number
): SubjectAccuracyRow[] {
  const groups = new Map<
    string,
    {
      total: number;
      attempted: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      total_time: number;
    }
  >();

  for (const q of questions) {
    const subj = subjectLabel(q.subject_id);
    const g = groups.get(subj) ?? {
      total: 0, attempted: 0, correct: 0, incorrect: 0, unanswered: 0, total_time: 0,
    };
    g.total += 1;
    const sel = attempt.answers[q.question_number];
    const time = attempt.timeSpentByQuestion?.[q.question_number] ?? 0;
    if (!sel) {
      g.unanswered += 1;
    } else {
      g.attempted += 1;
      g.total_time += time;
      if (isAnswerCorrect(q, sel)) g.correct += 1;
      else g.incorrect += 1;
    }
    groups.set(subj, g);
  }

  return [...groups.entries()].map(([subject, g]) => ({
    subject,
    total_questions: g.total,
    attempted: g.attempted,
    correct: g.correct,
    incorrect: g.incorrect,
    unanswered: g.unanswered,
    accuracy_of_attempted_pct: pct(g.correct, g.attempted),
    accuracy_of_total_pct: pct(g.correct, g.total),
    total_time_seconds: g.total_time,
    avg_time_per_attempted_sec: average(g.total_time, g.attempted),
  }));
}

function computeChapterAccuracy(
  questions: QuestionRecord[],
  attempt: AttemptState
): ChapterAccuracyRow[] {
  const groups = new Map<
    string,
    {
      subject: string;
      chapter: string;
      total: number;
      attempted: number;
      correct: number;
      incorrect: number;
      unanswered: number;
      total_time: number;
    }
  >();

  for (const q of questions) {
    const subj = subjectLabel(q.subject_id);
    const key = `${subj}::${q.chapter_name}`;
    const g = groups.get(key) ?? {
      subject: subj, chapter: q.chapter_name,
      total: 0, attempted: 0, correct: 0, incorrect: 0, unanswered: 0, total_time: 0,
    };
    g.total += 1;
    const sel = attempt.answers[q.question_number];
    const time = attempt.timeSpentByQuestion?.[q.question_number] ?? 0;
    if (!sel) {
      g.unanswered += 1;
    } else {
      g.attempted += 1;
      g.total_time += time;
      if (isAnswerCorrect(q, sel)) g.correct += 1;
      else g.incorrect += 1;
    }
    groups.set(key, g);
  }

  return [...groups.values()]
    .map((g) => ({
      subject: g.subject,
      chapter: g.chapter,
      total_questions: g.total,
      attempted: g.attempted,
      correct: g.correct,
      incorrect: g.incorrect,
      unanswered: g.unanswered,
      accuracy_of_total_pct: pct(g.correct, g.total),
      total_time_seconds: g.total_time,
    }))
    .sort((a, b) => a.accuracy_of_total_pct - b.accuracy_of_total_pct); // weakest first
}

export async function generateAttemptAnalysis(params: {
  attempt: AttemptState;
  questions: QuestionRecord[];
}) {
  const { attempt, questions } = params;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY");
  }

  const genAi = new GoogleGenerativeAI(apiKey);
  const model = genAi.getGenerativeModel({ model: "gemini-2.5-pro" });
  const score = computeScore(questions, attempt.answers);

  // ── Compute overall timing baseline first so pace flags can reference it ──────────────────────
  const totalAttemptedTime = questions.reduce((sum, q) => {
    if (!attempt.answers[q.question_number]) return sum;
    return sum + (attempt.timeSpentByQuestion?.[q.question_number] ?? 0);
  }, 0);
  const totalAttempted = score.correct + score.incorrect;
  const avgAttemptTime = average(totalAttemptedTime, totalAttempted);
  const fastThreshold = avgAttemptTime * 0.5;
  const slowThreshold = avgAttemptTime * 1.5;

  // ── Build wrong rows (incorrect + unanswered) — full detail with explanation ─────────────────
  const wrongRows: WrongRow[] = [];
  const correctRows: CorrectRow[] = [];
  let avgTimeOnCorrectAcc = 0;
  let avgTimeOnIncorrectAcc = 0;

  for (const q of questions) {
    const selected = attempt.answers[q.question_number] ?? null;
    const time = attempt.timeSpentByQuestion?.[q.question_number] ?? 0;
    const diff = difficultyLabel(q);
    const subj = subjectLabel(q.subject_id);
    const subtopic = q.subtopic ?? q.chapter_name;

    if (!selected) {
      // Unanswered — include in wrong_rows so Gemini sees skipped chapters
      wrongRows.push({
        question_number: q.question_number,
        subject: subj,
        chapter: q.chapter_name,
        subtopic,
        difficulty: diff,
        question_text: q.question_text,
        options: q.options.map((o) => `${o.label}. ${o.text}`),
        correct_option: q.correct_option,
        selected_option: null,
        explanation: q.explanation ?? null,
        question_image_url: q.question_image_url ?? null,
        has_visual: q.has_visual,
        time_spent_seconds: time,
        is_marked_for_review: attempt.markedForReview.includes(q.question_number),
        pace_flag: "unanswered",
      });
    } else if (!isAnswerCorrect(q, selected)) {
      // Wrong answer
      avgTimeOnIncorrectAcc += time;
      let pace_flag: WrongRow["pace_flag"] = "normal";
      if (time < fastThreshold) pace_flag = "fast_wrong";
      else if (time > slowThreshold) pace_flag = "slow_wrong";
      wrongRows.push({
        question_number: q.question_number,
        subject: subj,
        chapter: q.chapter_name,
        subtopic,
        difficulty: diff,
        question_text: q.question_text,
        options: q.options.map((o) => `${o.label}. ${o.text}`),
        correct_option: q.correct_option,
        selected_option: selected,
        explanation: q.explanation ?? null,
        question_image_url: q.question_image_url ?? null,
        has_visual: q.has_visual,
        time_spent_seconds: time,
        is_marked_for_review: attempt.markedForReview.includes(q.question_number),
        pace_flag,
      });
    } else {
      // Correct answer — lightweight summary only
      avgTimeOnCorrectAcc += time;
      const pace_flag: CorrectRow["pace_flag"] = time > slowThreshold ? "slow_correct" : "normal";
      correctRows.push({
        question_number: q.question_number,
        subject: subj,
        chapter: q.chapter_name,
        subtopic,
        difficulty: diff,
        time_spent_seconds: time,
        pace_flag,
      });
    }
  }

  const avgTimeOnCorrect = average(avgTimeOnCorrectAcc, correctRows.length);
  const avgTimeOnIncorrect = average(avgTimeOnIncorrectAcc, wrongRows.filter((r) => r.selected_option).length);

  // ── Accuracy tables over all 180 questions (not just attempted) ───────────────────────────────
  const subjectAccuracy = computeSubjectAccuracy(questions, attempt, avgAttemptTime);
  const chapterAccuracy = computeChapterAccuracy(questions, attempt);

  // ── Difficulty breakdown (over all questions including unanswered) ────────────────────────────
  const accuracyByDifficulty = {
    easy: { correct: 0, incorrect: 0, unanswered: 0, total: 0 },
    medium: { correct: 0, incorrect: 0, unanswered: 0, total: 0 },
    hard: { correct: 0, incorrect: 0, unanswered: 0, total: 0 },
  };
  for (const q of questions) {
    const key = q.difficulty === "easy" ? "easy" : q.difficulty === "hard" ? "hard" : "medium";
    accuracyByDifficulty[key].total += 1;
    const sel = attempt.answers[q.question_number];
    if (!sel) accuracyByDifficulty[key].unanswered += 1;
    else if (isAnswerCorrect(q, sel)) accuracyByDifficulty[key].correct += 1;
    else accuracyByDifficulty[key].incorrect += 1;
  }

  // ── Visual vs text-only (all questions) ──────────────────────────────────────────────────────
  const visualGroups = { visual: { correct: 0, wrong: 0, unanswered: 0, time: 0 },
                         text_only: { correct: 0, wrong: 0, unanswered: 0, time: 0 } };
  for (const q of questions) {
    const grp = q.has_visual ? visualGroups.visual : visualGroups.text_only;
    const sel = attempt.answers[q.question_number];
    const time = attempt.timeSpentByQuestion?.[q.question_number] ?? 0;
    if (!sel) grp.unanswered += 1;
    else if (isAnswerCorrect(q, sel)) { grp.correct += 1; grp.time += time; }
    else { grp.wrong += 1; grp.time += time; }
  }

  // ── Top pace offenders ────────────────────────────────────────────────────────────────────────
  const incorrectAnsweredRows = wrongRows.filter((r) => r.selected_option);
  const toPaceIssue = (row: WrongRow): PaceIssueRow => ({
    question_number: row.question_number,
    subject: row.subject,
    chapter: row.chapter,
    subtopic: row.subtopic,
    selected_option: row.selected_option || "NA",
    correct_option: row.correct_option,
    time_spent_seconds: row.time_spent_seconds,
    difficulty: row.difficulty,
    has_visual: row.has_visual,
  });
  const top5SlowestWrong = [...incorrectAnsweredRows]
    .sort((a, b) => b.time_spent_seconds - a.time_spent_seconds)
    .slice(0, 5)
    .map(toPaceIssue);
  const top5FastestWrong = [...incorrectAnsweredRows]
    .sort((a, b) => a.time_spent_seconds - b.time_spent_seconds)
    .slice(0, 5)
    .map(toPaceIssue);

  // ── Prompt ────────────────────────────────────────────────────────────────────────────────────
  const prompt = `You are an expert NEET coach and exam analyst.
Your goal is to produce a deeply personalised, actionable improvement plan from the student's attempt data.
Do not give generic advice. Every insight must be rooted in the supplied data.

PAYLOAD STRUCTURE:
- score_summary: overall result
- subject_accuracy / chapter_accuracy: accuracy over ALL 180 questions (unanswered counted as missed)
- pace_stats: timing patterns
- accuracy_by_difficulty: performance on easy/medium/hard (total includes unanswered)
- visual_question_stats: performance on diagram vs text-only questions
- wrong_rows: every wrong and unanswered question with FULL detail:
    • question_text, options, correct_option, selected_option (null = unanswered)
    • explanation: the NCERT-aligned explanation of the correct answer — USE THIS to identify
      the specific concept gap, formula error, or misconception. Do not invent gaps.
    • pace_flag: fast_wrong (rushed), slow_wrong (stuck), unanswered
- correct_rows: correctly answered questions — lightweight, only for strength identification

RULES:
- Cite real question numbers for every weakness.
- Use provided subtopic/chapter/subject; do not invent topics.
- Categorize each error using EXACTLY one of:
    concept_gap, formula_misremembered, silly_mistake, time_pressure,
    negative_marking_gamble, option_misread, diagram_misread, language_trap,
    unit_conversion_error, sign_error
- Group weaknesses by subtopic inside each chapter.
- Prioritize easy misses (difficulty=low) over medium/hard misses — these are the highest-yield fixes.
- For unanswered questions: if from a chapter with low accuracy, flag as avoidance_pattern; if random, flag as time_management.
- For every Chemistry mistake, include 2-3 specific NCERT reaction names or terminology in the action text.
- For every weak subtopic, derive gap_severity (1=minor confusion, 5=fundamental gap) from: how many easy questions were missed + whether the explanation reveals a concept gap vs calculation error.
- For pace flags: fast_wrong = rushed/guessed; slow_wrong = conceptually confused. Use explanation to confirm.
- For visual questions with images: classify diagram as circuit, ray_diagram, graph, biological_diagram, chemical_structure, molecular_geometry, data_table, or other.
- When the explanation is available and the student got it wrong, the action must directly reference what the explanation says is the correct concept.
- Do not invent NCERT page numbers; reference chapter examples instead.
- Do NOT produce generic study advice like "revise the chapter" — every action must be specific to the identified gap.

CRITICAL — OUTPUT FORMAT:
You MUST respond with a single JSON object that EXACTLY matches this schema. Use ONLY these top-level keys. No extra keys, no wrapper objects.

{
  "summary_scoreboard": {
    "score": 0,
    "correct": 0,
    "incorrect": 0,
    "unanswered": 0,
    "accuracy_percent": 0.0,
    "percentile_estimate_note": "<1-sentence estimate>"
  },
  "subject_drilldown": [
    {
      "subject": "<Physics|Chemistry|Botany|Zoology>",
      "accuracy_percent": 0.0,
      "time_spent_seconds": 0,
      "score_contribution": 0,
      "weak_chapters": [
        {
          "chapter": "<chapter name from payload>",
          "subtopics": [
            {
              "subtopic": "<subtopic name>",
              "mistake_type_breakdown": [
                {
                  "mistake_type": "<concept_gap|formula_misremembered|silly_mistake|time_pressure|negative_marking_gamble|option_misread|diagram_misread|language_trap|unit_conversion_error|sign_error>",
                  "question_numbers": [1],
                  "action": "<specific corrective action referencing the explanation>"
                }
              ]
            }
          ]
        }
      ]
    }
  ],
  "error_patterns_global": [
    {
      "mistake_type": "<same enum>",
      "impact": "<marks lost and subjects affected>",
      "fix": "<specific fix strategy>"
    }
  ],
  "time_audit": ["<actionable sentence>"],
  "negative_marking_advice": ["<actionable sentence>"],
  "fourteen_day_plan": [
    {
      "day": 1,
      "target": "<measurable goal>",
      "tasks": ["<specific task>"]
    }
  ],
  "quick_wins": ["<chapter where small effort = big marks>"],
  "strong_chapters": ["<chapter name>"],
  "motivation_note": "<2-3 sentences of personalised encouragement>"
}
`;

  const payloadSummary = {
    score_summary: {
      score: score.score,
      correct: score.correct,
      incorrect: score.incorrect,
      unanswered: score.unanswered,
      accuracy_of_attempted_pct: Number(score.accuracyPercent.toFixed(2)),
      accuracy_of_total_pct: pct(score.correct, score.total),
    },
    subject_accuracy: subjectAccuracy,
    chapter_accuracy: chapterAccuracy,
    pace_stats: {
      avg_attempt_time_sec: avgAttemptTime,
      avg_time_on_correct_sec: avgTimeOnCorrect,
      avg_time_on_incorrect_sec: avgTimeOnIncorrect,
      fast_threshold_sec: Number(fastThreshold.toFixed(1)),
      slow_threshold_sec: Number(slowThreshold.toFixed(1)),
      top5_slowest_wrong: top5SlowestWrong,
      top5_fastest_wrong: top5FastestWrong,
    },
    accuracy_by_difficulty: accuracyByDifficulty,
    visual_question_stats: visualGroups,
    wrong_rows: wrongRows,      // wrong + unanswered, full detail with explanation
    correct_rows: correctRows,  // lightweight, for strength identification only
  };

  // Text-only: question_text + explanation in wrong_rows provides full context without images.
  const parts: any[] = [{ text: prompt }, { text: JSON.stringify(payloadSummary) }];

  const response = await model.generateContent({
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseMimeType: "application/json",
    },
  });

  const text = response.response.text();
  return parseModelJson<AnalysisOutput>(text);
}

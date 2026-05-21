// #genai - Gemini helper for deeply-structured NEET attempt analysis.
import { GoogleGenerativeAI } from "@google/generative-ai";
import { isAnswerCorrect } from "@/lib/answers";
import { subjectLabel } from "@/lib/questions";
import { computeScore } from "@/lib/scoring";
import { type AnalysisOutput, type AttemptState, type QuestionRecord } from "@/lib/types";

type AttemptQuestionRow = {
  question_number: number;
  subject: string;
  chapter: string;
  subtopic: string;
  question_text: string;
  options: string[];
  correct_option: string;
  question_image_url: string | null;
  selected_option: string | null;
  is_correct: boolean;
  is_marked_for_review: boolean;
  time_spent_seconds: number;
  difficulty_estimate: "low" | "medium" | "high";
  has_visual: boolean;
};

type AggregateRow = {
  key: string;
  attempted_questions: number;
  correct: number;
  incorrect: number;
  total_time_seconds: number;
  avg_time_seconds: number;
  accuracy_percent: number;
};

type PaceIssueRow = {
  question_number: number;
  subject: string;
  chapter: string;
  subtopic: string;
  selected_option: string;
  correct_option: string;
  time_spent_seconds: number;
  difficulty_estimate: "low" | "medium" | "high";
  has_visual: boolean;
};

type WrongVisualRow = AttemptQuestionRow & { question_image_url: string; selected_option: string };

function average(total: number, count: number) {
  if (count === 0) return 0;
  return Number((total / count).toFixed(2));
}

function accuracy(correct: number, total: number) {
  if (total === 0) return 0;
  return Number(((correct / total) * 100).toFixed(2));
}

function aggregateRows(
  rows: AttemptQuestionRow[],
  getKey: (row: AttemptQuestionRow) => string
): AggregateRow[] {
  const groups = new Map<
    string,
    {
      attempted_questions: number;
      correct: number;
      incorrect: number;
      total_time_seconds: number;
    }
  >();

  for (const row of rows) {
    if (!row.selected_option) continue;
    const key = getKey(row);
    const current = groups.get(key) ?? {
      attempted_questions: 0,
      correct: 0,
      incorrect: 0,
      total_time_seconds: 0,
    };
    current.attempted_questions += 1;
    current.total_time_seconds += row.time_spent_seconds;
    if (row.is_correct) current.correct += 1;
    else current.incorrect += 1;
    groups.set(key, current);
  }

  return [...groups.entries()]
    .map(([key, value]) => ({
      key,
      ...value,
      avg_time_seconds: average(value.total_time_seconds, value.attempted_questions),
      accuracy_percent: accuracy(value.correct, value.attempted_questions),
    }))
    .sort((a, b) => b.total_time_seconds - a.total_time_seconds);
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

  const attemptRows: AttemptQuestionRow[] = questions.map((question) => {
    const selected = attempt.answers[question.question_number] ?? null;
    return {
      question_number: question.question_number,
      subject: subjectLabel(question.subject_id),
      chapter: question.chapter_name,
      subtopic: question.subtopic ?? question.chapter_name,
      question_text: question.question_text,
      options: question.options.map((option) => `${option.label}. ${option.text}`),
      correct_option: question.correct_option,
      question_image_url: question.question_image_url ?? null,
      selected_option: selected,
      is_correct: selected ? isAnswerCorrect(question, selected) : false,
      is_marked_for_review: attempt.markedForReview.includes(question.question_number),
      time_spent_seconds: attempt.timeSpentByQuestion?.[question.question_number] ?? 0,
      difficulty_estimate:
        question.difficulty === "easy"
          ? "low"
          : question.difficulty === "hard"
            ? "high"
            : "medium",
      has_visual: question.has_visual,
    };
  });

  const attemptedRows = attemptRows.filter((row) => row.selected_option);
  const incorrectRows = attemptedRows.filter((row) => !row.is_correct);
  const correctRows = attemptedRows.filter((row) => row.is_correct);

  const totalAttemptedTime = attemptedRows.reduce((sum, row) => sum + row.time_spent_seconds, 0);
  const avgAttemptTime = average(totalAttemptedTime, attemptedRows.length);
  const avgTimeOnCorrect = average(
    correctRows.reduce((sum, row) => sum + row.time_spent_seconds, 0),
    correctRows.length
  );
  const avgTimeOnIncorrect = average(
    incorrectRows.reduce((sum, row) => sum + row.time_spent_seconds, 0),
    incorrectRows.length
  );

  const toPaceIssue = (row: AttemptQuestionRow): PaceIssueRow => ({
    question_number: row.question_number,
    subject: row.subject,
    chapter: row.chapter,
    subtopic: row.subtopic,
    selected_option: row.selected_option || "NA",
    correct_option: row.correct_option,
    time_spent_seconds: row.time_spent_seconds,
    difficulty_estimate: row.difficulty_estimate,
    has_visual: row.has_visual,
  });

  const top5SlowestWrong = [...incorrectRows]
    .sort((a, b) => b.time_spent_seconds - a.time_spent_seconds)
    .slice(0, 5)
    .map(toPaceIssue);
  const top5FastestWrong = [...incorrectRows]
    .sort((a, b) => a.time_spent_seconds - b.time_spent_seconds)
    .slice(0, 5)
    .map(toPaceIssue);

  const accuracyByDifficulty = {
    easy: { correct: 0, total: 0 },
    medium: { correct: 0, total: 0 },
    hard: { correct: 0, total: 0 },
  };
  for (const row of attemptedRows) {
    const key =
      row.difficulty_estimate === "low"
        ? "easy"
        : row.difficulty_estimate === "high"
          ? "hard"
          : "medium";
    accuracyByDifficulty[key].total += 1;
    if (row.is_correct) {
      accuracyByDifficulty[key].correct += 1;
    }
  }

  const visualRows = attemptedRows.filter((row) => row.has_visual);
  const textOnlyRows = attemptedRows.filter((row) => !row.has_visual);
  const visualQuestionStats = {
    visual: {
      correct: visualRows.filter((row) => row.is_correct).length,
      total: visualRows.length,
      avg_time_seconds: average(
        visualRows.reduce((sum, row) => sum + row.time_spent_seconds, 0),
        visualRows.length
      ),
    },
    text_only: {
      correct: textOnlyRows.filter((row) => row.is_correct).length,
      total: textOnlyRows.length,
      avg_time_seconds: average(
        textOnlyRows.reduce((sum, row) => sum + row.time_spent_seconds, 0),
        textOnlyRows.length
      ),
    },
  };

  const timeAggregates = {
    by_subject: aggregateRows(attemptRows, (row) => row.subject),
    by_chapter: aggregateRows(attemptRows, (row) => `${row.subject}::${row.chapter}`),
    by_subtopic: aggregateRows(
      attemptRows,
      (row) => `${row.subject}::${row.chapter}::${row.subtopic}`
    ),
  };

  const prompt = `You are an expert NEET coach and exam analyst.
Your goal is to produce an actionable score-improvement diagnosis from this attempt.
Do not give generic advice.

Rules:
- Every weakness must cite real question numbers from the payload.
- Use provided subtopic, chapter, and subject as the source of truth; do not invent unrelated subtopics.
- Group weaknesses by subtopic inside each chapter.
- Categorize errors using: concept_gap, formula_misremembered, silly_mistake, time_pressure, negative_marking_gamble, option_misread, diagram_misread, language_trap, unit_conversion_error, sign_error.
- Prioritize misses on easy questions before medium/hard misses.
- If NCERT page numbers are uncertain, explicitly say to verify chapter examples instead of inventing pages.
- For every wrong visual question with an attached image, classify the diagram subtype as one of: circuit, ray_diagram, graph, biological_diagram, chemical_structure, molecular_geometry, data_table, other.
- For every Chemistry mistake cluster, include 2-3 recurring NCERT keywords in the action text.
- For every weak subtopic, compute a gap_severity (1-5) where easy misses are weighted highest.
- Use the supplied aggregate stats (time_aggregates, pace_stats, accuracy_by_difficulty, visual_question_stats) for all numeric claims; do not estimate numbers.
- Map pace flags explicitly: slow_correct for time_spent_seconds > (1.5 * avg_attempt_time_sec), and fast_wrong for time_spent_seconds < (0.5 * avg_attempt_time_sec).
`;

  const payloadSummary = {
    score_summary: {
      score: score.score,
      correct: score.correct,
      incorrect: score.incorrect,
      unanswered: score.unanswered,
      accuracy_percent: Number(score.accuracyPercent.toFixed(2)),
    },
    time_aggregates: timeAggregates,
    pace_stats: {
      avg_attempt_time_sec: avgAttemptTime,
      avg_time_on_correct_sec: avgTimeOnCorrect,
      avg_time_on_incorrect_sec: avgTimeOnIncorrect,
      top5_slowest_wrong: top5SlowestWrong,
      top5_fastest_wrong: top5FastestWrong,
    },
    accuracy_by_difficulty: accuracyByDifficulty,
    visual_question_stats: visualQuestionStats,
    attempt_rows: attemptedRows,
  };

  const visualPriority = {
    low: 0,
    medium: 1,
    high: 2,
  } as const;
  const wrongVisualRows: WrongVisualRow[] = [...incorrectRows]
    .filter(
      (row): row is WrongVisualRow =>
        Boolean(row.has_visual && row.question_image_url && row.selected_option)
    )
    .sort((a, b) => visualPriority[a.difficulty_estimate] - visualPriority[b.difficulty_estimate])
    .slice(0, 15);

  const baseParts: any[] = [{ text: prompt }, { text: JSON.stringify(payloadSummary) }];
  const multimodalParts = [...baseParts];
  for (const row of wrongVisualRows) {
    multimodalParts.push({
      text: `Image context for Q${row.question_number} (${row.subject} - ${row.chapter}).`,
    });
    multimodalParts.push({
      fileData: {
        mimeType: "image/png",
        fileUri: row.question_image_url,
      },
    });
  }

  let response;
  try {
    response = await model.generateContent({
      contents: [{ role: "user", parts: multimodalParts }],
      generationConfig: {
        responseMimeType: "application/json",
      },
    });
  } catch (error) {
    if (wrongVisualRows.length === 0) {
      throw error;
    }
    response = await model.generateContent({
      contents: [{ role: "user", parts: baseParts }],
      generationConfig: {
        responseMimeType: "application/json",
      },
    });
  }

  const text = response.response.text().trim();
  return JSON.parse(text) as AnalysisOutput;
}

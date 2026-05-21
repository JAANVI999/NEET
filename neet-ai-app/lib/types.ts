// #genai - Shared app-level type models.
export type OptionLabel = "A" | "B" | "C" | "D";

export type QuestionOption = {
  label: OptionLabel;
  text: string;
};

export type QuestionRecord = {
  id: string;
  question_number: number;
  subject_id: number;
  chapter_id: number | null;
  question_text: string;
  question_image_url: string | null;
  options_image_url?: string | null;
  options_display_mode?: "text" | "numbered";
  options: QuestionOption[];
  correct_option: OptionLabel;
  correct_options?: OptionLabel[];
  chapter_name: string;
  explanation: string | null;
  subtopic: string | null;
  difficulty: "easy" | "medium" | "hard" | null;
  has_visual: boolean;
  needs_review?: boolean;
};

export type AttemptState = {
  paperId: string;
  startedAt: number;
  timeLeftSec: number;
  currentIndex: number;
  answers: Record<number, OptionLabel>;
  markedForReview: number[];
  visited: number[];
  timeSpentByQuestion: Record<number, number>;
  lastQuestionStartAt?: number;
  submittedAt?: number;
};

export type ScoreBreakdown = {
  total: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  score: number;
  accuracyPercent: number;
};

export type AnalysisOutput = {
  summary_scoreboard: {
    score: number;
    correct: number;
    incorrect: number;
    unanswered: number;
    accuracy_percent: number;
    percentile_estimate_note: string;
  };
  subject_drilldown: Array<{
    subject: string;
    accuracy_percent: number;
    time_spent_seconds: number;
    score_contribution: number;
    weak_chapters: Array<{
      chapter: string;
      subtopics: Array<{
        subtopic: string;
        mistake_type_breakdown: Array<{
          mistake_type: string;
          question_numbers: number[];
          action: string;
        }>;
      }>;
    }>;
  }>;
  error_patterns_global: Array<{
    mistake_type: string;
    impact: string;
    fix: string;
  }>;
  time_audit: string[];
  negative_marking_advice: string[];
  fourteen_day_plan: Array<{
    day: number;
    target: string;
    tasks: string[];
  }>;
  quick_wins: string[];
  strong_chapters: string[];
  motivation_note: string;
};

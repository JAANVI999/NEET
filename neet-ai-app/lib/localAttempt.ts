// #genai - Browser persistence for in-progress attempts.
import type { AttemptState } from "@/lib/types";

export const EXAM_DURATION_SECONDS = 200 * 60;

function getKey(paperId: string) {
  return `neet:attempt:${paperId}`;
}

export function readAttempt(paperId: string): AttemptState | null {
  if (typeof window === "undefined") {
    return null;
  }
  const raw = window.localStorage.getItem(getKey(paperId));
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as AttemptState;
  } catch {
    return null;
  }
}

export function saveAttempt(state: AttemptState) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(getKey(state.paperId), JSON.stringify(state));
}

export function clearAttempt(paperId: string) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(getKey(paperId));
}

export function createFreshAttempt(paperId: string): AttemptState {
  return {
    paperId,
    startedAt: Date.now(),
    timeLeftSec: EXAM_DURATION_SECONDS,
    currentIndex: 0,
    answers: {},
    markedForReview: [],
    visited: [1],
    timeSpentByQuestion: {},
    lastQuestionStartAt: Date.now(),
  };
}

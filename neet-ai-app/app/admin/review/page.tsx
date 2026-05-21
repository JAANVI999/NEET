// #genai - Admin review page: shows all questions (published + unpublished) for review and image management.
import { getAllQuestionsServer } from "@/lib/questions";
import { AdminReviewClient } from "./AdminReviewClient";

export default async function ReviewPage() {
  const questions = await getAllQuestionsServer();
  return <AdminReviewClient questions={questions} />;
}

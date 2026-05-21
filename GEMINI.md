# Project Overview

This is a frontend web application built with **React** and **Vite**. The purpose of the project is to provide an online quiz assessment application based on the NEET (UG) 2025 exam paper (Code 45).

Key features and architecture:
*   **Data Pipeline:** The project includes Node.js scripts (`scripts/extract-pdf-text.mjs` and `scripts/build-questions-json.mjs`) that parse the raw text from an official NEET 2025 PDF (`public/neet-2025-paper.pdf`) and structure it into a categorized JSON format (`src/data/neet2025Questions.json` with 180 questions).
*   **Quiz Interface:** The main application (`src/App.jsx`) offers an interactive quiz experience. It allows users to answer questions, mark questions for review, and navigate through the 180 questions across Physics, Chemistry, Botany, and Zoology sections.
*   **Local Persistence:** The application uses browser `localStorage` extensively to save the user's progress, selected answers, marked questions, and current phase. This ensures that the user's state is not lost if the page is refreshed.
*   **Export:** Users can export their selected answers as a JSON file upon completing the quiz. Automated scoring is currently noted as a future feature.

# Building and Running

Ensure you are in the `neet-questions` directory where the `package.json` is located.

*   **Install dependencies:**
    ```bash
    npm install
    ```
*   **Start the development server:**
    ```bash
    npm run dev
    ```
*   **Build for production:**
    ```bash
    npm run build
    ```
*   **Preview production build:**
    ```bash
    npm run preview
    ```
*   **Run linter:**
    ```bash
    npm run lint
    ```

**Data Processing Scripts:**
*   To extract raw text from the original PDF: `npm run extract-text`
*   To parse the raw text and generate the `questions.json` data file: `npm run build-questions`

# Development Conventions

*   **Framework:** React 19 with Vite.
*   **State Management:** Standard React Hooks (`useState`, `useEffect`, `useCallback`, `useMemo`) are used. App state relies heavily on synchronization with `localStorage` for durability.
*   **Styling:** Vanilla CSS (`App.css`, `index.css`) without utility frameworks like Tailwind.
*   **Code Structure:** The application logic is currently heavily centralized in `src/App.jsx` for ease of prototyping.
*   **Tooling:** ESLint is configured for linting. Data extraction relies on `pdf-parse` in standalone Node module scripts.

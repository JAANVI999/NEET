# NEET 2025 Practice App

<!-- #genai -->

Next.js + Supabase web app for NEET full-length practice tests and Gemini-powered analysis.

## Quick Start

1. Install deps:
   - `npm install`
2. Ensure `.env.local` has:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
3. Apply schema in Supabase SQL editor:
   - `supabase/schema.sql`
4. Start dev server:
   - `npm run dev`

## Routes

- `/` landing page
- `/test/neet-2025/instructions` instructions screen
- `/test/neet-2025` exam interface
- `/test/neet-2025/result` score and AI analysis
- `/admin/review` review extracted questions

## One-Time Digitization Scripts

- `node scripts/01_render_pdf_to_pages.mjs`
- `node scripts/02_extract_with_gemini.mjs`
- `node scripts/03_crop_diagrams.mjs`
- `node scripts/04_parse_answer_key.mjs`
- `node scripts/05_seed_supabase.mjs`

# Decisions

- **2026-11-06 — Documentation:** concise English per owner; student UI remains Polish.
- **D5 correction:** the supplied 2025 key and [official PDF](https://jersz.pl/wp-content/uploads/2025/12/AM-2025-KLUCZ-POP.pdf) give **C/B/A/B** for 1/11/21/30 in class 4P. PRD v1.1 says C/A/D/C. Use the verified PDF. The PDF has text letters, not graphical marks.
- **Publication:** owner instructed “Just use them and say what is the source.” Record this decision and attribution; do not claim an open license.
- **Architecture:** static Vite/TypeScript, local KaTeX assets, Python standard-library importer using Poppler. No backend, accounts, analytics or daily history.
- **Deployment:** GitHub Pages at `/mat-trener/`. No Sites hosting. Owner follow-up authorizes pushing and online publication/testing; the Pages workflow is now prepared locally.
- **2026-11-06 — Pages repair:** branch/root publication served the source HTML instead of the compiled app. The owner switched Pages to GitHub Actions. Regenerated the incomplete npm lockfile from the registry (same direct dependency pins), including integrity hashes and Linux native packages; a regression check rejects incomplete entries. Publish only the workflow's validated `dist/` artifact.
- **2026-11-06 — Learning feedback:** owner's follow-up supersedes the PRD's final-only scoring: show the current score after every answer selection, change or clear in all modes. Keep official answers in final review. Display topic labels, distinct correct/wrong/blank colors and symbols, and a header mode-choice action with confirmation before abandoning an active attempt.

- **2026-11-06 — Full archive:** owner's request for all years expands the bank to all available class-IV editions, 2005–2019 and 2021–2025. The supplied archive has no class-IV 2020 paper. Preserve original wording; normalize superscript clock times to HH:MM and show the source year for date-dependent problems.
- **Official key exceptions:** 2012/14 explicitly accepts D and E; store both. For 2018/16 the official footnote awards all answers, including blank, full credit. Represent that as a documented cancellation with `answer: null`, never an invented answer. A full year remains available when every cancelled record has an explicit official scoring decision; unresolved cancellations still fail validation. Exclude cancelled tasks from random practice. This refines the PRD's blanket exclusion of cancelled editions using the source evidence.

## Authored explanations (2026-11-06)

The user requested a short explanation per question and selected final-review display. Only wrong answers reveal the guide; correct, unanswered and active questions do not. `wyjasnienie.json` stores plain Polish text (safe text rendering), author, approved task hash and an independent review hash. Official source TeX and keys remain unchanged. Existing snapshots without guides remain compatible. These are Mat-Trener explanations, not organizer solutions.

## Grade IV collections (2026-12-23)

The owner selected “Publish reviewed material from both collections with source attribution” for Kółko XIII and Kangur. Keep the original PDFs/JPEG sheets and keys outside Git and the deployed build. This records the project owner’s decision. Permission from the Kangur rights holders for public adaptations has not been documented. [AKSF internal regulations, §6.2](https://www.aksf.org/documents/KSF-Internal-Regulations-English.pdf#page=3) identify AKSF as the owner of the competition questions and address use by active members.

For Kółko XIII, the class IV section is on PDF pages 3 and 4 of every supplied series. Use the printed numbering, including multi-part puzzles counted as one problem. Keep the exercises open-ended. The series 2 key gives an incorrect sum for one final entry in task 1. The series 14 key has inconsistent numbering and omits the third board for task 6. The workbook presents the questions independently of these keys.

For Kangur, Maluch serves grades III–IV. The archive has a 2009 key but no matching Maluch paper. In 2010 and 2011 the four M files are successive pages of one edition. The full-year simulator uses the contest's 75 minutes, 24 starting points and a deduction of one quarter of a question's value for a wrong answer. The short-practice budgets of 2, 3 and 4½ minutes are trainer settings. The 2024–2026 texts are Polish adaptations with authored guides. Earlier editions use links to their reviewed organizer pages paired with the Maluch answer column. A fully transcribed edition takes precedence when sampling a year.

## Trening 25 (2026-12-27)

The owner confirmed continued hosting of the existing Kangur material on GitHub Pages. The 25-minute programme uses separate authored questions and hides feedback until submission. The original modes keep live scoring. The curriculum starts from the supplied v1.0.0 pack at reference 3e39300. Each item and drawing is bound to the review of its pattern. The source archive stays outside the repository.

The owner requested free choice of week and task type after losing local history. Progress now suggests a week without locking any of them. The plan, topics, parent panel and ongoing exercise have separate URLs. A bookmark restores the selected content. It contains no answers or history. Focused practice uses only reserve items so it cannot expose future mini contests.

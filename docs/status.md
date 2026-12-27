# Delivery status

Alfik: 600 source-checked tasks across all 20 available class-IV editions (2005–2019, 2021–2025), three modes, timed sessions, recovery, official scoring, answer review and image zoom.

Follow-up UI: correct/wrong/blank responses have distinct colors and symbols; named topic tags appear during questions and review; scores update after every selection/change/clear; a header action returns to mode choice after confirming an active attempt. Source years are visible for historical date context.

Archive review: all paper pages and class-IV key columns checked; 33 diagram crops retained. The 2012/14 key accepts D or E. The annulled 2018/16 receives full official credit even when blank and is excluded from training/mix. Source URLs, hashes, crop coordinates and review approvals are recorded in `dane/`.

Kółko XIII: 31 grade IV series, 354 open-ended problems, 20 topics. Each has editable TeX and a page locator. The reader supports ordered series, topic sets and bookmarkable eight-question mixes. Each topic has an authored introduction and one or two worked examples, also included in the print workbook.

Kangur: 408 keyed questions in 17 Maluch papers, 2010–2026. The 2024–2026 editions have 72 self-contained adaptations with Polish explanations. The earlier 336 use the organizer’s original pages or a printout with in-app scoring. Each full paper has 24 questions and 75 minutes. Short training uses 8 questions of one value. A mix uses three 3-point, three 4-point and two 5-point questions.

Validation covers the reviewed banks, source pages, key alignment, classroom topics, sampling, release assets, phone and tablet navigation, session recovery and final review.

Delivery: coherent commits on `main`, normal SSH pushes to `git@github.com:TJetka/mat-trener.git`. GitHub Pages uses the existing GitHub Actions workflow to publish validated `dist/` at <https://tjetka.github.io/mat-trener/>. Raw PDFs and generated artifacts remain excluded. No workflow changes were needed for this update.

Offline review copy: run `node narzedzia/offline-preview.mjs` after a build, then open `lokalne/podglad.html`. This is not the deployment artifact.

Alfik explanations: all 600 tasks have a short authored Polish guide, shown only for wrong answers in the final review. Each guide has an independent approval bound to the exact question/key version. Historical year context, D/E acceptance and cancellation are preserved. Old snapshots without guides remain readable. The content audit is recorded in `dane/audyty/wyjasnienia-2026-11-06.json`.

Trening 25 content: 52 reviewed authored patterns, 736 items, 100 SVG diagrams. The 12-week plan uses 444 individual IDs and 292 reserves. A missing approval withholds the course. A stale approval blocks publication.

Trening 25 opens from the Kangur header or the fourth card. All weeks and topics are bookmarkable. The plan stays accessible during practice. Its session, optional durable history and parent reports are isolated from the historical contests. See [training notes](kangur25.md) for the review process and remaining limits.

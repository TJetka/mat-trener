# Source audit — 2026-11-06

- Supplied directory: 40 PDFs; paired papers/keys for 2005–2019 and 2021–2025. No 2020 pair.
- Seven keys (2005–2011) lack useful text and need OCR/manual reading. Inventory and SHA-256 hashes: local `lokalne/inwentaryzacja.json`.
- Imported 2024 and 2025: 30 tasks each, all five options, paper pages 1–2, key page 1. All text and key cells compared with PDF renders. Neither paper has task/option illustrations.
- 2025 D5 correction: questions 1/11/21/30 are **C/B/A/B**, not the PRD example. See [decisions](decisions.md).
- Rules: paper headers confirm 75 minutes and quarter-point penalties; [JERSZ §8](https://jersz.pl/konkurs/alfik-matematyczny/) specifies starting points equal to question count. The current rules page is 2026/27; source editions and rule version are recorded separately.
- Publication follows the owner's instruction to use the materials and attribute the source. Exact document URLs/hashes are in `dane/edycje/`; the app shows paper/key links.

| Group | 2024 | 2025 |
|---|---:|---:|
| Numbers | 9 | 4 |
| Geometry | 3 | 4 |
| Logic | 6 | 9 |
| Combinatorics | 5 | 1 |
| Measures/data | 7 | 12 |

Boundary decisions: 2024/28 is combinatorics (double counting); 2025/25 is numbers (remainders); calendar/clock tasks are measures. These groups describe the decisive step, not the story setting. All 60 tasks passed the historical-bank browser rendering check; desktop and 360px screenshots were reviewed on 2026-11-06.

## Archive expansion

All 18 remaining class-IV papers (540 questions) and their keys were compared with PDF renders. The checked-in bank now contains 600 tasks across 20 complete editions. Scanned keys from 2005–2011 were transcribed visually; later key columns were extracted spatially and checked visually. The November 2021 key is on page 3 of the source report.

Preserved 33 diagram/option crops in 2005–2011. Crop coordinates and two masks removing adjacent prose are recorded per task; the diagram content is unchanged. Clock superscripts use readable HH:MM text. Removed publisher footers accidentally captured in the last option; repaired two printed word wraps in 2005. Original source files remain local and unchanged.

2012/14 accepts D or E. The official 2018/16 cancellation awards full credit for A–E and blank. Both exceptions retain exact source references and are covered by scoring/validation tests. No answers were inferred by solving. Source hashes, extraction configuration, Poppler version and preparation Git SHA: `dane/audyty/archiwum-2026-11-06.json`.

## Authored explanations — 2026-11-06

All 600 records now have a separate `wyjasnienie.json`, bound to the approved task/key hash and independently hashed for review. Guides are original Polish plain text, not organizer solutions. All source diagrams referenced by guides were inspected; original TeX, metadata and edition records remain unchanged. Dates use the edition year. The 2012/14 guide explains the official D/E exception; 2018/16 records the cancellation without inventing an answer. Config, input/content hashes, per-edition counts and preparation Git SHA are recorded in `dane/audyty/wyjasnienia-2026-11-06.json`.

## Kółko XIII and Kangur — 2026-12-23

Preparation started from commit `39e56cb785255fb4ca7db5173f572e5b35ac10bb`. The grade IV sheets were identified by their printed class headings in all 31 supplied PDFs. Text was extracted with Poppler 26.01.0 and compared with the rendered pages. There are 354 numbered tasks and 143 diagram files. Series manifests bind source hashes, crop rectangles, question ordering and topic assignments to the reviewed TeX. The compiled print workbook uses the same question and diagram files as the web bank.

The [Kraków archive](https://kangur-krakow.pl/viewpage.php?page_id=68) yielded Maluch papers and keys for 2010–2026. SHA-256 digests, the 24-letter Maluch column, URLs and page boundaries are in `dane/kangur/archiwum.json`. The 2010, 2011 and 2014 key columns were read from scans. Each of the 72 local adaptations from 2024–2026 has a key locator, tagged question, guide and independent review data. There are 88 diagram files across these three editions. Pages 2–4 of the 2025 scan were turned upright before cropping. Earlier editions retain the organizer's original page layout.

# Mat-Trener

A Polish mathematics trainer for grade IV. Open a collection directly or switch tabs on the home screen.

| Collection | What you can practise |
|---|---|
| [Alfik](https://tjetka.github.io/mat-trener/?dzial=alfik) | 600 questions from 20 editions. Train by point value, mix levels or take a full paper. |
| [Kółko XIII](https://tjetka.github.io/mat-trener/?dzial=kolko-xiii) | All 354 open-ended problems from series 1–31. Work in a notebook, follow a series, choose one of 20 topics or draw a mix of eight. Each topic includes a short introduction and worked examples. Bookmark any problem or mix to return to it. |
| [Kangur Maluch](https://tjetka.github.io/mat-trener/?dzial=kangur) | 17 full papers from 2010–2026. The 72 questions from 2024–2026 include local diagrams, A–E choices, tags and Polish hints after a wrong answer. For earlier years, open the organizer’s page beside the answer buttons or use a printout. Tick the older-paper option to include these questions in training and mixes. |
| [Trening 25](https://tjetka.github.io/mat-trener/?dzial=kangur&tryb=25) | Choose any of 12 weeks or practise [one of 52 topics](https://tjetka.github.io/mat-trener/?dzial=kangur&tryb=25&widok=tematy). Week and topic bookmarks work without saved history. Results appear after submission. Enable history on the plan or in the [parent panel](https://tjetka.github.io/mat-trener/?dzial=kangur&tryb=25&widok=rodzic) to keep progress between visits. See [training notes](docs/kangur25.md). |

Full contest papers have a timer, live scoring and final review against official keys. An interrupted attempt resumes in the same browser tab. Kółko XIII practice is untimed and unscored.

## Run

Requires Node 24, Python 3.11 and [uv](https://docs.astral.sh/uv/). PDF import also needs Poppler (`pdftotext`, `pdftoppm`).

```sh
npm ci
uv sync --frozen
npm run dev
```

Open the printed URL under `/mat-trener/`.

```sh
npm test                 # Python and TypeScript tests
npm run lint
npm run build           # validate, type-check, package dist/
npx playwright install chromium
npm run test:e2e         # locally intercepted requests
npm run release:check
```

## Layout

| Directory | Purpose |
|---|---|
| `src/` | UI, random sampling, deadlines, scoring |
| `dane/` | Editable edition manifests, LaTeX tasks, reviewed explanations, taxonomy |
| `narzedzia/` | Import, validation, review and build tools |
| `tests/` | Authored fixtures and acceptance tests |
| `lokalne/`, `public/`, `dist/` | Ignored local/generated artifacts |

The complete Kółko XIII workbook can also be typeset from [zbior.tex](dane/szuman/zbior.tex). See [adding a year](docs/import.md), [status and blockers](docs/status.md), [stories](docs/backlog.md) and [source audit](docs/data-audit.md).

GitHub Pages must use **Settings → Pages → Source → GitHub Actions**. The existing workflow validates the app and publishes only `dist/` to <https://tjetka.github.io/mat-trener/>. Publishing the repository root directly serves uncompiled TypeScript and leaves the loading message on screen.

Tasks and official answers: **Łowcy Talentów JERSZ**, [Alfik archive](https://jersz.pl/konkurs/alfik-matematyczny/). Each edition records exact URLs, PDF hashes and the owner's publication instruction. The Kółko XIII source is **Szkolne Koło Matematyczne w Szczecinie**, class IV sheets from the supplied 2025/26 collection. Kangur tasks are credited to **Kangourou Sans Frontières / Towarzystwo Upowszechniania Wiedzy i Nauk Matematycznych**, with papers and keys from the [Kraków archive](https://kangur-krakow.pl/viewpage.php?page_id=68) and [contest rules](https://www.kangur-mat.pl/zasady.php). The raw papers and key scans stay in workspace `data/`. Publication decisions and source discrepancies are in [decisions](docs/decisions.md). KaTeX 0.16.21 and WOFF2 fonts are vendored under their included MIT notice; runtime requests use no CDN.

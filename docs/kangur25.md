# Trening 25

Open `?dzial=kangur&tryb=25` under the Pages base. The fourth Kangur card offers direct start, the weekly plan and the parent panel. The historical bank carries only the release identifier. The separate course loads on entry.

## Content and release

The supplied 1.0.0 pack contains 40 solve patterns and 12 reasoning patterns. The original archive and product brief stay outside Git. The editable drafts and plan live in `dane/kangur25/`. The editorial pass sampled every pattern, checked numerical variants against the supplied verifier and inspected the diagrams. In F16 the learner shades the blank grid. Levels are design estimates. There is no learner calibration or official contest endorsement.

Inspect variants, distractors, keys, reasoning, independent checks and accessible diagrams together. Change the item version when revising a published item. Record a pattern review only after inspection, using `uv run python -m narzedzia.kangur25 --family FAMILY --reviewer NAME --note NOTE`. The review file binds each complete record to the source snapshot, tool, reviewer and image hashes. Plan changes require separate review of its digest. A missing approval withholds the entire course. Altered reviewed records fail validation.

Run the commands in the README. The build emits only reviewed fields and reachable SVGs. Client-side scoring keeps the key out of the working UI, but a downloaded static file is readable.

## Sessions and history

One planned completion per local date advances the plan. Extra work uses reserves or previous sets. The mini is fixed. Other planned days can exchange up to two compatible slots. A prior blank gets priority for a four-minute retry. Revealing the answer switches it to a different variant. The retry outcome records the choice at the end of those four minutes, even if the final card changes. Parents can record assistance. Spaced retries use 2, 7 and 14 calendar days from actual attempts.

The clock uses absolute deadlines. Visible work uses monotonic elapsed time. The review snapshot is taken once. Submission locks choices and starts a two-minute discussion. The summary remains readable afterwards. A changed bank requires a decision before discarding an incompatible attempt.

The default key is `mat-trener:k25:active:v1` in session storage. Opting in moves the document to `mat-trener:k25:history:v1` in local storage on the same browser profile. Open tabs observe changes and check the previous revision before writing. There is no server sync. The parent panel exports CSV and can erase only training data after confirmation. The paper form keeps known and assisted attempts separate from short-session results. Recording a paper never advances the weekly plan.

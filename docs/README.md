# Documentation & Report Archive

The repository root previously held 100+ phase-by-phase verification notes and forensic audit logs generated across development milestones (`R2` through `R12` and `Stage 5` through `Stage 9`). Everything is now organized cleanly by purpose and phase:

## Structure

- **[`current/`](./current/)** — Active documentation describing the current platform:
  - `ROAD-ATLAS-REVIEW.md` — UI, map & visual review notes
  - `ROAD-COVERAGE.md` — Municipal street scanning & local SegFormer satellite vision guide
  - `TERRAIN-AUDIT.md` — Terrain elevation & exposure screening audit
  - `TERRAIN-METHODS.md` — Hazard threshold & terrain computation methodology
  - `RESEARCH-GAPS.md` — Known empirical gaps & open modeling limitations
- **[`audits/`](./audits/)** — Cross-cutting forensic, provenance, scientific-claim, and dependency audits (including `scientific_claim_audit.md` and `unsupported_claims.md`).
- **[`reports/`](./reports/)** — Historical phase-wise delivery & validation reports grouped by milestone:
  - `r2-r4/` — Dashboard runtime, earthquake chain, emergency routing, timeline & budget provenance (`R2`–`R4`)
  - `r5-r6/` — Calibration, holdout validation, context matrices & UI cleanup (`R5`–`R6`)
  - `r7/` — Physics validation, paper-to-code traceability & registry checks (`R7.1`–`R7.2`)
  - `r8/` — Flood connectivity, uncertainty, holdout strategy & production boundary (`R8`)
  - `stages/` — Road fusion, heatwave validation, adaptation scenarios, validation explorer & Render deployment (`Stage 5`–`Stage R12`)
  - `misc/` — Presentations & standalone calibration summaries

> Back to the main project guide: [`README.md`](../README.md)

# Topic 3 Research Site Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution. Steps use checkboxes to track the implementation.

**Goal:** Deliver the approved Overview, Compare, Explore, and Methods site using the frozen held-out results.

**Architecture:** Static pages share a navigation bar and stylesheet. Overview and Compare consume the archived summary; Compare also reads the held-out index and links each pair to the existing workbench.

**Tech stack:** HTML, CSS, native JavaScript modules, Node's test runner, Python's local HTTP server.

**Spec:** [Approved design](../specs/2026-11-19-topic3-research-site-design.md)

## Global constraints

- Keep the frozen experiment artifacts and existing Explore views.
- Work on the authorized local B-WORK checkout. Deliver workspace changes for review without Git writes or publishing.

## Review focus

- Legacy instance, bundle, and anchor URLs preserve their original destination.
- Point positions preserve real values, including zero and coincident observations.
- A pair containing a missing, foreign, or incorrectly classified run never restores a partial comparison.
- Browser Back restores the comparison conditions and expanded load.
- Frequency totals remain based on complete, within-instance reference sets.

## Tasks

- [x] Add regression checks for archived numerical data, stable chart placement, route compatibility, and exact pair startup.
- [x] Build the shared data module, Compare page, distribution plot, details, and frequency table.
- [x] Build Overview and Methods. Preserve legacy redirects and integrate the existing Explore page with the shared navigation and validated pair links.
- [x] Update the README entry and run the full JavaScript suite.
- [x] Verify the desktop Overview → Compare → Explore → Back path and check local HTTP delivery.
- [x] Verify narrow plot point spacing in the JavaScript suite.
- [ ] Visually confirm the narrow layout in the browser. Preview reconnection timed out after the desktop checks.

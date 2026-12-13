# AGENTS.md

Guidance for AI coding agents working in this repository.

## Testing, coverage and feature behaviour

- Write tests that exercise logical behaviour and real use of functions and features. Cover meaningful success, failure, boundary, and regression cases instead of only implementation details.
- Before beginning unrelated work, inspect the changed or nearby feature and its tests. If earlier human work added or changed behaviour without adequate tests, prioritise focused coverage for that behaviour before starting new feature work.
- Treat test coverage as a gap-analysis tool, not a percentage target. Run the repository's relevant coverage command when available, inspect untested changed paths, and add the smallest useful tests for uncovered logic.
- Every new or materially changed feature must include or update tests at the appropriate unit, integration, end-to-end, or documentation-test level. Keep tests readable, deterministic, and close to the behaviour they protect.
- Run the narrowest relevant checks while editing, then the repository's broader test, lint, typecheck, build, or coverage commands when practical. Report commands that could not be run and why.

## Code and feature documentation

- Use JSDoc for exported APIs and non-obvious helpers, classes, callbacks, data shapes, side effects, error behaviour, security constraints, and surprising decisions. Explain contracts and caller obligations; do not add comments that simply repeat the code or TypeScript types.
- Keep the applicable `documentation/*.md` guides current when a feature, workflow, architecture boundary, API contract, configuration value, or operational behaviour changes. Where this repository uses `Documentation/` or `docs/`, update the matching local guide instead.
- Add a focused Markdown guide only when the change introduces enduring behaviour that needs an explanation beyond code and JSDoc. Keep `README.md` as the entry point unless the repository already assigns another documentation role.
- Documentation must describe the implementation that exists now, including relevant tests, commands, constraints, and user-visible behaviour. Use Australian English and real references for externally verifiable claims.

## Wireframing and UI design

Use [the screen index](docs/wireframes/README.md) and `docs/wireframes/BigfootDS-Main.epgz` for UI work. The editable Evolus Pencil file is the design source. PNGs are review copies.

- Connect to `evolus-pencil` at `http://127.0.0.1:1919/mcp` using streamable HTTP. Check the active document, pages and affected shapes with `get_active_document`, `list_pages` and `get_page_content`. Confirm the file and any unsaved work before editing or switching documents.
- Inspect available stencils with `list_collections` and `get_shape_definition`. Reuse components, spacing and styles. Keep controls and text independently editable. Preserve hand edits, annotations, page IDs and links. If the server is unavailable, report that before attempting design edits.
- Give distinct layouts and important states their own pages. Label current behaviour and proposed ideas separately. Link the map, navigation and relevant actions to their destinations. Label handoffs to other sites explicitly. Use fictional examples and keep private data, credentials and access links out of designs and exports.
- Use `render_preview` to check changes, including text fit, alignment and destinations. Save the native file in Pencil and verify it on disk. If saving requires the user, say which file still needs saving. Use `export_page` to refresh `docs/wireframes/previews/<ID>.png` for each changed page. Update the index and map when the page set changes.
- Keep design-only tasks out of application source. Before implementing UI, check the relevant pages, annotations, approved task and service contracts against current behaviour. Flag discrepancies and report necessary deviations. A design question or planned page alone does not authorise implementation.

## Local skills

- Use the copied local skills in `.agents/skills/` when their trigger applies:
  - `alex-writing-style` for project documentation and prose.
  - `jsdoc-code-comments` for useful JSDoc and code-comment work.
  - `conventional-commit-summary` for one-line conventional commit subjects.

## Shared workspace task cards

- For BigfootDS workspace work that changes, reviews, or releases this repository, read the central task card in `web-bigfootds-wiki/src/content/docs/work-tracking/` and the versioned `web-bigfootds-wiki/agent-operations/OPERATING_CONTRACT.md`. In this workspace the wiki checkout is `../web-bigfootds-wiki`; otherwise use https://github.com/BigfootDS/web-bigfootds-wiki/tree/main/.
- Do not begin material implementation until that task card is `approved`. It must record the concrete scope, affected repositories, focused branch, acceptance criteria, verification, and independent review.
- Record progress, checks, commits, blockers, and review outcomes on the task card. Kimaki and Discord threads coordinate work but do not replace the Git-tracked record.
- These local instructions remain binding for this repository. The shared task-card policy coordinates workspace work and cannot weaken local testing, documentation, security, or release requirements.

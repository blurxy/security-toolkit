# Toolkit merge: evidence (2026-12-09)

Design: Astra (GPT-6.2, high) wrote the spec (tabs, URL scheme, header, one cross-tool action, phone layout).
Build: blurxy-site session. Checked under `wrangler dev` with `tests/toolkit-smoke.mjs`: **48/48 passed** (29 base checks plus 19 regressions from the three review rounds below).

| Check | Result |
|---|---|
| Bare /toolkit/ opens OSINT; only the active tool is visible | pass at 1280×800 and 390×844 |
| KEV tab loads the live catalog | 1,815 records · live |
| No console errors, no horizontal scroll | pass at both widths |
| Seeded ofk-case, ofk-filters, kev-follows, kev-view show up; edits write back to ofk-case | pass |
| KEV dialog → Add to case notebook → OSINT opens with the CVE, focus on its note; Back returns to KEV | pass |
| Snapshot fallback with raw.githubusercontent.com blocked | pill reads SNAPSHOT |

## Redirects (wrangler dev)

| Old URL | Status | Location | Lands on |
|---|---|---|---|
| /osint, /osint/, /osint/?q=x, /osint/index.html | 302 | /toolkit/?tool=osint | /toolkit/#osint |
| /kev, /kev/, /kev/?x=1, /kev/index.html, /kev/app.js | 302 | /toolkit/?tool=kev | /toolkit/#kev |
| /kev/#rw | 302 | /toolkit/?tool=kev (fragment kept) | /toolkit/#kev/rw |
| /kev#added | 302 | /toolkit/?tool=kev (fragment kept) | /toolkit/#kev/added |
| /toolkit/#due | n/a | n/a | /toolkit/#kev/due |
| /kev/data/kev-snapshot.json | 302 | /toolkit/data/kev-snapshot.json | the JSON |
| /toolkit | 307 | /toolkit/ | OSINT |

Not provable locally: bare `/osint?x` and `/kev?x` in production go through the hub's 307 to the slash URL first
(hub `_redirects`, live since 2026-11-15), then the rows above. Verify those on the live site after deploy.

## First-load weight (gzip)

| Page | gzip |
|---|---|
| old /osint/ | 80 KB |
| old /kev/ (html + js; then fetched the live catalog from GitHub on every load) | 17 KB + catalog |
| new /toolkit/#osint | 98 KB (KEV's code loads too; its catalog loads only when KEV opens) |

Screenshots: docs/screens/toolkit-{osint,kev}-{desk,phone}.png.

## Cross-lab review (Astra, GPT-6.2 high) round 1: NO-GO, all findings fixed

| Severity | Finding | Fix | Test |
|---|---|---|---|
| HIGH | A stale OSINT tab overwrote a CVE another tab added | merge-before-write by step id, `storage` event reload, removals tracked | two tabs: rename keeps the CVE |
| HIGH | Back with the KEV dialog or wall display open left OSINT unusable | the shell closes a hidden tool's dialog and exits wall display | Back with a KEV dialog open |
| HIGH | A malformed `ofk-case` broke both tools | both tools validate steps on read and keep valid ones | malformed case (3 checks) |
| MEDIUM | Storage full silently lost the CVE | write checked; dialog stays open with an error | storage full |
| MEDIUM | KEV's Content-Security-Policy was dropped; notebook links took any scheme | router moved to `shell.js`, KEV's CSP restored for the page; http(s)-only links | CSP present, no inline scripts; javascript: link neutralised |
| MEDIUM | Phone CSS still targeted `#sheet` and `#kiosk` | CSS id selectors prefixed by the scoper | phone: sheet on bottom edge, Wall display hidden |
| MEDIUM | A failed directory load stuck until reload | failed mounts are forgotten; Retry button | failed load: Retry |
| MEDIUM | A view change during the first catalog load was ignored | the view is recorded and applied when data arrives | view set during loading wins |
| LOW | Project notes pointed at `/#toolkit` before the board had that card | the board change (blurxy/blurxy.net) ships the `toolkit` card and maps `#osint`/`#kev` to it | board QA deep links |

## Round 2: NO-GO (3 HIGH, 1 MEDIUM), fixed

| Finding | Fix | Test |
|---|---|---|
| A pending edit in one tab could undo "New case" from another | every notebook write is a mutation applied to the latest stored case; each case has a unique `id`, and edits aimed at a replaced case are dropped | a late edit does not resurrect a replaced case |
| Focus followed the step's position after another tab removed a step | focus and selection are restored by step id; the heading takes focus if the step is gone | focus stays on the same step |
| Phone: Back during a slow hand-off opened the notebook over KEV | the shell re-checks the route after mounting; OSINT opens the sheet only while visible | phone Back during hand-off |
| `auth: "false"` read as authorized | only `true` counts | auth "false" |

## Round 3: NO-GO (3 HIGH, 1 MEDIUM), fixed

| Finding | Fix | Test |
|---|---|---|
| Two tabs writing in the same instant could still restore a replaced case | all notebook writes (OSINT and KEV) run under one browser-wide Web Lock (`navigator.locks`, name `ofk-case`) covering read, identity check and write | design; covered by the identity tests |
| An open "New case" prompt could wipe a case another tab created | the prompt remembers the case it was opened for and is refused if that changed | stale New case prompt keeps the other tab's case |
| Focus could carry into a different case containing the same tool | focus is restored only when case id and step id both match; KEV's hand-off passes both | focus leaves the note when the case is replaced |
| Full storage silently dropped edits | the draft stays as this tab's base and a "Not saved" status shows | storage full keeps the draft |

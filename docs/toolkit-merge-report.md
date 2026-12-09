# Toolkit merge: evidence (2026-12-09)

Design: Astra (GPT-6.2, high) wrote the spec (tabs, URL scheme, header, one cross-tool action, phone layout).
Build: blurxy-site session. Checked under `wrangler dev` with `tests/toolkit-smoke.mjs`: **29/29 passed**.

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

# security-toolkit

The **Security Toolkit** at https://blurxy.net/toolkit/: find OSINT tools, track exploited vulnerabilities, and
document a case. One page, two tools:

- **OSINT Field Kit** (`#osint`, the default): 2,141 link-checked OSINT tools from OSINT Framework and OSINT4ALL,
  sorted by what you start from, with a case notebook that exports a recon report.
- **KEV Watch** (`#kev`, `#kev/<view>` for `due`, `added`, `rw`, `ft`, `follow`, `all`): CISA's Known Exploited
  Vulnerabilities catalog as an ops board with EPSS scores, vendor follows, calendar export and a wall display.
  **Add to case notebook** in a CVE's details puts it in the OSINT case, so the recon report can cite it.

Built by Rafiul Bari ([blurxy.net](https://blurxy.net)). Split out of [`blurxy/blurxy.net`](https://github.com/blurxy/blurxy.net)
(then named `blurxy-worldcup26`) on 2026-11-15 with each tool's history; merged into one app on 2026-12-09.

## Layout

```
public/toolkit/index.html   shell: header, tool tabs, URL routing, the two tools' markup
public/toolkit/osint.js|css OSINT Field Kit (ids and styles scoped under #o-root)
public/toolkit/kev.js|css   KEV Watch (ids and styles scoped under #k-root)
public/toolkit/data/        osint-kit.json (tool directory) and kev-snapshot.json (fallback when CISA's mirror is down)
public/_redirects           old /osint and /kev addresses -> /toolkit/
tests/toolkit-smoke.mjs     render, saved-data, cross-tool, redirect and snapshot-fallback checks
```

Saved data stays in the visitor's browser under the same keys as before (`ofk-case`, `ofk-filters`, `kev-follows`,
`kev-view`, `kev-epss-*`), and blurxy.net is the same origin, so old notebooks and follows carry over.

## Old addresses

`/osint`, `/osint/*` and `/kev`, `/kev/*` redirect (302, temporary) to `/toolkit/?tool=osint|kev`. The browser keeps an
old `#view` fragment across the redirect, and the page turns it into `#kev/<view>`. `/kev/data/kev-snapshot.json`
redirects to `/toolkit/data/kev-snapshot.json`. A bare `/osint?x` or `/kev?x` misses the Worker routes (a route only
matches a query when it ends in `*`), so the blurxy.net hub 307s those to the slash URL first.

## Deploy and test

A Cloudflare Worker serves `public/` on the `blurxy.net/toolkit*`, `/osint*` and `/kev*` routes (`wrangler.jsonc`).
Every push to `main` deploys through Cloudflare Workers Builds (`npx wrangler deploy`).

```
npx wrangler@4.160.1 dev --port 8787
PW_CORE=/path/to/playwright-core/index.mjs node tests/toolkit-smoke.mjs http://127.0.0.1:8787 docs/screens
```

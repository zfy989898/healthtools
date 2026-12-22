# Contributing to HealthTools

HealthTools is a static site generated from one data record per calculator. This
guide covers what a change has to contain to be accepted, and the checks it must
pass before it ships. It describes the rules the code actually enforces in
`lib/gates.mjs`, `lib/build.mjs` and `lib/verify-citations.mjs`; if this file and
those scripts ever disagree, the scripts win.

## Repository layout

- `src/tools/*.mjs` — one calculator per file: an exported `tool` record and a
  pure exported `compute(inputs, constants)` function. The file name is
  `<slug>.mjs` and the slug becomes the page URL `/<slug>/`.
- `lib/build.mjs` — generates `dist/` from those records, stringifies
  `compute()` into each page, and runs the gates plus the provenance checks.
- `lib/gates.mjs` — the publication gates over every generated page and the
  deploy bundle.
- `citations.lock.json` — per-module SHA-256 and PMID list from the last
  citation check.
- `lib/verify-citations.mjs` — offline drift check between the modules and the
  lock file.
- `src/styles.css`, `src/assets/` — shared stylesheet and static assets copied
  into `dist/`.
- `tests/tools.test.mjs` — `node:test` suite over the calculator records,
  worked examples, pinned results and the citation lock.
- `docs/` — contributor and project notes; `CHANGELOG.md` — notable changes.

The site is English-only. All copy in generated pages, and everything you add
to a tool record, must be written in English.

## Adding or changing a calculator

Create or edit `src/tools/<slug>.mjs` exporting:

- `tool` — the record described below.
- `compute(inputs, constants)` — a pure function that takes the form inputs
  (strings or numbers keyed by input `id`) and the record's `constants`, and
  returns either a plain object of labelled results or `{ error: string }` for
  invalid input. Do not throw for bad input; return an `error` object instead.
  The function is serialised with `compute.toString()` and run in the browser,
  so it must be self-contained: no imports, no closures over module scope, no
  Node or DOM APIs.

Fields used by `lib/build.mjs`:

| Field | What it is |
| --- | --- |
| `slug` | URL segment, e.g. `waist-to-height-ratio-calculator`. Must match the file name. |
| `name` | Short tool name used in navigation, headings and `<title>`. |
| `h1` | Optional page heading override (falls back to `name`). |
| `seo.title` | Optional title override; otherwise `` `${name} | HealthTools` ``. Final `<title>` must be 15–70 characters. |
| `seo.desc` | Optional description override; otherwise built from `name` and `intro`. Final meta description must be 60–175 characters (`shell()` trims anything over 172 characters with an ellipsis). |
| `intro` | Lede paragraph printed under the heading. First sentence is reused in the homepage list. |
| `category` | Free-form grouping label (e.g. `body-composition`). |
| `provenance` | Source record, described below. |
| `constants` | Object exposed to `compute()` in the browser and at build time. Keep every number traceable to the cited source. |
| `formula` | `{ expression, description, citation }` — the arithmetic printed on the page, a plain-language explanation, and the citation line. |
| `inputs` | Array of form controls: `{ id, label, type: 'number', unit?, min, max }` or `{ id, label, type: 'select', optionsKey }` where `constants[optionsKey]` is an array of `{ key, label, range?, default? }`. |
| `workedExamples` | At least three `{ label, inputs }` entries. `compute()` is run on each at build time and the output is printed in the "Worked examples" table. |
| `limitation` | Plain statement of what the tool cannot tell the reader. |
| `sections` | Optional explanatory sections: `[{ h2, paragraphs: [...] }]`. These carry most of the page word count. |
| `faq` | Array of `{ q, a }`, rendered on the page and as `FAQPage` JSON-LD. |
| `related` | Array of other tool slugs linked from the "Related tools" block. |

### Provenance and citation records

`provenance` must contain:

- `source` — citation text that carries a resolvable identifier: a PMID
  (`PMID 20819243` / `PMID: 20819243`), a DOI (`doi 10.1017/...`), an
  `EFSA Journal YYYY;` reference, or the DoDI number `1308.03`. `checkProvenance()`
  in `lib/build.mjs` rejects a record whose source has none of these.
- `url` — a primary-source URL on an allowed host: PubMed
  (`pubmed.ncbi.nlm.nih.gov`), PMC (`pmc.ncbi.nlm.nih.gov`), `europepmc.org`,
  `doi.org`, `www.ncbi.nlm.nih.gov`, `efsa.onlinelibrary.wiley.com`,
  `www.esd.whs.mil`, `www.hprc-online.org`, `www.cdc.gov` or `www.heart.org`.
  Any other host fails the build.
- `retrieved` — the date the source was last checked (`YYYY-MM-DD`).
- `verified` — `true` only after a human has checked the citation against the
  original publication. A record with anything other than `true` is built as
  `noindex`, left out of the homepage tool list and the sitemap, and fails
  `node lib/verify-citations.mjs`.
- `checks` — one entry per cited source: `{ pmid, first_author, year, journal, doi }`.
  The `pmid` values here are what the lock file is compared against.

Never invent a PMID, DOI, quotation, author, year or number. If a constant
cannot be traced to a primary publication, leave it out of the page rather than
estimate it.

## Publication gates

The build runs `gates(pages)` from `lib/gates.mjs` after writing `dist/`, then
prepends the provenance problems from `checkProvenance()`. Any problem makes
`node lib/build.mjs` print `"passed": false` with a non-empty `problems` array
and exit with code 1. The gates check, per page:

- **Language and markup** — no CJK or full-width characters anywhere in the
  HTML; `<html lang="en">`; `<title>` 15–70 characters; meta description
  60–175 characters; canonical link on `https://`; `og:locale` `en_US`;
  absolute `og:image`; at least one parseable JSON-LD block with `@context`,
  `@type` and a `publisher` reference; stylesheet `/styles.css`; no blocked
  ad-network artifacts; no unresolved render artifacts (`undefined`, `NaN`,
  `[object Object]`); no hidden sponsored links.
- **Tool pages** (any page with worked examples): at least **900 words** of
  visible text, at least **3 worked examples**, every example must compute
  without `error` and without `NaN`/`Infinity` values, and the page must contain
  a "Related tools" block.
- **Non-tool pages** (home, about, methodology, privacy, disclaimer, contact):
  at least **170 words** of visible text.
- **Near-duplicates** — among indexable pages, the Jaccard similarity of
  5-word shingles (stop words removed) must be **≤ 65%**. Do not pad pages by
  copying text between them.
- **Internal linking** — every indexable page other than the homepage must be
  reachable from the homepage by following `/<slug>/` links in at most 3 hops.
- **Deploy bundle** — `dist/` must contain `robots.txt`, `sitemap.xml`,
  `ads.txt`, `BingSiteAuth.xml`, `404.html`, `styles.css`, `favicon.svg`,
  `favicon.ico`, `apple-touch-icon.png`, `og-image.png` and `_headers`.
- **Caching** — every sitemap URL must have a rule in `_headers` with
  `max-age` between 1 and 3600 and without `private`/`no-store`; `/styles.css`,
  `/favicon.ico`, `/apple-touch-icon.png` and `/og-image.png` must allow at
  least 86400 seconds. `sitemap.xml` must have no unresolved `${...}`
  placeholder.
- **Publisher identity** — the homepage must define the `Organization` node;
  its `logo.url`/`image` must exist in the bundle and its `sameAs` must be a
  GitHub repository URL.
- **Advertising** — `ads.txt` must declare a `pub-...` publisher and every
  page's AdSense loader client must match it (the build fills both from the
  `ADSENSE_PUB` environment variable).
- **External links** — links to hosts outside the allowlist are reported as
  `warnings` (not failures); prefer the primary sources listed above.

`node lib/build.mjs` prints a JSON summary: `passed`, `pageCount`,
`indexableCount`, `wordFloor`, `problems`, `warnings` and `publishedCount`.
A change is not ready while `problems` is non-empty.

## Citation lock and `citations.lock.json`

`citations.lock.json` maps each `src/tools/*.mjs` path to:

- `sha256` — SHA-256 of the module source, normalised from CRLF to LF so a
  Windows checkout hashes the same as a Linux one.
- `pmids` — the sorted list of PMIDs from `tool.provenance.checks`.

`node lib/verify-citations.mjs` (exported as `verifyCitations()`) re-reads both
sides offline and reports `"ok": false` with `problems` when:

- a module exists in `src/tools/` but is not listed in the lock;
- the lock lists a module whose file is missing;
- `provenance.verified` is not `true`;
- the module's source hash differs from the locked hash;
- the PMIDs in `provenance.checks` do not match the locked `pmids`.

The lock records the last human citation check. Do not refresh a hash just to
make the check pass: if you change a formula, a constant, a citation or any
other text in a tool module, re-read the cited publication first, then update
the lock (or ask a maintainer to) as part of the same change. CI runs
`verify-citations` before tests and build, so drift fails the pull request.

## Local checks

Use Node 20 or newer (`package.json` declares `node >= 20`; CI uses Node 22).
There are no npm dependencies to install.

```sh
node lib/verify-citations.mjs     # must report "ok": true
node --test                       # node:test suite must pass in full
```

The build needs a publisher id because the gates check that every page's ad
loader matches `ads.txt`:

```sh
# macOS / Linux
ADSENSE_PUB=ca-pub-6091770702116786 node lib/build.mjs

# Windows PowerShell
$env:ADSENSE_PUB='ca-pub-6091770702116786'; node lib/build.mjs
```

It must print `"passed": true` and `"problems": []`. Equivalent npm scripts
exist: `npm run verify:citations`, `npm test`, `npm run build`. The same three
commands run in `.github/workflows/ci.yml` on every push to `main` and every
pull request.

## Tests

Add tests for new calculators to `tests/tools.test.mjs` using `node:test` and
`node:assert/strict`. Follow the existing pattern: import `{ tool, compute }`
from the module, assert record completeness and worked-example arithmetic, pin
expected numeric results (hand-checked against the source formula), and cover
the `{ error }` branches for invalid input. Do not weaken or delete a pinned
assertion to make a change pass — if the number changes, the citation or the
formula changed and needs to be re-verified.

## Commits and pull requests

- Use conventional commit subjects: `feat:`, `fix:`, `test:`, `docs:`,
  `build:`, `ci:`, `refactor:`, with an optional scope such as `feat(a11y):`.
- Keep commits small and focused: one logical change per commit, code and its
  tests together, documentation/CHANGELOG updates separate.
- Update `CHANGELOG.md` under `## Unreleased` for user-visible changes.
- Do not commit build output (`dist/`), local state (`var/`) or secrets.
- Do not add third-party scripts, trackers or dependencies without a clear
  reason; the site intentionally ships as static HTML with one stylesheet.
- Before pushing, confirm the three local checks above pass. PRs should
  describe what changed, why, and which citations were re-checked if any tool
  module was touched.
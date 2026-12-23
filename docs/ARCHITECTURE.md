# Architecture

This document describes what the code in this repository actually does, in the order a
change travels through it: from a calculator record in `src/tools/` to the static bundle
in `dist/`, the publication gates that can stop a build, the offline citation lock, and
the CI workflow that runs all of it.

Everything named below is a real file, function or constant in this repository.

## 1. Repository layout

| Path | Role |
| --- | --- |
| `src/tools/*.mjs` | One calculator per file: a default-exported `tool` record and a pure `compute(inputs, constants)` function. |
| `lib/build.mjs` | Static site generator. Reads `src/tools/*.mjs`, writes every page and deploy file into `dist/`, then runs the gates. |
| `lib/gates.mjs` | Publication gates. Exports `gates(pages)`, which inspects the generated HTML and the files in `dist/` and returns `{ passed, pageCount, indexableCount, wordFloor, problems, warnings }`. |
| `lib/verify-citations.mjs` | Offline citation-lock check. Exports `verifyCitations({ root })`; also runs as a CLI. |
| `citations.lock.json` | What the citation check last saw for each module: its SHA-256 and its PMID list. |
| `src/styles.css` | The site stylesheet, copied verbatim to `dist/styles.css`. |
| `src/assets/` | `favicon.ico`, `apple-touch-icon.png`, `og-image.png`, copied to the root of `dist/`. |
| `tests/tools.test.mjs` | Node test suite (`node:test`), run with `node --test`. |
| `var/lastmod.json` | Hash cache used to keep `<lastmod>` and `dateModified` stable for unchanged pages. Local state, git-ignored. |
| `indexnow.key` | IndexNow key. If missing at build time, `lib/build.mjs` creates one with `randomBytes(16).toString('hex')`; git-ignored. |
| `.github/workflows/ci.yml` | CI: citation check, unit tests, gates-enforced build on Node 22. |
| `docs/` | Repository documentation (this file, `MILESTONES.md`, `TEAM_NAVIGATION.md` and the generated GitHub Pages copy under `docs/index.html`). |

## 2. Input: calculator records (`src/tools/*.mjs`)

`lib/build.mjs` discovers tools with `importTools()`: it reads `src/tools/`, keeps every
`.mjs` file, dynamically imports each one and returns a list of `{ tool, compute }`.

A tool's page is driven entirely by its `tool` record and its `compute()` function:

- General fields such as `slug`, `name`, `h1`, `intro`, `inputs`, `formula`, `constants`,
  `workedExamples`, `provenance`, `limitation`, optional `sections`, `faq`, `related` and
  optional `seo`.
- `provenance.verified === true` is the publication switch (see section 5).
- `compute(inputs, constants)` is called at build time for every `workedExamples` entry,
  and its source text is also embedded into the page for the browser (section 4).

## 3. Site generation (`lib/build.mjs`)

`main()` starts by deleting and recreating `dist/`, then builds everything in memory
before writing files.

### Constants and environment

- `ROOT` is the repository root; `ORIGIN` is `process.env.SITE_ORIGIN || 'https://healthtools.icu'`.
- `ADSENSE_PUB` is `process.env.ADSENSE_PUB` with any leading `ca-` stripped; it is used in
  the AdSense loader tag (`client=ca-${ADSENSE_PUB}`) and in `ads.txt`. `gates.mjs` requires
  it to be present and consistent, so a build without `ADSENSE_PUB` fails at the gates.
- `GA4_ID` is `process.env.GA4_ID || 'G-F369JN282K'`.
- `ORG_NODE` is the `Organization` JSON-LD node for the homepage: name `HealthTools`, logo
  `/og-image.png`, and `sameAs` pointing at the GitHub repository.
- `TODAY` is the UTC date (`new Date().toISOString().slice(0, 10)`).

### Page shell (`shell()`)

Every page — tools, info pages, homepage — is wrapped by `shell({ title, desc, slug,
indexable, nav, jsonld, body })`. It emits:

- `<title>`, meta description (shortened to at most 172 characters), canonical link, Open
  Graph and Twitter card tags, `og:image` pointing at `${ORIGIN}/og-image.png`;
- `<meta name="robots" content="noindex,nofollow">` only when `indexable` is false;
- favicon / apple-touch-icon links, the AdSense loader script and the GA4 `gtag` snippet;
- one `<script type="application/ld+json">` per `jsonld` entry, serialised with `safeJson()`
  (escapes `<` and line separators);
- `<a class="skip-link" href="#main">Skip to content</a>`, the `<header class="site-header">`
  with navigation, `<main id="main">`, and the `<footer class="site-footer">`.

### Tool pages (`toolPage()`)

For each registered module, `toolPage({ tool, compute }, published, all)`:

1. Computes every `workedExamples` entry with `compute(e.inputs, t.constants)` and renders
   the results in the "Worked examples" table, labelling output keys through
   `FIELD_LABELS`.
2. Renders the input form (`<form id="calc">`) with `fieldHtml()`, the `#output` region,
   the formula, the provenance block, the limitation, optional `sections`, the FAQ, the
   disclaimer aside and the "Related tools" list (only links to published tools).
3. Adds three JSON-LD blocks: `SoftwareApplication` (with `dateModified` set to the
   placeholder token `@@LASTMOD@@`), `FAQPage` and `HowTo`.
4. Appends a client script built from the same source: `compute.toString()` is embedded as
   `const compute = ...`, together with `t.constants` (`K`) and `FIELD_LABELS` (`L`). The
   script's `render()` formats the returned object (error message, zone tables, rows of
   objects, scalar values) and `run()` reads the form fields and writes into `#output`.
   `submit`, `input` and `change` events all call `run()`, so the browser evaluates the
   exact function that produced the build-time examples.

### Info pages and homepage

`INFO` holds five static pages: `about`, `methodology`, `privacy`, `disclaimer` and
`contact`. Each is rendered with `shell()`; `contact` is the only non-indexable one. Their
JSON-LD is the shared `ORG_NODE` plus a `WebPage` node (`AboutPage` for `/about/`).

The homepage (`dist/index.html`) is also built with `shell()`. Its list of tools and its
navigation are filtered through `published`, so a tool whose citation is not verified does
not appear on the homepage, in any navigation, or in other tools' "Related tools" list.

### Bundle files

After the HTML pages are assembled, `main()` writes the rest of the bundle into `dist/`:

- `styles.css` (copied from `src/styles.css`), `robots.txt` (pointing at `${ORIGIN}/sitemap.xml`),
  `404.html`, `ads.txt` (`google.com, <ADSENSE_PUB>, DIRECT, f08c47fec0942fa0`),
  `BingSiteAuth.xml`, `${indexNowKey}.txt`, a generated `favicon.svg`, and copies of
  `favicon.ico`, `apple-touch-icon.png`, `og-image.png` from `src/assets/`.
- `_headers`: one `Cache-Control` rule per route, built from `HTML_TTL`
  (`public, max-age=300, stale-while-revalidate=3600`) for `/` and every non-index page,
  `ASSET_TTL` (`public, max-age=604800`) for `/styles.css`, `/favicon.svg`,
  `/favicon.ico`, `/apple-touch-icon.png`, `/og-image.png`, plus `max-age=86400` for
  `/robots.txt` and `max-age=1800` for `/sitemap.xml`.

## 4. Sitemap and `lastmod` hashing

Only `indexable` pages other than the homepage go into `sitemap.xml` (`sitemapSlugs`),
which means every tool page whose `provenance.verified === true` and the four indexable
info pages. `contact` and unverified tools are generated but stay out of the sitemap and
carry `noindex`.

`lastmodOf(slug)` avoids inventing a new date on every build:

1. It takes the SHA-256 of the page's HTML **before** `@@LASTMOD@@` is filled in, so the
   hash does not depend on the date it is about to produce.
2. It looks up the previous `{ hash, date }` for that slug in `var/lastmod.json`.
3. If the hash is unchanged it reuses the stored date; otherwise it uses `TODAY`.
4. The new `{ hash, date }` map is written back to `var/lastmod.json`.

`sitemap.xml` is written using those dates. Afterwards, every generated page containing
`@@LASTMOD@@` (tool pages, in the `SoftwareApplication` JSON-LD) has the token replaced
with the same date, so the sitemap `<lastmod>` and the structured-data `dateModified`
agree.

## 5. Publication gates (`lib/gates.mjs`)

`gates(pages)` runs after all files exist in `dist/`. Each entry in `pages` is
`{ slug, html, indexable, examples? }`; the presence of `examples` marks a tool page.

Per-page checks include:

- no CJK or full-width characters (the site is English-only);
- required head markup: `<html lang="en">`, a 15–70 character `<title>`, a 60–175
  character meta description, canonical link, `og:locale` `en_US`, absolute `og:image`,
  JSON-LD and `/styles.css`;
- parseable JSON-LD with `@context` and `@type`, at least one block declaring a
  `publisher`;
- no blocked ad-network artifacts, no unresolved render artifacts (`undefined`, `NaN`,
  `[object Object]`), no hidden sponsored links;
- tool pages: at least 900 words of visible text, at least 3 worked examples, every
  example computes without `error` and without `NaN`/`Infinity` in numeric values, and a
  "Related tools" block;
- non-tool pages: at least 170 words.

Cross-page and bundle checks:

- near-duplicate detection between indexable pages using 5-word shingles (stop words
  removed) and Jaccard similarity; above 0.65 is a problem;
- every indexable page must be reachable from the homepage within 3 hops (BFS over
  `href="/<slug>/"` links);
- required bundle files exist (`robots.txt`, `sitemap.xml`, `ads.txt`, `BingSiteAuth.xml`,
  `404.html`, `styles.css`, `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`,
  `og-image.png`, `_headers`);
- `_headers` has a rule for every sitemap URL with `max-age` between 1 and 3600 and not
  `private`/`no-store`, and rules of at least one day for `/styles.css`, `/favicon.ico`,
  `/apple-touch-icon.png`, `/og-image.png`;
- the homepage defines an `Organization` node whose logo/image files are in the bundle and
  whose `sameAs` is a repository URL;
- `ads.txt` declares a `pub-…` publisher and every page's AdSense client matches it;
- optional `_redirects`, if present, must be host-scoped with a splat target and must not
  redirect a host onto itself.

External hosts not in `ALLOWED_EXTERNAL` are reported as `warnings`, not `problems`.

In addition to `gates()`, `lib/build.mjs` runs `checkProvenance(tool)` on every module and
prepends its findings to `results.problems`. It requires `provenance.source`, `.url` and
`.retrieved`, a `url` on one of the allowed primary-source hosts (`SOURCE_HOSTS`), and a
`source` string carrying a traceable identifier (a PMID, a DOI, an EFSA Journal reference
or the DoDI number) matching `TRACEABLE`.

`main()` then recomputes `results.passed = results.problems.length === 0`, sets
`results.publishedCount`, prints the result object as JSON, and sets `process.exitCode = 1`
when there is any problem. So the build command is the gate: `passed: true` and
`problems: []` mean every check above succeeded.

## 6. Citation lock (`citations.lock.json` + `lib/verify-citations.mjs`)

Each `src/tools/*.mjs` file cites PMIDs in `tool.provenance.checks`. `citations.lock.json`
stores, keyed by module path (`src/tools/<name>.mjs`), the source hash and the PMID list
that were last checked. It is a manual trust boundary and is not rewritten by the build.

`verifyCitations({ root = ROOT } = {})` re-reads both sides offline:

- every `src/tools/*.mjs` must have an entry in the lock, and every lock entry must have a
  module file;
- the module's `provenance.verified` must be `true`;
- SHA-256 of the module source, normalised to LF line endings (`toLf`) so Windows CRLF
  checkouts hash like Linux ones, must equal the locked `sha256`;
- the deduplicated set of PMIDs from `provenance.checks` must equal the locked `pmids`.

It imports each module with a cache-busting query string so fixtures at different roots can
be loaded in one process. The CLI (`node lib/verify-citations.mjs`) prints
`{ ok, checked, modules, problems }` and exits with code 1 when `ok` is false.

## 7. Tests

`tests/tools.test.mjs` uses the built-in `node:test` runner (`node --test`) and has no npm
dependencies. It covers record completeness, worked-example arithmetic, pinned numeric
expectations for calculators, and the citation lock (hash drift, PMID mismatch, missing
module file, module absent from the lock), using temporary-directory fixtures.

## 8. CI (`.github/workflows/ci.yml`)

The `verify` job runs on `ubuntu-latest` with Node 22, triggered on pushes to `main` and on
pull requests. Its steps are, in order:

1. `node lib/verify-citations.mjs`
2. `node --test`
3. `node lib/build.mjs` with `ADSENSE_PUB: ca-pub-6091770702116786`

The CI workflow only verifies; it does not deploy. The `dist/` directory produced by the
build is the deployable bundle.

## 9. Local commands

```sh
node lib/verify-citations.mjs
node --test
# PowerShell
$env:ADSENSE_PUB='ca-pub-6091770702116786'; node lib/build.mjs
```

The same commands are exposed as `npm run verify:citations`, `npm test` and `npm run build`
in `package.json` (Node >= 20 required by `engines`).
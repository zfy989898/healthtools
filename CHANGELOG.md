# Changelog

Notable changes to healthtools. Dates are the dates the corresponding commits landed in this repository.

## Unreleased

### Added
- `lib/verify-citations.mjs`: offline check that every `src/tools/*.mjs` still matches the SHA-256 and PMID list recorded in `citations.lock.json` (hashes are LF-normalised so a Windows checkout verifies the same as a Linux one).
- `tests/tools.test.mjs`: 17 Node tests covering record completeness, worked-example arithmetic, pinned expected results for the calculators, and the citation lock (source hash drift, PMID mismatch, missing module file, module absent from the lock).
- `package.json` with `build`, `verify:citations` and `test` scripts.
- GitHub Actions workflow (`.github/workflows/ci.yml`): citation check, unit tests, and a gates-enforced build on every push and pull request.
- Accessibility: every generated page starts with a "Skip to content" link (`.skip-link`) that stays off-screen until focused and jumps to `<main id="main">`, so keyboard and screen-reader users can bypass the site header and navigation.

### Changed
- README: document the check and test commands, and link this changelog.
- Add `CONTRIBUTING.md`: calculator record fields, provenance rules, the publication gates in `lib/gates.mjs`, the citation lock workflow, local checks and commit conventions.
- Add `docs/ARCHITECTURE.md`: the build pipeline (`src/tools/*.mjs` → `lib/build.mjs` → `lib/gates.mjs`), sitemap and `lastmod` hashing, `citations.lock.json` with `lib/verify-citations.mjs`, tests and CI, using the real function and constant names.

## 2026-10-03
- Inject GA4 (`G-F369JN282K`) into every page head.
- Add `docs/TEAM_NAVIGATION.md` and `docs/MILESTONES.md` navigation and milestone docs.

## 2026-09-24 – 2026-09-26
- Add Resting Energy Expenditure calculator (Mifflin-St Jeor; PMID 2305711, 9550168).
- Add Heart Rate Recovery calculator (Cole 1999 cut-off and later cohorts; PMID 10536127, 14969619, 29754656).

## 2026-09-23
- Add waist-to-height ratio calculator (7th tool; 0.5 boundary from four PubMed sources).
- Set document and asset cache TTLs via generated `_headers`; add publisher Organization JSON-LD node.
- Require `og:image` and a fetchable favicon in the build and gates.

## 2026-09-22
- Add the generated `docs/index.html` GitHub Pages documentation page, a method note on the Deurenberg age/sex terms, and sitemap links.

## 2026-09-21
- Initial release: static build (`lib/build.mjs`), publication gates (`lib/gates.mjs`), citation lock, and six published calculators: acute:chronic workload ratio, body fat from BMI (Deurenberg 1991), caffeine half-life, heart rate zones, US Navy body fat, and VO2 max heart-rate ratio.
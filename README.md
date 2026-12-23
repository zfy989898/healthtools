# Health calculation functions, with their sources

Every file in `src/tools/` is one calculator: the formula, the published paper the
formula and its constants came from, the accepted input ranges, and a pure
`compute(inputs, constants)` function. The function that runs in the browser is the
same function that runs at build time to produce the worked examples printed on the
page, so the examples cannot drift from the code.

These are arithmetic helpers over numbers you type in. They are not medical advice,
and nothing here recommends a dose, a diagnosis or a training decision.

The same table, as a browsable page: <https://zfy989898.github.io/healthtools/>.

| Tool | Source module |
| --- | --- |
| [Acute Chronic Workload Ratio Calculator](https://healthtools.icu/acute-chronic-workload-ratio-calculator/) | [`src/tools/acute-chronic-workload-ratio-calculator.mjs`](src/tools/acute-chronic-workload-ratio-calculator.mjs) |
| [Body Fat From Bmi Calculator](https://healthtools.icu/body-fat-from-bmi-calculator/) | [`src/tools/body-fat-from-bmi-calculator.mjs`](src/tools/body-fat-from-bmi-calculator.mjs) |
| [Caffeine Half Life Calculator](https://healthtools.icu/caffeine-half-life-calculator/) | [`src/tools/caffeine-half-life-calculator.mjs`](src/tools/caffeine-half-life-calculator.mjs) |
| [Heart Rate Recovery Calculator](https://healthtools.icu/heart-rate-recovery-calculator/) | [`src/tools/heart-rate-recovery-calculator.mjs`](src/tools/heart-rate-recovery-calculator.mjs) |
| [Heart Rate Zone Calculator](https://healthtools.icu/heart-rate-zone-calculator/) | [`src/tools/heart-rate-zone-calculator.mjs`](src/tools/heart-rate-zone-calculator.mjs) |
| [Resting Energy Expenditure Calculator](https://healthtools.icu/resting-energy-expenditure-calculator/) | [`src/tools/resting-energy-expenditure-calculator.mjs`](src/tools/resting-energy-expenditure-calculator.mjs) |
| [Us Navy Body Fat Calculator](https://healthtools.icu/us-navy-body-fat-calculator/) | [`src/tools/us-navy-body-fat-calculator.mjs`](src/tools/us-navy-body-fat-calculator.mjs) |
| [Vo2 Max Heart Rate Ratio Calculator](https://healthtools.icu/vo2-max-heart-rate-ratio-calculator/) | [`src/tools/vo2-max-heart-rate-ratio-calculator.mjs`](src/tools/vo2-max-heart-rate-ratio-calculator.mjs) |
| [Waist To Height Ratio Calculator](https://healthtools.icu/waist-to-height-ratio-calculator/) | [`src/tools/waist-to-height-ratio-calculator.mjs`](src/tools/waist-to-height-ratio-calculator.mjs) |

## Layout

- `src/tools/*.mjs` - one data record plus `compute()` per calculator.
- `lib/build.mjs` - generates static pages from those records and stringifies `compute()` into the client.
- `lib/gates.mjs` - the build fails unless every page passes it: English only, complete metadata, a traceable citation, a word floor, no near-duplicate of another page, reachable from the homepage in three links.
- `citations.lock.json` - what the citation check last saw at PubMed, for each PMID used.
- `docs/ARCHITECTURE.md` - how the pieces fit together: build pipeline, gates, sitemap/lastmod hashing, citation lock and CI.

## How a number gets onto a page

Each constant is transcribed from a named paper, and the check re-resolves every PMID
against PubMed before a build is allowed to ship. Written out on the site:
[how the sources are chosen and checked](https://healthtools.icu/methodology/),
[who runs this](https://healthtools.icu/about/). The browsable version of the table
above, with the formula each module implements, is on the
[documentation page](https://zfy989898.github.io/healthtools/). The machine-readable
list of every indexable page is
<https://healthtools.icu/sitemap.xml>.

## Run

```sh
node lib/build.mjs        # writes dist/
```

Monetisation is not part of the maths, so this copy ships with the publisher id
blank. `lib/gates.mjs` fails the build unless every page carries an ad loader whose
id matches `ads.txt` - set `ADSENSE_PUB` in the environment to your own id, or point
the gate at your own ad policy, before running the build.

## Check and test

```sh
node lib/verify-citations.mjs   # offline: modules vs citations.lock.json
node --test                     # unit tests for every calculator record and worked example
```

`verify-citations` re-hashes each `src/tools/*.mjs` (LF-normalised, so a Windows
checkout hashes the same as a Linux one) and compares it with `citations.lock.json`.
Edit a formula or a citation without re-checking the source and refreshing the lock,
and the check fails before anything ships. CI (`.github/workflows/ci.yml`) runs the
check, the tests, and the gates-enforced build on every push.

See [CHANGELOG.md](CHANGELOG.md) for what changed between releases, and
[CONTRIBUTING.md](CONTRIBUTING.md) for how to add or change a calculator and
what the publication gates require.

## Licence

MIT - see [LICENSE](LICENSE).

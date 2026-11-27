[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/gboy60134-ai/token-radar-v4/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/gboy60134-ai/token-radar-v4/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar v4 — cohort-calibrated token launch radar

Which pre-token protocol is worth farming next, and what it is worth if it launches. Entry for the [make.fun bounty "Build the best token launch radar"](https://make.fun/bounty/token-radar-01).

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`/input/snapshot.json`, 758 protocols, 2026-11-14), fits its model on the snapshot at run time, and writes a 198-row ranked board (all 40 watchlist protocols plus 158 early finds below the $50M floor), a dashboard, and a dossier.

- **Value, fitted not asserted.** A log-log regression of market cap on TVL over the snapshot's 128 tokenized protocols: `ln(mcap) = 6.965 + 0.522 · ln(TVL)`, fitted fresh on every run. Two small overlays — seven-day growth (weight 0.25) and maturity (0.90–1.00 over three years with no token). Every row shows its implied value with a typical range (×3.6, the 5-fold median held-out error).
- **Launch odds, as a hazard.** Each protocol launches as a Poisson process; the yearly hazard is fitted by maximum likelihood on all 645 dated protocols (base 0.087/year at mean TVL, shrunk category multipliers). The board shows the next-12-months probability; the median row sits at 6.9%.
- **Farm verdicts in $/hour.** Expected farmer value = launch odds × implied value × 5% farmer allocation × 1/5000 share, over ~4.5 active hours. Farm ≥ $6/h, Watch ≥ $2/h, else Skip (5 / 34 / 159 on this snapshot). The assumptions are printed on the scoring page.
- **Held-out validation, recomputed every run.** The value model is tested three ways on protocols whose tokens already trade — walk-forward, 5-fold by slug hash, time split — against a median-ratio baseline. Median log errors (ln): walk-forward 1.341, 5-fold 1.284, time split 1.094 (baseline 1.635 / 1.600 / 1.666). The dashboard's "How it is scored" tab shows the full table.
- **Farm plans** for every row: six steps with cost and time, derived from the protocol's own record (category, chains, TVL, age). The dashboard derives the same steps from the same rules, so page and board always agree.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

Node 22, standard library only. The program runs twice byte-identically (verified from foreign working directories and with a read-only source tree).

## Layout

- `main.ts` — entrypoint: snapshot in, board + dashboard data + dossier out
- `lib/model.ts` — the fitted value model, the hazard fit, the three held-out tests, the board, the farm plans
- `vendor/makefun-board.ts` — make.fun's dossier library, byte for byte the scorer's own copy
- `dashboard/` — the page: board, detail view, live-token view, scoring method (no network, no framework)
- `screenshots/` — the board, a detail view, a filtered view (1280×800, each under 512 KiB)

## License

MIT — see `LICENSE`.

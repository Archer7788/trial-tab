# TrailTab

TrailTab is a browser-based expense splitter for group trips. It tracks who paid, how each expense was shared, and what each person owes after refunds and repayments. The app uses Indian rupees (INR) and includes a Munnar sample trip from the HCL Training JavaScript Team Challenge.

## Run locally

From the repository root, serve the `dist/` directory with Python 3.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

On Windows, use `py` in place of `python` if needed. Open [http://localhost:8000](http://localhost:8000). The app runs directly from `dist/` with no package installation or build step.

## Use TrailTab

1. Open **Trip settings** and choose **Start an empty trip** or **Restore challenge sample**. Both create a trip alongside your existing saved trips. To switch trips, select one under **Saved trips** and choose **Open trip**.
2. Add participants in **Manage members**, then record expenses with an equal split, custom rupee amounts, or percentages. You can include tax or tip and review the breakdown on the receipt.
3. Set an optional **Trip budget** on **Overview**. TrailTab shows net spending, the amount remaining or over budget, and alerts at 75%, 90%, and 100%.
4. Open **Settlements** to see suggested transfers. Use **Record payment** to log a full or partial repayment made outside TrailTab.
5. To record money returned by a vendor, open the original receipt and choose **Record Refund**. To correct a recorded refund or repayment, reverse it from **Settlements → Activity history**. The original transaction stays visible.

**Expense Detective** flags possible duplicates with the same normalized description, category, payer, and total within five minutes. It also flags an expense at or above three times the category average once the trip has at least three comparable receipts. You can review either warning and continue saving.

## Storage and accounting

- **Browser storage.** TrailTab saves all trips and the active trip selection in Local Storage under `trailtab.trip.v1`. The data is scoped to the browser profile and site address. Use the same profile and URL to reopen your trips. Clearing site data removes the saved trips. If TrailTab reports that saved data is unreadable, restoring the sample replaces that data. TrailTab has no backend or cloud sync.
- **Legacy data.** The app reads older single-trip saves and carries them forward into the current multi-trip format on the next successful save. Earlier receipts with unverifiable splits still count toward spending. TrailTab marks the balances as incomplete, disables new repayments for that trip, and blocks refunds against receipts with unverifiable splits.
- **Expense shares.** Amounts are stored as integer paise. Receipts retain their original participants and shares, so membership changes preserve existing allocations. Archived members are excluded from new expenses and remain eligible for refunds on earlier receipts.
- **Refunds and budgets.** Vendor refunds reduce net spending and are allocated against the original shares. Active refunds are capped at both the original receipt total and each participant's share. Reverse them before editing or deleting the receipt. Repayments update member balances independently of the trip budget.

## Project structure

The frontend uses vanilla JavaScript and a bundled Bootstrap 5.3.3 grid.

| Path | Purpose |
| --- | --- |
| [`dist/index.html`](dist/index.html) | App entry point |
| [`dist/css/trail.css`](dist/css/trail.css) | Responsive styles |
| [`dist/js/app.js`](dist/js/app.js) | App views, forms, and browser persistence |
| [`dist/js/ledger.js`](dist/js/ledger.js) | Expense splits, balances, refunds, and settlement calculation |
| [`dist/js/store.js`](dist/js/store.js) | Saved-trip validation and legacy data migration |
| [`dist/js/insights.js`](dist/js/insights.js) | Expense warnings and budget calculations |
| [`dist/js/transactions.js`](dist/js/transactions.js) | Refund and repayment forms, reversals, and activity history |
| [`tests/`](tests/) | Unit and browser tests |

## Tests

Run the unit tests with Node.js 18 or later.

```sh
node --test tests/ledger.test.js tests/financial.test.js tests/insights.test.js tests/store.test.js
```

The browser test requires Node.js 22 or later and a Chromium browser. Set `CHROME_BIN` to the browser executable if it is installed outside the default path used by the test. The test starts its own local server and uses a temporary browser profile.

```sh
node tests/browser.test.cjs
```

## Phase 2 development branch

Checkpoint 1 runs the existing frontend through Express; it still uses browser storage until the API and migration checkpoints land. This is not yet a Phase 2 submission.

- Use Node.js 22 or newer and run npm ci, then npm start.
- Open http://localhost:8000 and GET /api/v1/health to check the app and server.
- For Atlas development, copy .env.example to .env and set MONGODB_URI privately. No live connection is required for npm test.
- See [Phase 2 API and data design](docs/phase-2.md) for the schema, planned routes and acceptance checks.

### Checkpoint 2 demo reset

Use a dedicated Atlas database or local replica set with transaction support. Set
`MONGODB_URI` privately in the ignored `.env` file and explicitly set
`MONGODB_DB=trailtab_demo`. Leave the URI database path empty or use
`/trailtab_demo`. Keep development and production data out of this database.

`npm run seed` creates indexes first. It then replaces the contents of all eight
TrailTab collections in one transaction, including audit history and idempotency keys. It restores the
₹8,000 Munnar sample with four equal participants and no repayments. The command
reports the total read from MongoDB. The frontend still uses browser storage.

# TrailTab


## Run Phase 2

1. Use Node.js 22 or later. Run `npm ci`.
2. Copy `.env.example` to `.env`. Set a MongoDB Atlas URI privately and choose `MONGODB_DB=trailtab_demo` only for a dedicated throwaway demo. Never commit the actual environment file.
3. Run `npm run seed` **only to reset the dedicated demo** to the official ₹8,000 starting data. Run `npm start` and open http://localhost:8000.
4. To migrate an existing browser ledger, open Express at its original browser origin and use **Trip settings → Import browser trips**. The app will skip trips that are already imported; their browser copies are left intact.
5. Import [the Postman collection](docs/TrailTab.postman_collection.json). See the [API and data design](docs/phase-2.md), [checkpoint reports and walkthrough](docs/checkpoints.md), and [eight-slide deck](docs/TrailTab-Phase2.pptx).

### Google sign-in

1. In Google Auth Platform, create a **Web application** OAuth client. Set its authorized redirect URI to the callback shown on your Supabase project's **Authentication → Sign In / Providers → Google** page, typically `https://<project-ref>.supabase.co/auth/v1/callback`. Enable Google there and enter the Google client ID and secret. If the Google app is in testing mode, add the Google accounts you plan to use as test users.
2. In Supabase **Authentication → URL Configuration**, add `http://127.0.0.1:8000/` to **Redirect URLs** and use that same address to open TrailTab. Set **Site URL** to the app's primary URL.
3. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in TrailTab's local `.env` using the values from your Supabase project. Set the Google client secret in the Supabase dashboard. Restart with `npm start`, then choose **Continue with Google**.
4. Each account sees its own MongoDB trips. To give one account access to trips created before sign-in was enabled, set `TRAILTAB_LEGACY_OWNER_ID` to that account's UUID from **Supabase → Authentication → Users**, then restart.

With the Supabase variables empty, the original local demo is available. With sign-in enabled, API clients send the Supabase session access token as `Authorization: Bearer <token>`. See the [Supabase Google sign-in guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [redirect URL guide](https://supabase.com/docs/guides/auth/redirect-urls).

### Shared receipts, currencies and repayments

- In **Manage members**, link each participant's Google email, including your own. Linked accounts can open the trip and see its evidence. On an expense receipt or in **Settlements → Activity history**, choose **Attach screenshot**. The trip owner or linked payer can upload a PNG, JPEG or WebP up to 2 MB.
- Choose a base currency when creating a trip and a receipt currency when adding an expense. Budgets, splits and settlements use the trip currency. TrailTab retains the original amount, converted amount and rate date. Existing trips use INR. [Frankfurter exchange rates](https://frankfurter.dev/)
- For a recurring subscription, add its first expense under **OTT**, then open the receipt and choose **Configure billing**. Set a monthly or yearly schedule. Choose **Record bill** when the next bill is due. This adds the expense and advances the date.
- In a signed-in trip, link both parties before recording a repayment. The sender records it, and the receiver uses **Mark as received** in Activity history. Balances update on receipt. Payments entered before this feature remain confirmed.

Checks:
- `npm test` for the automated suite.
- `node tests/browser.test.cjs` for the preserved Phase 1 browser regression.
- `node --env-file=.env scripts/atlas-smoke.cjs` for Atlas smoke verification. It defaults to a separate `trailtab_phase2_test` database. If your Atlas user is scoped to the demo database, set `TRAILTAB_TEST_DB=trailtab_demo` and `MONGODB_DB=trailtab_demo` explicitly. It adds synthetic groups and soft-deletes those groups afterward.
- Set `TRAILTAB_BROWSER_ATLAS=1` and run `node --env-file=.env tests/browser.test.cjs` for the live Chrome flow in the dedicated demo database.
- `node --env-file=.env scripts/explain.cjs munnar` compares the natural collection scan with the compound query index.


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

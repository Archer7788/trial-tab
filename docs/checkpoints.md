# Phase 2 checkpoint reports

The development branch extends the original TrailTab repo. It retains its UI, phase-one history, finance calculations and regression tests. All amounts below are from synthetic fixtures.

| Checkpoint | Commit | Implementation and data changes | Verification |
|---|---|---|---|
| 1. Foundation | 0c39f28 | Express serves the existing Bootstrap UI and exposes /api/v1/health. Added Mongoose connection configuration, controller/route/model/middleware layout, and an empty environment template. No database writes. | 21 automated tests and Phase 1 browser regression; health, invalid JSON, missing path, and secret file separation verified. |
| 2. Models and seed | fd4a3f1 | Group and member IDs link scoped expenses/payments/refunds/reversals. Added unique normalized member and retry key indexes plus groupId/createdAt read index. The demo-only seed uses Rahul, Priya, Arjun and Sneha and four expenses totaling 800000 paise. | 26 automated tests and successful Atlas ping. Actual seed is only for the designated demo database. |
| 3. Expense CRUD and members | 13a8e7e | Added collection/item GET, POST, PATCH and soft DELETE, plus group member POST. Invalid IDs and amounts are validated and deleted expenses are excluded from reads. | 27 automated tests; final Atlas smoke checks create/read and soft-delete persistence. |
| 4. Retries and auditing | 00708bc | A POST key stores the route, fingerprint, status and original result. Domain write, audit old/new values and replay receipt commit together. Audit endpoint reads by record ID. | 28 automated tests; final Atlas test repeated one key and confirmed one expense and matching response. |
| 5. Participants and paise | 0b8b95b | Ordered member IDs are independent of the payer. Equal/custom/percentage split logic calculates shares in integer paise, including Dinner: 33334/33333/33333. Canonical sample labels are Travel and Fun; legacy labels can be imported. | 29 automated tests; Chrome and Atlas exercised a payer who is not a participant. |
| 6. Partial repayments | 18afba8 | Outstanding debt is recomputed inside a transaction locked by the group's version write. Successful real payments persist separately; excess payments return 409 OVERPAYMENT. | 30 automated tests; final Atlas race produced exactly two 201s and eight 409s. |
| 7. Migration | cc307fc | /import validates v1 and v2 browser ledgers, maps stable IDs, preserves budgets and activity, and does not overwrite a group already imported. Older unverifiable shares are not invented. | 31 automated tests; repeating a live Atlas import produced zero new records. |
| 8. Browser cutover | 87c3e22 | Fetch-powered dashboard and trip actions read/write MongoDB through Express, including budgets, member history, refunds and reversals. Browser storage is accessed only for explicit import when serving Phase 2. Static Phase 1 files remain a separate offline demonstration. | 31 automated tests; final Atlas Chrome flow checks that saving a trip change does not create a LocalStorage ledger. |
| 9. Reports and index | 50b64d8 | MongoDB aggregation calculates totals, counts and averages per payer and category; a query script compares natural scan with the group/date index without dropping indexes. | 32 automated tests; Atlas compared 14 documents examined with a natural scan versus 5 with the index on the smoke-test fixture. |
| 10. Verification and submission | Current checkpoint | Added repeatable Atlas API and browser checks, sample result deck, Postman collection, and demo walkthrough; refined error handling, repayments display and report UI. | See the demo checklist below. No live customer data used. |

## Explain the design in one minute

The page sends form input to Express through Fetch. Routing chooses a controller; Mongoose validates the document shape and MongoDB stores the changes. A payment obtains a group-level write lock within a transaction, reads the latest ledger and accepts only a payment within the outstanding balance. The same transaction stores the payment, audit entry and optional idempotency receipt. The browser then reloads the authoritative summary.

## Demo checklist

1. Use the local server with an Atlas test user and **dedicated demo** configuration. Back up anything important: npm run seed resets only the explicitly configured trailtab_demo database. Do not point the demo at operational data.
2. Start from ₹8,000. Add Dinner, Food, ₹1,000, payer Sneha, participants Rahul/Priya/Arjun, equal split and 0% tax/tip.
3. Record Sneha → Rahul ₹500. Dashboard shows ₹9,000 total, ₹500 repaid, four members. Transfers: Arjun ₹1,333.33, Sneha ₹500.00, Priya ₹333.33, all to Rahul.
4. Show the expense report. Paid: Rahul ₹5,000, Priya ₹2,000, Arjun ₹1,000, Sneha ₹1,000. Categories: Stay ₹4,000, Food ₹3,000, Travel ₹1,000, Fun ₹1,000.
5. Run the smoke script for the independent ten-request race, exact replay, two imports, audit and soft-delete proofs, and explain statistics. It creates isolated synthetic trips; it does not reset the database.
6. When judging, show each teammate's GitHub work, have everyone explain their own and another section, and rehearse one small live change each. The core development checkpoints do not substitute for that participation rule.

## Limits

The competition app intentionally binds to localhost with no account system; do not expose it publicly with real trip data. The benchmark is sample evidence, not a production load result. Keep Atlas credentials and all private trip snapshots out of GitHub. Both main branches remain the previous release.

## Final verification

- 32 automated tests passed. The Phase 1 Chrome regression also passed.
- The Phase 2 Chrome check saved Dinner and a repayment through Atlas; the browser wrote no LocalStorage ledger.
- Atlas verified the required sample totals, payment race, replay, audit, soft delete, repeat import, aggregation and indexed read.
- The demo seed ran against an otherwise empty active demo database and verified four expenses totaling 800000 paise.
- The PPTX contains eight slides, including synthetic dashboard and API captures. The Postman collection contains 15 requests.

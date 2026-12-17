# TrailTab Phase 2: API and data design

Checkpoint 1 preserves the team's Phase 1 frontend. Only the health route exists at this checkpoint. The tables below describe the planned API, not endpoints that are already available.

## Data model

| Collection | Key fields and constraints |
|---|---|
| groups | Stable ID, title, budget in paise, version used to serialize financial writes, isDeleted |
| members | groupId, stable ID, name, normalized name, display order, isDeleted; partial unique index on groupId and normalized name for active records |
| expenses | groupId, source ID, description, category, payer, ordered participant IDs, split method, integer paise/share snapshots, date, createdAt, isDeleted; query index on groupId + createdAt |
| payments | groupId, stable ID, sender, receiver, amountPaise, date, metadata, isDeleted; written inside the group ledger transaction |
| auditlogs | collection, recordId, action, oldValue, newValue, time; append-only |
| idempotencykeys | request key, route, request fingerprint, stored response and status; unique index on key |

Existing refunds and reversals will also persist in MongoDB, with original expense/payment references. Migration matches existing stable IDs and scoped natural keys; reimport must not duplicate or overwrite newer data. Historical shares that cannot be reconstructed remain marked unverified.

Calculate money in paise, store calendar dates as YYYY-MM-DD, and use the established group member order to distribute leftover paise. Serialize ledger writes per group in MongoDB transactions; each payment retry must see the current outstanding balance. Record any successful mutation and audit log in the same transaction. Do not physically delete records outside a dedicated demo database seed reset.

## API table

All paths are under /api/v1. Use the standard success/data and error/code/message envelopes.

| Method | Path | Result |
|---|---|---|
| GET | /health | 200, service and MongoDB connection status |
| GET, POST | /expenses | 200 list, 201 create |
| GET, PATCH, DELETE | /expenses/:id | 200 read/update/soft delete |
| POST | /groups/:id/members | 201 create member, 409 duplicate |
| POST | /payments | 201 confirmed repayment, 409 OVERPAYMENT for more than due |
| GET | /groups/:id/settlement | 200 list of calculated transfers |
| GET | /reports/expenses | 200 totals by payer and category, using MongoDB aggregation |
| GET | /auditlogs?recordId=... | 200 mutation history |
| POST | /import | 200 repeat-safe import summary |

Every POST will accept an optional Idempotency-Key and replay the original response on a repeat. Centralized error handling returns 400 VALIDATION_ERROR, 404 NOT_FOUND, 409 DUPLICATE or OVERPAYMENT where applicable, and 500 for unexpected failures. Invalid data must not cause a write.

## Release gates

- Seed exactly Rs. 8,000 in the sample ledger, then add Dinner for the three participants other than Sneha. Read totals from real records; do not hardcode output.
- Record Sneha's Rs. 500 payment and verify Rs. 9,000 spent, Rs. 500 repaid, and Rs. 500 still owed by Sneha.
- Separately reseed and stop after Dinner. Send ten simultaneous Rs. 500 payments with independent keys. Exactly two should succeed.
- Repeat an Idempotency-Key and import twice; verify no duplicate records. Verify audit history and records hidden by soft deletion.
- Compare explain execution stats using a representative test fixture before and after the query index. Demonstrate real aggregation pipelines and preserve Phase 1 workflows.

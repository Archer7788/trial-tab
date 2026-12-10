"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Ledger = require("../dist/js/ledger.js");
const Store = require("../dist/js/store.js");
test("v1 migration keeps members, expense snapshots, completed payments and identifiers", () => {
  const trip = Ledger.sample();
  const p = Ledger.settlements(Ledger.summary(trip).rows)[0];
  Ledger.recordPayment(trip,p);
  const book = Store.parse(JSON.stringify(trip));
  assert.deepEqual(Store.active(book).expenses,trip.expenses);
  assert.deepEqual(Store.active(book).members,trip.members);
  assert.deepEqual(Store.active(book).payments,trip.payments);
  assert.deepEqual(Store.parse(JSON.stringify(book)),book);
});
test("separate budgets and unknown original shares survive serialization", () => {
  const original = Ledger.sample();
  delete original.expenses[0].shares;
  original.budget = 2000000;
  const book = Store.parse(JSON.stringify(original));
  const other = Store.fresh(Ledger.newTrip("Second trip"));
  other.budget = 150000;
  book.trips.push(other);
  book.activeTripId = other.id;
  const persisted = Store.parse(JSON.stringify(book));
  assert.equal(persisted.trips[0].budget,2000000);
  assert.equal(Store.active(persisted).budget,150000);
  assert.equal(persisted.trips[0].expenses[0].unverifiedShares,true);
  assert.equal(persisted.trips[0].expenses[0].shares,undefined);
});

test("reload preserves both active and reversed transactions, even after a reversed refund's receipt is deleted", () => {
  const book = Store.create(Ledger.sample());
  const trip = Store.active(book);
  const hotel = trip.expenses[0];
  const transfer = Ledger.settlements(Ledger.summary(trip).rows)[0];
  const reversedPayment = Ledger.recordPayment(trip, { ...transfer, amount: 15000 });
  Ledger.reverseTransaction(trip, "payment", reversedPayment.id);
  const activePayment = Ledger.recordPayment(trip, { ...transfer, amount: 20000, notes: "Test transfer" });
  const reversedRefund = Ledger.recordRefund(trip, {
    expenseId: hotel.id, recipient: hotel.payer, amount: 10000, notes: "Test vendor refund",
  });
  Ledger.reverseTransaction(trip, "refund", reversedRefund.id);
  Ledger.deleteExpense(trip, hotel.id);
  const food = trip.expenses[0];
  const activeRefund = Ledger.recordRefund(trip, {
    expenseId: food.id, recipient: food.payer, amount: 5000,
  });
  const before = Ledger.summary(trip);
  const saved = Store.active(Store.parse(JSON.stringify(book)));
  assert.deepEqual(Ledger.summary(saved), before);
  assert.equal(before.refunded, 5000);
  assert.equal(before.rows.reduce((sum, row) => sum + row.balance, 0), 0);
  assert.ok(Ledger.isReversed(saved, "refund", reversedRefund.id));
  assert.ok(Ledger.isReversed(saved, "payment", reversedPayment.id));
  assert.ok(!Ledger.isReversed(saved, "payment", activePayment.id));
  assert.deepEqual(Ledger.activeRefunds(saved), [activeRefund]);
  assert.equal(saved.refunds[0].expenseDescription, hotel.description);
  assert.ok(!saved.expenses.some((expense) => expense.id === hotel.id));
});

test("reload rejects a refund that exceeds one member's original share even when the receipt total is not exceeded", () => {
  const book = Store.create(Ledger.sample());
  const trip = Store.active(book);
  const expense = trip.expenses[0];
  const amount = expense.shares[0].amount + 1;
  const refund = Ledger.recordRefund(trip, { expenseId: expense.id, recipient: expense.payer, amount });
  refund.shares.forEach((share, i) => { share.amount = i === 0 ? amount : 0; });
  assert.throws(() => Store.parse(JSON.stringify(book)), /Invalid saved trip data/);
});

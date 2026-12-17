"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const {once} = require("node:events");
const Ledger = require("../dist/js/ledger.js");
const Insights = require("../dist/js/insights.js");
const Radar = require("../dist/js/radar.js");
const {Group} = require("../server/models/index.cjs");
const {createApp} = require("../server/app.cjs");
const {financialHealth} = require("../server/controllers/reports.cjs");

test("Radar handles empty groups and missing budgets safely", () => {
  const trip = Ledger.newTrip("Empty test");
  const report = Radar.analyze(trip, {ledger: Ledger, insights: Insights});
  assert.equal(report.budget.configured, false);
  assert.equal(report.budget.spent, 0);
  assert.equal(report.categories.items.length, 6);
  assert.equal(report.categories.highest, null);
  assert.equal(report.contributions.highest, null);
  assert.deepEqual(report.unusual, []);
  assert.equal(report.prediction.isEstimate, true);
  assert.equal(report.prediction.estimatedFinalPaise, 0);
  assert.equal(report.health.status, "Healthy");
  assert.ok(report.health.recommendations.length > 0);
});

test("Radar maps all six categories, detects unusual spikes, and separates paid contributions from owed balances", () => {
  const trip = Ledger.sample(); // Rahul ₹4000 (Stay), Priya ₹2000 (Food), Arjun ₹1000 (Transport), Rahul ₹1000 (Activities)
  trip.budget = 2000000; // ₹20,000
  const baseDay = new Date().toISOString().slice(0, 10);
  const plusDays = (n) => new Date(Date.parse(baseDay + "T00:00:00.000Z") + n * 86400000).toISOString().slice(0, 10);
  trip.startDate = baseDay;
  trip.durationDays = 5;
  trip.expenses.forEach((e, idx) => {
    e.date = baseDay;
    e.createdAt = new Date(Date.parse(baseDay + "T08:00:00.000Z") + idx * 60000).toISOString();
  });
  const [rahul, priya, arjun, sneha] = trip.members;

  // Add Shopping and an unusually high Food expense compared to earlier Food spend (₹2,000)
  const shop = Ledger.addExpense(trip, {
    description: "Souvenir market",
    category: "Shopping",
    payer: sneha.id,
    type: "Equal",
    amount: 1000,
  });
  shop.date = plusDays(1);
  shop.createdAt = plusDays(1) + "T10:00:00.000Z";

  const feast = Ledger.addExpense(trip, {
    description: "Grand banquet dinner",
    category: "Food",
    payer: priya.id,
    type: "Equal",
    amount: 6000,
  });
  feast.date = plusDays(2);
  feast.createdAt = plusDays(2) + "T20:00:00.000Z";

  // Record a repayment from Sneha to Rahul: must NOT alter paid contributions!
  const before = Radar.analyze(trip, {ledger: Ledger, insights: Insights, today: plusDays(2)});
  Ledger.recordPayment(trip, {from: sneha.id, to: rahul.id, amount: 50000});
  const after = Radar.analyze(trip, {ledger: Ledger, insights: Insights, today: plusDays(2)});

  // Categories: Accommodation ₹4k, Food ₹8k, Travel ₹1k, Entertainment ₹1k, Shopping ₹1k, Other ₹0 (Total ₹15k)
  const byCat = Object.fromEntries(after.categories.items.map((c) => [c.category, c]));
  assert.equal(byCat.Accommodation.totalPaise, 400000);
  assert.equal(byCat.Food.totalPaise, 800000);
  assert.equal(byCat.Travel.totalPaise, 100000);
  assert.equal(byCat.Entertainment.totalPaise, 100000);
  assert.equal(byCat.Shopping.totalPaise, 100000);
  assert.equal(byCat.Other.totalPaise, 0);
  assert.equal(after.categories.highest.category, "Food");

  // Unusual spike: ₹6,000 Food is 3x earlier ₹2,000 Food
  assert.equal(after.unusual.length, 1);
  assert.equal(after.unusual[0].description, "Grand banquet dinner");
  assert.match(after.unusual[0].reason, /earlier Food expense/);

  // Paid contributions are unchanged by settlement repayments
  assert.deepEqual(after.contributions.items, before.contributions.items);
  assert.equal(after.contributions.highest.name, "Priya");
  assert.equal(after.contributions.highest.paidPaise, 800000);

  // Budget & prediction: ₹15,000 spent in 3 elapsed days of 5 -> ₹5,000/day -> ₹25,000 estimated (> ₹20,000 budget)
  assert.equal(after.budget.status, "approaching"); // 75%
  assert.equal(after.prediction.elapsedDays, 3);
  assert.equal(after.prediction.totalDays, 5);
  assert.equal(after.prediction.dailyAveragePaise, 500000);
  assert.equal(after.prediction.estimatedFinalPaise, 2500000);
  assert.equal(after.prediction.exceedsBudget, true);
  assert.equal(after.health.status, "High Risk");
  assert.ok(after.health.recommendations.some((r) => /food/i.test(r)));
});

test("Radar recalculates dynamically when expenses are added, edited, or deleted", () => {
  const trip = Ledger.sample();
  trip.budget = 1000000; // ₹10,000
  trip.durationDays = 1;
  const [rahul] = trip.members;

  const added = Ledger.addExpense(trip, {
    description: "Late snack",
    category: "Food",
    payer: rahul.id,
    type: "Equal",
    amount: 1000,
  });
  let report = Radar.analyze(trip, {ledger: Ledger, insights: Insights, elapsedDays: 1, totalDays: 1});
  assert.equal(report.budget.spent, 900000);
  assert.equal(report.budget.status, "critical"); // 90%
  assert.equal(report.health.status, "High Risk");

  // Edit expense upward -> 110% (exceeded)
  Ledger.saveExpense(trip, {
    description: "Late snack",
    category: "Food",
    payer: rahul.id,
    type: "Equal",
    amount: 3000,
  }, added.id);
  report = Radar.analyze(trip, {ledger: Ledger, insights: Insights, elapsedDays: 1, totalDays: 1});
  assert.equal(report.budget.spent, 1100000);
  assert.equal(report.budget.status, "exceeded");

  // Delete expense -> back to ₹8,000 (80% approaching -> Moderate Risk)
  Ledger.deleteExpense(trip, added.id);
  report = Radar.analyze(trip, {ledger: Ledger, insights: Insights, elapsedDays: 1, totalDays: 1});
  assert.equal(report.budget.spent, 800000);
  assert.equal(report.budget.status, "approaching");
  assert.equal(report.health.status, "Moderate Risk");
});

test("Group schema validates trip duration fields and Radar API validates query params", async (t) => {
  await new Group({_id: "g1", title: "Coorg", startDate: "2026-12-10", durationDays: 5}).validate();
  await assert.rejects(new Group({_id: "g2", title: "Bad", durationDays: 0}).validate(), {name: "ValidationError"});
  await assert.rejects(new Group({_id: "g3", title: "BadDate", startDate: "2026-02-30"}).validate(), {name: "ValidationError"});

  await assert.rejects(financialHealth({query: {groupId: "invalid!id"}}, {}), {status: 400});
  await assert.rejects(financialHealth({query: {groupId: "munnar", elapsedDays: "0"}}, {}), {status: 400});
  await assert.rejects(financialHealth({query: {groupId: "munnar", totalDays: "999"}}, {}), {status: 400});

  const server = createApp({databaseStatus: () => false}).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/v1";

  const noDb = await fetch(base + "/reports/financial-health?groupId=munnar");
  assert.equal(noDb.status, 500);
  assert.equal((await noDb.json()).error.code, "SERVER_ERROR");
});

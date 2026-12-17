"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {sample, checkTarget} = require("../server/seed.cjs");
const {Group, Member, Expense, Payment, AuditLog, IdempotencyKey} = require("../server/models/index.cjs");

test("reset requires the exact demo name and rejects conflicting URI paths", () => {
  const MONGODB_URI = "mongodb://localhost:27017/";
  for (const MONGODB_DB of [undefined, "", "trailtab_dev", "prod_demo", "trailtab_demo_backup"]) {
    assert.throws(() => checkTarget({MONGODB_URI, MONGODB_DB}));
  }
  const MONGODB_DB = "trailtab_demo";
  assert.throws(() => checkTarget({MONGODB_DB}));
  assert.throws(() => checkTarget({MONGODB_DB, MONGODB_URI: MONGODB_URI + "prod?appName=trailtab_demo"}));
  checkTarget({MONGODB_DB, MONGODB_URI});
  checkTarget({MONGODB_DB, MONGODB_URI: "mongodb+srv://cluster.example.com/trailtab_demo?retryWrites=true"});
});

test("Munnar sample preserves member order, stable references and ₹8,000 in equal shares", async () => {
  const {group, members, expenses} = sample();
  await new Group(group).validate();
  assert.deepEqual(members.map(m => m.name), ["Rahul", "Priya", "Arjun", "Sneha"]);
  assert.deepEqual(members, sample().members);
  const ids = members.map(m => m.sourceId);
  assert.deepEqual(expenses.map(e => [e.description, e.category, e.payerId, e.totalPaise]), [
    ["Hotel", "Stay", ids[0], 400000], ["Food", "Food", ids[1], 200000],
    ["Cab", "Transport", ids[2], 100000], ["Tickets", "Activities", ids[0], 100000],
  ]);
  for (const e of expenses) {
    await new Expense(e).validate();
    assert.equal(e.groupId, group._id);
    assert.deepEqual(e.participantIds, ids);
    assert.ok(e.shares.every(s => s.amountPaise === e.totalPaise / 4));
  }
});

test("rejects invalid money, calendar dates, shares and self-payments", async () => {
  const e = sample().expenses[0];
  for (const change of [{totalPaise: 0.5}, {date: "2026-02-29"}, {shares: []},
    {participantIds: [...e.participantIds].reverse()}, {shares: [...e.shares, e.shares[0]]}]) {
    await assert.rejects(new Expense({...e, ...change}).validate(), {name: "ValidationError"});
  }
  await new Expense({...e, shares: [], participantIds: [], unverifiedShares: true}).validate();
  const p = {groupId: "g", sourceId: "p", date: "2026-01-01", senderId: "a", receiverId: "b", amountPaise: 1};
  await new Payment(p).validate();
  for (const change of [{receiverId: "a"}, {amountPaise: 1.5}, {amountPaise: 2 ** 53}]) {
    await assert.rejects(new Payment({...p, ...change}).validate(), {name: "ValidationError"});
  }
});

test("normalizes active names and declares scoped, query and replay indexes", async () => {
  const m = new Member({...sample().members[0], name: "  ＲAHUL   Kumar "});
  await m.validate();
  assert.equal(m.normalizedName, "rahul kumar");
  const [keys, options] = Member.schema.indexes().find(([keys]) => keys.normalizedName);
  assert.deepEqual(keys, {groupId: 1, normalizedName: 1});
  assert.equal(options.unique, true);
  assert.deepEqual(options.partialFilterExpression, {isDeleted: false});
  assert.ok(Expense.schema.indexes().some(([keys]) => keys.groupId === 1 && keys.createdAt === -1));
  assert.ok(IdempotencyKey.schema.indexes().some(([keys, opts]) => keys.key === 1 && opts.unique));
});

test("audit history rejects edits and deletion", async () => {
  await assert.rejects(AuditLog.updateOne({}, {action: "changed"}).exec(), /append-only/);
  await assert.rejects(AuditLog.deleteMany({}).exec(), /append-only/);
  const log = AuditLog.hydrate({_id: new AuditLog()._id, action: "created"});
  await assert.rejects(log.deleteOne().exec(), /append-only/);
});

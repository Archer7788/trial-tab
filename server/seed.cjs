"use strict";
const dns = require("node:dns");
const mongoose = require("mongoose");
const Ledger = require("../dist/js/ledger.js");
const models = require("./models/index.cjs");
const {Group, Member, Expense} = models;
const demo = "trailtab_demo";

function checkTarget({MONGODB_URI: uri, MONGODB_DB: db}) {
  if (!uri || db !== demo) throw new Error("Set MONGODB_URI and MONGODB_DB=trailtab_demo.");
  // Reject an explicit conflicting path even though connect pins the database.
  if (!/^mongodb(?:\+srv)?:\/\/[^/?#]+(?:\/(?:trailtab_demo)?)?(?:\?[^#]*)?$/.test(uri)) {
    throw new Error("Conflicting URI database.");
  }
}

function sample() {
  const trip = Ledger.sample();
  const groupId = "munnar";
  const members = trip.members.map(({name}, displayOrder) => ({
    groupId, sourceId: name.toLowerCase(), name, displayOrder,
  }));
  const ids = new Map(trip.members.map(({id}, i) => [id, members[i].sourceId]));
  const expenses = trip.expenses.map(e => ({
    groupId, sourceId: e.description.toLowerCase(), description: e.description,
    category: e.category === "Transport" ? "Travel" : e.category === "Activities" ? "Fun" : e.category, payerId: ids.get(e.payer), splitMethod: e.type,
    participantIds: e.shares.map(s => ids.get(s.member)),
    shares: e.shares.map(s => ({
      memberId: ids.get(s.member), basePaise: s.base, extraPaise: s.extra, amountPaise: s.amount,
    })),
    basePaise: e.base, rate: e.rate, surchargePaise: e.surcharge, totalPaise: e.total,
    date: e.createdAt.slice(0, 10), createdAt: e.createdAt,
  }));
  return {group: {_id: groupId, title: trip.title}, members, expenses};
}

async function seed(env) {
  checkTarget(env);
  const {group, members, expenses} = sample();
  if (env.MONGODB_URI.startsWith("mongodb+srv://") && dns.getServers().every(s => s === "127.0.0.1" || s === "::1")) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
  await mongoose.connect(env.MONGODB_URI, {dbName: demo, serverSelectionTimeoutMS: 5000});
  const connection = mongoose.connection;
  if (connection.db.databaseName !== demo) throw new Error("Unsafe seed target.");
  await Promise.all(Object.values(models).map(Model => Model.init()));
  return connection.transaction(async session => {
    // Only this reset bypasses the append-only audit model.
    for (const Model of Object.values(models)) {
      await Model.collection.deleteMany({}, {session});
    }
    await Group.create([group], {session});
    await Member.insertMany(members, {session});
    await Expense.insertMany(expenses, {session});
    const [result] = await Expense.aggregate([
      {$group: {_id: null, count: {$sum: 1}, totalPaise: {$sum: "$totalPaise"}}},
    ]).session(session);
    if (result?.count !== 4 || result.totalPaise !== 800000) throw new Error("Unexpected sample.");
    return result;
  });
}

if (require.main === module) {
  seed(process.env)
    .finally(() => mongoose.disconnect())
    .then(({count, totalPaise}) => {
      console.log(demo + ": " + count + " expenses, ₹" + (totalPaise / 100).toLocaleString("en-IN"));
    })
    .catch(() => {
      // Driver errors may include sensitive connection details.
      console.error("Seed failed. Check MONGODB_URI, MONGODB_DB=trailtab_demo and transaction support.");
      process.exitCode = 1;
    });
}

module.exports = {checkTarget, sample};

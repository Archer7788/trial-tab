"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const {expenseDoc,expenseInput,validId}=require("../server/controllers/ledger.cjs");
const Ledger=require("../dist/js/ledger.js");
test("records exact paise and does not accept Mongo filter objects as IDs",()=>{
  const trip=Ledger.sample();
  const expense=trip.expenses[0];
  const doc=expenseDoc("demo",expense);
  assert.equal(doc.totalPaise,400000);
  assert.deepEqual(doc.participantIds,trip.members.map(x=>x.id));
  assert.equal(expenseInput({description:"Lodge"},expense).amount,"4000.00");
  assert.throws(()=>validId({$ne:""}),{status:400});
});

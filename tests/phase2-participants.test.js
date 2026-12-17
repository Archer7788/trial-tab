"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const L=require("../dist/js/ledger");
test("Dinner excludes its payer from shares, not from the paid balance",()=>{
  const trip=L.sample();
  const [rahul,priya,arjun,sneha]=trip.members;
  const e=L.addExpense(trip,{description:"Dinner",category:"Food",type:"Equal",payer:sneha.id,
    amount:1000,participantIds:[arjun.id,rahul.id,priya.id]});
  assert.deepEqual(e.shares.map(s=>[s.member,s.amount]),[[rahul.id,33334],[priya.id,33333],[arjun.id,33333]]);
  assert.throws(()=>L.addExpense(trip,{description:"Bad",category:"Food",type:"Equal",payer:sneha.id,amount:1,participantIds:[]}));
  assert.deepEqual(L.summary(trip).rows.map(m=>m.balance),[266666,-33333,-133333,-100000]);
});

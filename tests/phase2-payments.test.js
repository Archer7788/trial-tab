"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const L=require("../dist/js/ledger");
const {dueTransfers}=require("../server/controllers/payments.cjs");
test("sample Dinner and 500 rupee payment produce the published settlement order",()=>{
  const t=L.sample(),[r,p,a,s]=t.members;
  L.addExpense(t,{description:"Dinner",category:"Food",type:"Equal",payer:s.id,amount:1000,participantIds:[r.id,p.id,a.id]});
  L.recordPayment(t,{from:s.id,to:r.id,amount:50000});
  assert.deepEqual(dueTransfers(t),[{from:a.id,to:r.id,amount:133333},{from:s.id,to:r.id,amount:50000},{from:p.id,to:r.id,amount:33333}]);
});

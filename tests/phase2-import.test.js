"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const Ledger=require("../dist/js/ledger");
const TripStore=require("../dist/js/store");
const {migrations}=require("../server/controllers/import.cjs");
test("migration preserves v2 IDs and deterministically namespaces v1 IDs",()=>{
  const t=Ledger.sample();
  const a=migrations(t), b=migrations(JSON.parse(JSON.stringify(t)));
  assert.equal(a.activeGroupId,b.activeGroupId);
  assert.equal(a.trips[0].expenses[0].id,t.expenses[0].id);
  const v2=TripStore.create(t);
  assert.equal(migrations(v2).activeGroupId,v2.activeTripId);
  assert.throws(()=>migrations({version:9}),{status:400});
});

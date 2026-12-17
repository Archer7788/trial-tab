"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const {fingerprint}=require("../server/middleware/mutations.cjs");
test("idempotency fingerprints ignore object key order but distinguish changes",()=>{
  assert.equal(fingerprint({a:1,b:[2,3]}),fingerprint({b:[2,3],a:1}));
  assert.notEqual(fingerprint({a:1,b:[2,3]}),fingerprint({a:1,b:[3,2]}));
});

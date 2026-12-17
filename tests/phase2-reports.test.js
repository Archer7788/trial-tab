"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {reportPipeline}=require("../server/controllers/reports.cjs");
test("expense report scopes active data and computes totals, counts and averages in MongoDB",()=>{
  const [scope,facets]=reportPipeline("demo");
  assert.deepEqual(scope,{$match:{groupId:"demo",isDeleted:false}});
  for(const pipeline of Object.values(facets.$facet)) {
    assert.deepEqual(pipeline[0].$group.totalPaise,{$sum:"$totalPaise"});
    assert.deepEqual(pipeline[0].$group.count,{$sum:1});
    assert.deepEqual(pipeline[0].$group.averagePaise,{$avg:"$totalPaise"});
  }
});

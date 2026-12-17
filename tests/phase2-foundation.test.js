"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const {once} = require("node:events");
const {createApp} = require("../server/app.cjs");

test("Express serves the Phase 1 UI and standardized Phase 2 health/errors",async (t) => {
  const server = createApp().listen(0,"127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const app = await fetch(base);
  assert.equal(app.status,200);
  assert.match(await app.text(),/TrailTab/);
  const health = await fetch(base+"/api/v1/health");
  assert.deepEqual(await health.json(),{success:true,data:{service:"TrailTab",mongodb:"not_connected"}});
  const missing = await fetch(base+"/api/v1/unknown");
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error.code,"NOT_FOUND");
  const invalid = await fetch(base+"/api/v1/health",{method:"POST",headers:{"Content-Type":"application/json"},body:"{"});
  assert.equal(invalid.status,400);
  assert.equal((await invalid.json()).error.code,"VALIDATION_ERROR");
  assert.equal((await fetch(base+"/.env")).status,404);
});

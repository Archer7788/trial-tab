"use strict";
const assert=require("node:assert/strict");
const {once}=require("node:events");
const http=require("node:http");
const test=require("node:test");
const {createApp}=require("../server/app.cjs");
const {createAuth,groupScope}=require("../server/middleware/auth.cjs");

const ownerId="c647bd37-72a8-4f97-8840-437cb3d9ae1d";
const publishableKey="sb_publishable_trailtab_test";

async function listen(t,server) {
  server.listen(0,"127.0.0.1");
  t.after(()=>server.close());
  await once(server,"listening");
  return "http://127.0.0.1:"+server.address().port;
}

test("Google authentication gates the ledger API and exposes only public configuration",async t=>{
  const url=await listen(t,http.createServer((req,res)=>{
    assert.equal(req.url,"/auth/v1/user");
    assert.equal(req.headers.apikey,publishableKey);
    res.setHeader("Content-Type","application/json");
    const provider={"Bearer valid-token":"google","Bearer email-token":"email"}[req.headers.authorization];
    if(!provider) res.writeHead(401).end(JSON.stringify({message:"Invalid token"}));
    else res.end(JSON.stringify({id:ownerId,identities:[{provider}]}));
  }));
  const auth=createAuth({SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:publishableKey,TRAILTAB_LEGACY_OWNER_ID:ownerId});
  const base=await listen(t,http.createServer(createApp({auth})));
  const api=base+"/api/v1";
  assert.deepEqual(await (await fetch(api+"/auth/config")).json(),{success:true,data:{url,publishableKey}});
  assert.equal((await fetch(api+"/health")).status,200);
  assert.equal((await fetch(base+"/vendor/supabase.js")).status,200);
  for(const headers of [{},{Authorization:"Bearer invalid-token"},{Authorization:"Bearer email-token"}]) {
    const denied=await fetch(api+"/groups",{headers});
    assert.equal(denied.status,401);
    assert.equal((await denied.json()).error.code,"SIGN_IN_REQUIRED");
  }
  const allowed=await fetch(api+"/groups",{headers:{Authorization:"Bearer valid-token"}});
  assert.equal(allowed.status,500); // A signed-in request reaches the disconnected ledger.
  assert.equal(allowed.headers.get("cache-control"),"no-store");
  assert.throws(()=>createAuth({SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:"sb_secret_test"}),{code:"INVALID_SUPABASE_CONFIG"});
});

test("only the designated account can access trips created before authentication",()=>{
  const legacy={ownerId:{$exists:false}};
  assert.deepEqual(groupScope(),legacy);
  assert.deepEqual(groupScope({ownerId}),{ownerId});
  assert.deepEqual(groupScope({ownerId,includeLegacy:true}),{$or:[{ownerId},legacy]});
});

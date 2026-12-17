"use strict";
const assert=require("node:assert/strict");
const {once}=require("node:events");
const mongoose=require("mongoose");
const {createApp}=require("../server/app.cjs");
const models=require("../server/models/index.cjs");
const {randomUUID}=require("node:crypto");
const Ledger=require("../dist/js/ledger.js");
const TripStore=require("../dist/js/store.js");

async function run() {
  const uri=process.env.MONGODB_URI;
  const dbName=process.env.TRAILTAB_TEST_DB || "trailtab_phase2_test";
  assert(uri && (/^trailtab_phase2_test(?:_[a-z0-9]+)?$/.test(dbName) ||
    (dbName==="trailtab_demo" && process.env.MONGODB_DB===dbName)),
    "Use a disposable Phase 2 test database or explicitly select the configured demo database.");
  await mongoose.connect(uri,{dbName,serverSelectionTimeoutMS:6000});
  await Promise.all(Object.values(models).map(m=>m.init()));
  const server=createApp({databaseStatus:()=>true,auth:null}).listen(0,"127.0.0.1");
  await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port+"/api/v1";
  async function request(path,method="GET",body,key) {
    const headers={"Content-Type":"application/json"};
    if(key) headers["Idempotency-Key"]=key;
    const res=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    return {status:res.status,body:await res.json()};
  }
  const fixtureIds=[];
  async function setup() {
    const creation=await request("/groups","POST",{sample:true},randomUUID());
    assert.equal(creation.status,201,JSON.stringify(creation.body));
    const id=creation.body.data.id;
    fixtureIds.push(id);
    const g=(await request("/groups/"+id)).body.data;
    assert.equal(g.summary.net,800000);
    const [r,p,a,s]=g.trip.members;
    const payload={groupId:id,description:"Dinner",category:"Food",type:"Equal",payer:s.id,amount:1000,participantIds:[r.id,p.id,a.id]};
    const key=randomUUID();
    const first=await request("/expenses","POST",payload,key);
    assert.equal(first.status,201,JSON.stringify(first.body));
    assert.deepEqual(await request("/expenses","POST",payload,key),first);
    return {id,r,p,a,s,expenseId:first.body.data.id};
  }
  try {
    const demo=await setup();
    const paid=await request("/payments","POST",{groupId:demo.id,from:demo.s.id,to:demo.r.id,amount:500},randomUUID());
    assert.deepEqual(paid,{status:201,body:{success:true,data:{from:"Sneha",to:"Rahul",amount:500,stillOwes:500}}});
    const g=(await request("/groups/"+demo.id)).body.data;
    assert.equal(g.summary.net,900000);
    assert.equal(g.repaid,50000);
    assert.deepEqual((await request("/groups/"+demo.id+"/settlement")).body.data,[
      {from:"Arjun",to:"Rahul",amount:1333.33},{from:"Sneha",to:"Rahul",amount:500},{from:"Priya",to:"Rahul",amount:333.33},
    ]);
    const report=(await request("/reports/expenses?groupId="+demo.id)).body.data;
    assert.deepEqual(report.totals,{totalPaise:900000,count:5,averagePaise:180000});
    assert.deepEqual(Object.fromEntries(report.byCategory.map(x=>[x.category,x.totalPaise])),{Stay:400000,Food:300000,Travel:100000,Fun:100000});
    console.log("PASS Atlas: seeded sample, idempotent create, sample payment and settlement, aggregation.");
    assert.equal((await request("/expenses/"+demo.expenseId+"?groupId="+demo.id,"DELETE")).status,200);
    assert.equal((await request("/expenses/"+demo.expenseId+"?groupId="+demo.id)).status,404);
    assert.equal((await models.Expense.findOne({groupId:demo.id,sourceId:demo.expenseId}).lean()).isDeleted,true);
    const audit=(await request("/auditlogs?recordId="+demo.expenseId)).body.data;
    assert.deepEqual(audit.map(x=>x.action),["delete","create"]);
    assert.equal((await request("/reports/expenses?groupId="+demo.id)).body.data.totals.totalPaise,800000);
    const race=await setup();
    const results=await Promise.all(Array.from({length:10},()=>request("/payments","POST",{
      groupId:race.id,from:race.s.id,to:race.r.id,amount:500},randomUUID())));
    assert.equal(results.filter(x=>x.status===201).length,2,JSON.stringify(results));
    assert.equal(results.filter(x=>x.status===409 && x.body.error.code==="OVERPAYMENT").length,8,JSON.stringify(results));
    assert.equal(await models.Payment.countDocuments({groupId:race.id}),2);

    const retry=await setup();
    const payment={groupId:retry.id,from:retry.s.id,to:retry.r.id,amount:500};
    assert.equal((await request("/payments","POST",payment,randomUUID())).status,201);
    const largerPayment={...payment,amount:1000};
    const failedKey=randomUUID();
    const failed=await request("/payments","POST",largerPayment,failedKey);
    assert.equal(failed.status,409);
    assert.equal(failed.body.error.code,"OVERPAYMENT");
    const [originalPayment]=(await request("/groups/"+retry.id)).body.data.trip.payments;
    assert.equal((await request("/reversals","POST",{
      groupId:retry.id,kind:"payment",id:originalPayment.id,
    },randomUUID())).status,201);
    assert.deepEqual(await request("/payments","POST",largerPayment,failedKey),failed);
    assert.equal(await models.Payment.countDocuments({groupId:retry.id}),1);
    assert.equal((await request("/payments","POST",largerPayment,randomUUID())).status,201);

    const previous=(await request("/groups","POST",{sample:true},randomUUID())).body.data.id;
    const previousTrip=(await request("/groups/"+previous)).body.data.trip;
    const legacyCopy=TripStore.create(previousTrip);
    fixtureIds.push(previous,legacyCopy.activeTripId);
    assert.deepEqual((await request("/import","POST",legacyCopy,randomUUID())).body.data,
      {imported:0,skipped:1,activeGroupId:previous});

    const sample=TripStore.create(Ledger.sample());
    fixtureIds.push(sample.activeTripId);
    const first=await request("/import","POST",sample,randomUUID());
    assert.deepEqual(first.body.data,{imported:1,skipped:0,activeGroupId:sample.activeTripId});
    const second=await request("/import","POST",sample,randomUUID());
    assert.deepEqual(second.body.data,{imported:0,skipped:1,activeGroupId:sample.activeTripId});
    const renamedId=randomUUID();
    fixtureIds.push(renamedId);
    const renamed={...sample,activeTripId:renamedId,trips:[{...sample.trips[0],id:renamedId}]};
    assert.equal((await request("/groups/"+sample.activeTripId,"PATCH",{budget:12345})).status,200);
    const naturalMatch=await request("/import","POST",renamed,randomUUID());
    assert.deepEqual(naturalMatch.body.data,{imported:0,skipped:1,activeGroupId:sample.activeTripId});
    assert.equal(await models.Group.countDocuments({_id:renamedId}),0);
    assert.equal(await models.Expense.countDocuments({groupId:sample.activeTripId}),4);
    assert.equal((await request("/groups/"+sample.activeTripId)).body.data.trip.budget,12345);

    const separate=structuredClone(renamed);
    separate.trips[0].expenses[0].description="Different hotel";
    const concurrentId=randomUUID();
    fixtureIds.push(concurrentId);
    const concurrent={...separate,activeTripId:concurrentId,trips:[{...separate.trips[0],id:concurrentId}]};
    const imports=await Promise.all([separate,concurrent].map(book=>request("/import","POST",book,randomUUID())));
    assert.deepEqual(imports.map(result=>result.status),[200,200]);
    assert.equal(imports.reduce((total,result)=>total+result.body.data.imported,0),1);
    assert.equal(imports[0].body.data.activeGroupId,imports[1].body.data.activeGroupId);
    assert.equal(await models.Group.countDocuments({_id:{$in:[renamedId,concurrentId]}}),1);
    console.log("PASS Atlas: audit, soft delete, payment concurrency, error replay, and natural-key import.");
    const q=()=>models.Expense.find({groupId:race.id,isDeleted:false}).sort({createdAt:-1});
    const full=(await q().hint({$natural:1}).explain("executionStats")).executionStats;
    const indexed=(await q().hint({groupId:1,createdAt:-1}).explain("executionStats")).executionStats;
    assert.equal(full.nReturned,indexed.nReturned);
    assert(indexed.totalDocsExamined<full.totalDocsExamined);
    console.log("PASS Atlas: query documents examined",full.totalDocsExamined,"without index,",indexed.totalDocsExamined,"with index.");
  } finally {
    server.close();
    for(const id of fixtureIds) await mongoose.connection.transaction(async session=>{
      const row=await models.Group.findById(id).session(session);
      if(!row) return;
      const oldValue=row.toObject();
      row.isDeleted=true;
      await row.save({session});
      await models.AuditLog.create([{collection:"groups",recordId:id,action:"delete",oldValue,newValue:row.toObject()}],{session});
    });
    await mongoose.disconnect();
  }
}
run().catch(error=>{
  if(error.name==="AssertionError") console.error(error.message);
  else console.error("Atlas smoke failed:",error.name,error.code||"");
  process.exitCode=1;
}).finally(()=>mongoose.disconnect());

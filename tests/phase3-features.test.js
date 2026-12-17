"use strict";
const assert=require("node:assert/strict");
const {once}=require("node:events");
const {randomUUID}=require("node:crypto");
const test=require("node:test");
const mongoose=require("mongoose");
const {createApp}=require("../server/app.cjs");
const models=require("../server/models/index.cjs");
const {imageType}=require("../server/controllers/evidence.cjs");
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=","base64");

const uri=process.env.TRAILTAB_TEST_MONGO_URI;
const integration={skip:!uri};
async function fixture(t) {
  assert.match(uri,/^mongodb:\/\/127\.0\.0\.1:\d+/);
  await mongoose.connect(uri,{dbName:"trailtab_test_"+randomUUID().replaceAll("-","")});
  t.after(()=>mongoose.disconnect());
  await Promise.all(Object.values(models).map(model=>model.init()));
  const accounts={
    owner:{ownerId:randomUUID(),email:"owner@example.com"},
    friend:{ownerId:randomUUID(),email:"friend@example.com"},
    stranger:{ownerId:randomUUID(),email:"stranger@example.com"},
  };
  const auth={
    publicConfig:{url:"https://example.supabase.co",publishableKey:"sb_publishable_test"},
    requireUser(req,res,next) {
      const account=accounts[req.get("Authorization")];
      if(!account) return res.sendStatus(401);
      req.account=account;
      next();
    },
  };
  const server=createApp({auth,databaseStatus:()=>true}).listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  async function request(path,method="GET",body,actor="owner") {
    const headers={Authorization:actor};
    const raw=Buffer.isBuffer(body);
    if(body!==undefined) headers["Content-Type"]=raw ? "application/octet-stream" : "application/json";
    const res=await fetch("http://127.0.0.1:"+server.address().port+"/api/v1"+path,{
      method,headers,body:raw ? body : JSON.stringify(body),
    });
    const data=res.headers.get("Content-Type")?.startsWith("image/") ?
      Buffer.from(await res.arrayBuffer()) : (await res.json());
    return {status:res.status,body:data};
  }
  return request;
}

test("evidence accepts a bounded image and rejects HTML",()=>{
  assert.equal(imageType(png),"image/png");
  assert.throws(()=>imageType(Buffer.from("<script>alert(1)</script>")),{status:400});
  assert.throws(()=>imageType(Buffer.alloc(2*1024*1024+1)),{status:400});
});

test("linked members can see private transaction evidence and unrelated users cannot",integration,async t=>{
  const request=await fixture(t);
  const {id}=(await request("/groups","POST",{sample:true})).body.data;
  const path="/groups/"+id;
  const {trip}=(await request(path)).body.data;
  const expense=trip.expenses[0];
  const evidence=path+"/evidence/expense/"+expense.id;
  assert.equal((await request(evidence,"PUT",png)).status,200);
  assert.equal((await request(evidence,"GET",undefined,"stranger")).status,404);
  assert.equal((await request(path+"/members/"+expense.payer+"/account","PUT",{email:"friend@example.com"})).status,200);
  assert.deepEqual((await request("/groups","GET",undefined,"friend")).body.data.map(group=>group.id),[id]);
  const friendTrip=(await request(path,"GET",undefined,"friend")).body.data.trip;
  assert.equal(friendTrip.expenses[0].hasProof,true);
  assert.equal(friendTrip.members.some(member=>member.accountEmail),false);
  assert.deepEqual(await request(evidence,"GET",undefined,"friend"),{status:200,body:png});
  assert.equal((await request(evidence,"PUT",png,"friend")).status,200);
  assert.equal((await request(path+"/evidence/expense/"+trip.expenses.find(row=>row.payer!==expense.payer).id,"PUT",png,"friend")).status,403);
  assert.equal((await request(path+"/members/"+expense.payer+"/account","PUT",{email:""})).status,200);
  assert.equal((await request(evidence,"GET",undefined,"friend")).status,404);
});

test("conversion rounds exactly to the nearest minor unit",()=>{
  const {convert}=require("../dist/js/currency.js");
  assert.equal(convert(101,"0.5"),51);
  assert.equal(convert(2899,"1.2345678"),3579);
  assert.throws(()=>convert(Number.MAX_SAFE_INTEGER,"2"),/outside the supported range/);
});

test("foreign purchases use the server rate and keep it when edited",integration,async t=>{
  const request=await fixture(t);
  const fetch=globalThis.fetch;
  let exchangeRequests=0;
  t.mock.method(globalThis,"fetch",(url,options)=>{
    if(String(url)==="https://api.frankfurter.dev/v2/rate/USD/EUR") {
      exchangeRequests++;
      return Promise.resolve(Response.json({base:"USD",quote:"EUR",rate:0.875,date:"2026-12-15"}));
    }
    return fetch(url,options);
  });
  const {id}=(await request("/groups","POST",{title:"Euro trip",baseCurrency:"EUR"})).body.data;
  const path="/groups/"+id;
  const member=(await request(path+"/members","POST",{name:"Ana"})).body.data.id;
  assert.equal((await request("/exchange-rate?from=USD&to=EUR")).body.data.rate,"0.875");
  const purchase=await request("/expenses","POST",{
    groupId:id,description:"Dinner",payer:member,category:"Food",type:"Equal",foreign:{currency:"USD",amount:"10.00",rate:"0.875"},
  });
  assert.equal(purchase.status,201);
  assert.equal(purchase.body.data.base,875);
  assert.deepEqual(purchase.body.data.fx,{from:"USD",to:"EUR",amountMinor:1000,rate:"0.875",date:"2026-12-15"});
  const changed=await request("/expenses/"+purchase.body.data.id+"?groupId="+id,"PATCH",{description:"Group dinner"});
  assert.deepEqual(changed.body.data.fx,purchase.body.data.fx);
  assert.equal((await request(path)).body.data.trip.baseCurrency,"EUR");
  assert.equal(exchangeRequests,1);
});

test("subscription dates clamp to month end and recover the original billing day",()=>{
  const {nextBillingDate}=require("../server/controllers/subscriptions.cjs");
  assert.equal(nextBillingDate("2025-01-31","monthly",31),"2025-02-28");
  assert.equal(nextBillingDate("2025-02-28","monthly",31),"2025-03-31");
  assert.equal(nextBillingDate("2024-02-29","yearly",29),"2025-02-28");
});

test("OTT bills carry the original split, advance the calendar and reject a duplicate renewal",integration,async t=>{
  const request=await fixture(t);
  const {id}=(await request("/groups","POST",{sample:true})).body.data;
  const path="/groups/"+id;
  const trip=(await request(path)).body.data.trip;
  const first=await request("/expenses","POST",{
    groupId:id,description:"Netflix",payer:trip.members[0].id,category:"OTT",type:"Equal",amount:"499",
  });
  assert.equal(first.status,201);
  const sourceId=first.body.data.id;
  await models.Expense.updateOne({groupId:id,sourceId},{$set:{date:"2023-12-31"}});
  const subscription=path+"/subscriptions/"+sourceId;
  assert.equal((await request(subscription,"PUT",{cadence:"monthly",nextDate:"2024-01-31"})).status,200);
  assert.equal((await request(subscription,"PUT",{paused:true})).status,200);
  assert.equal((await request(subscription+"/bills","POST",{date:"2024-01-31"})).status,409);
  assert.equal((await request(subscription,"PUT",{paused:false})).status,200);
  const results=await Promise.all([1,2].map(()=>request(subscription+"/bills","POST",{date:"2024-01-31"})));
  assert.deepEqual(results.map(result=>result.status).sort(),[201,409]);
  const updated=(await request(path)).body.data.trip;
  const bills=updated.expenses.filter(e=>e.recurringSourceId===sourceId);
  assert.equal(bills.length,1);
  assert.equal(bills[0].date,"2024-01-31");
  assert.deepEqual(bills[0].shares,first.body.data.shares);
  assert.equal(updated.subscriptions[0].nextDate,"2024-02-29");
});

test("only the receiver can confirm a pending repayment and change balances",integration,async t=>{
  const request=await fixture(t);
  const {id}=(await request("/groups","POST",{title:"Settlement trip"})).body.data;
  const path="/groups/"+id;
  const sender=(await request(path+"/members","POST",{name:"Sender"})).body.data.id;
  const receiver=(await request(path+"/members","POST",{name:"Receiver"})).body.data.id;
  const link=(member,email)=>request(path+"/members/"+member+"/account","PUT",{email});
  assert.equal((await link(sender,"owner@example.com")).status,200);
  assert.equal((await link(receiver,"friend@example.com")).status,200);
  const expense=await request("/expenses","POST",{
    groupId:id,description:"Shared meal",payer:receiver,category:"Food",type:"Equal",amount:"200",
  });
  assert.equal(expense.status,201);
  const payment={groupId:id,from:sender,to:receiver,amount:"100"};
  assert.equal((await request("/payments","POST",payment,"friend")).status,403);
  const [one,two]=await Promise.all([request("/payments","POST",payment),request("/payments","POST",payment)]);
  assert.deepEqual([one.status,two.status].sort(),[201,409]);
  const entry=[one,two].find(result=>result.status===201).body.data;
  const receive=path+"/payments/"+entry.id+"/receive";
  const pending=(await request(path,"GET",undefined,"friend")).body.data;
  assert.equal(pending.repaid,0);
  assert.equal(pending.awaitingReceipt,1);
  assert.equal(pending.trip.payments[0].canReceive,true);
  assert.equal(pending.summary.rows.find(row=>row.id===sender).balance,-10000);
  assert.equal((await request(path+"/evidence/payment/"+entry.id,"PUT",png)).status,200);
  assert.deepEqual((await request(path+"/evidence/payment/"+entry.id,"GET",undefined,"friend")).body,png);
  assert.equal((await request(receive,"POST")).status,403);
  assert.equal((await request(receive,"POST",undefined,"stranger")).status,404);
  assert.equal((await link(receiver,"stranger@example.com")).status,200);
  assert.equal((await request(receive,"POST",undefined,"stranger")).status,403);
  assert.equal((await link(receiver,"friend@example.com")).status,200);
  const confirmed=await Promise.all([1,2].map(()=>request(receive,"POST",undefined,"friend")));
  assert.deepEqual(confirmed.map(result=>result.status),[200,200]);
  assert.equal(await models.AuditLog.countDocuments({recordId:entry.id,action:"received"}),1);
  const settled=(await request(path)).body.data;
  assert.equal(settled.awaitingReceipt,0);
  assert.equal(settled.repaid,10000);
  assert.equal(settled.summary.rows.find(row=>row.id===sender).balance,0);
});

test("Radar, private evidence, foreign receipts, OTT bills and confirmations work in one trip",integration,async t=>{
  const request=await fixture(t);
  const fetch=globalThis.fetch;
  t.mock.method(globalThis,"fetch",(url,options)=>{
    if(String(url).startsWith("https://api.frankfurter.dev/v2/rate/USD/GBP")) {
      return Promise.resolve(Response.json({base:"USD",quote:"GBP",rate:0.8,date:"2024-01-31"}));
    }
    return fetch(url,options);
  });
  const {id}=(await request("/groups","POST",{title:"Shared GBP trip",baseCurrency:"GBP"})).body.data;
  const path="/groups/"+id;
  assert.equal((await request(path,"PATCH",{budget:1000,startDate:"2024-01-01",durationDays:14})).status,200);
  const sender=(await request(path+"/members","POST",{name:"Sender"})).body.data.id;
  const receiver=(await request(path+"/members","POST",{name:"Receiver"})).body.data.id;
  assert.equal((await request(path+"/members/"+sender+"/account","PUT",{email:"owner@example.com"})).status,200);
  assert.equal((await request(path+"/members/"+receiver+"/account","PUT",{email:"friend@example.com"})).status,200);

  const expense=await request("/expenses","POST",{
    groupId:id,description:"Streaming plan",payer:receiver,category:"OTT",type:"Equal",
    foreign:{currency:"USD",amount:"10.00",rate:"0.8"},
  });
  assert.equal(expense.status,201);
  assert.equal(expense.body.data.base,800);
  const sourceId=expense.body.data.id;
  const proof=path+"/evidence/expense/"+sourceId;
  assert.equal((await request(proof,"PUT",png)).status,200);
  assert.deepEqual(await request(proof,"GET",undefined,"friend"),{status:200,body:png});
  await models.Expense.updateOne({groupId:id,sourceId},{$set:{date:"2024-01-01"}});
  const billing=path+"/subscriptions/"+sourceId;
  assert.equal((await request(billing,"PUT",{cadence:"monthly",nextDate:"2024-01-31"})).status,200);
  assert.equal((await request(billing+"/bills","POST",{date:"2024-01-31"})).status,201);

  const radar="/reports/financial-health?groupId="+id+"&elapsedDays=14";
  assert.equal((await request(radar,"GET",undefined,"stranger")).status,404);
  const report=await request(radar,"GET",undefined,"friend");
  assert.equal(report.status,200);
  assert.equal(report.body.data.baseCurrency,"GBP");
  assert.equal(report.body.data.prediction.totalDays,14);
  assert.equal(report.body.data.prediction.startDate,"2024-01-01");
  assert.equal(report.body.data.categories.items.find(category=>category.category==="OTT").totalPaise,1600);
  assert.equal(report.body.data.aggregated.totals.totalPaise,1600);
  assert.match(report.body.data.health.reasons.join(" "),/GBP 6/);

  const payment=await request("/payments","POST",{groupId:id,from:sender,to:receiver,amount:"8.00"});
  assert.equal(payment.status,201);
  assert.equal((await request(path)).body.data.repaid,0);
  assert.equal((await request(path+"/payments/"+payment.body.data.id+"/receive","POST",undefined,"friend")).status,200);
  const after=(await request(path)).body.data;
  assert.equal(after.repaid,800);
  assert.equal(after.summary.net,1600);
  assert.equal(after.trip.subscriptions[0].nextDate,"2024-02-29");
});

"use strict";
const Ledger=require("../../dist/js/ledger.js");
const {convert,decimalText}=require("../../dist/js/currency.js");
const {Expense,Subscription}=require("../models/index.cjs");
const {readTrip,expenseDoc,expenseInput,validId,fail,absent,domain,mutate}=require("./ledger.cjs");
const {quote}=require("./exchange.cjs");

function billingDate(value) {
  const date=new Date(value);
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
     !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==value) {
    throw fail(400,"Enter a valid billing date.");
  }
  return value;
}

function nextBillingDate(date,cadence,day) {
  const next=new Date(date+"T00:00:00Z");
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth()+(cadence==="yearly" ? 12 : 1));
  const end=new Date(next);
  end.setUTCMonth(end.getUTCMonth()+1,0);
  next.setUTCDate(Math.min(day,end.getUTCDate()));
  return next.toISOString().slice(0,10);
}

const selection=req=>({groupId:validId(req.params.id),sourceId:validId(req.params.expense)});
async function template(key,session) {
  const expense=await Expense.findOne({...key,isDeleted:false,category:"OTT",recurringSourceId:{$exists:false}}).session(session);
  if(!expense || expense.unverifiedShares) throw absent("OTT subscription receipt");
  return expense;
}

async function configure(req,res) {
  const key=selection(req);
  return mutate(req,res,key.groupId,async(session,audit)=>{
    const source=await template(key,session);
    let plan=await Subscription.findOne(key).session(session);
    const previous=plan?.toObject() ?? null;
    if(typeof req.body?.paused==="boolean") {
      if(!plan) throw absent("Subscription");
      plan.paused=req.body.paused;
    } else {
      const {cadence,nextDate}=req.body ?? {};
      if(cadence!=="monthly" && cadence!=="yearly") throw fail(400,"Choose monthly or yearly billing.");
      if(billingDate(nextDate)<=source.date) throw fail(400,"The next bill must be after the original receipt date.");
      const details={cadence,nextDate,billingDay:Number(nextDate.slice(-2))};
      if(plan) plan.set(details);
      else plan=new Subscription({...key,...details});
    }
    await plan.save({session});
    await audit("subscriptions",key.sourceId,"schedule",previous,plan.toObject());
    return {status:200,data:{id:key.sourceId,nextDate:plan.nextDate,paused:plan.paused}};
  });
}

async function record(req,res) {
  const key=selection(req);
  return mutate(req,res,key.groupId,async(session,audit)=>{
    await template(key,session);
    const plan=await Subscription.findOne(key).session(session);
    if(!plan) throw absent("Subscription");
    if(plan.paused) throw fail(409,"Resume this subscription before recording its bill.");
    const date=billingDate(req.body?.date);
    if(date!==plan.nextDate) throw fail(409,"The billing date changed. Refresh the subscription before recording a bill.");
    if(date>new Date().toISOString().slice(0,10)) throw fail(400,"This subscription bill is not due yet.");
    const trip=await readTrip(key.groupId,session,req.account);
    const original=trip.expenses.find(expense=>expense.id===key.sourceId);
    const input=expenseInput({},original);
    input.participantIds=original.shares.map(share=>share.member);
    if([original.payer,...input.participantIds].some(id=>!trip.members.some(member=>member.id===id && !member.archived))) {
      throw fail(409,"Restore the archived members or start a new subscription from a receipt with active members.");
    }
    let fx;
    if(original.fx) {
      const rate=await quote(original.fx.from,original.fx.to,date);
      fx={...rate,amountMinor:original.fx.amountMinor};
      const base=domain(()=>convert(fx.amountMinor,fx.rate));
      input.amount=decimalText(base);
      if(original.type==="Custom") {
        const amounts=Ledger.distribute(base,original.shares.map(share=>share.base));
        input.custom=Object.fromEntries(input.participantIds.map((id,index)=>[id,decimalText(amounts[index])]));
      }
    }
    const renewed=domain(()=>Ledger.addExpense(trip,input));
    const [row]=await Expense.create([{
      ...expenseDoc(key.groupId,{...renewed,fx,date}),recurringSourceId:key.sourceId,
    }],{session});
    const previous=plan.toObject();
    plan.nextDate=nextBillingDate(date,plan.cadence,plan.billingDay);
    await plan.save({session});
    await audit("expenses",row.sourceId,"create",null,row.toObject());
    await audit("subscriptions",key.sourceId,"record_bill",previous,plan.toObject());
    return {status:201,data:{id:row.sourceId,nextDate:plan.nextDate}};
  });
}

module.exports={configure,record,nextBillingDate};

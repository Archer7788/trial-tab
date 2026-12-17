"use strict";
const {randomUUID}=require("node:crypto");
const L=require("../../dist/js/ledger.js");
const {Group,Member,Refund,Reversal}=require("../models/index.cjs");
const {readTrip,mutate,validId,absent,domain,fail}=require("./ledger.cjs");
const {writeTrip}=require("./import.cjs");
const {recordableTransfers,pendingPayments}=require("./payments.cjs");
const {viewScope,ownsTrip}=require("../middleware/trip-access.cjs");
const {currency}=require("./exchange.cjs");
const serialize=(trip)=>{
  const summary=L.summary(trip);
  const pending=recordableTransfers(trip);
  const reversed=new Set(trip.reversals.filter(x=>x.kind==="payment").map(x=>x.transactionId));
  const active=trip.payments.filter(x=>x.status!=="pending" && !reversed.has(x.id));
  for(const row of summary.rows) {
    row.repaid=active.filter(x=>x.from===row.id).reduce((n,p)=>n+p.amount,0);
    row.received=active.filter(x=>x.to===row.id).reduce((n,p)=>n+p.amount,0);
  }
  return {trip,summary,pending,awaitingReceipt:pendingPayments(trip).length,repaid:active.reduce((n,p)=>n+p.amount,0)};
};
async function list(req,res){
  const rows=await Group.find({isDeleted:false,...await viewScope(req.account)}).select("_id title").sort({_id:1}).lean();
  res.json({success:true,data:rows.map(g=>({id:g._id,title:g.title}))});
}
async function get(req,res) {
  const id=validId(req.params.id);
  const trip=await Group.db.transaction(session=>readTrip(id,session,req.account));
  res.json({success:true,data:serialize(trip)});
}
async function create(req,res){
  return mutate(req,res,null,async(session,audit)=>{
    const trip=req.body?.sample === true ? L.sample() : domain(()=>L.newTrip(req.body?.title));
    trip.baseCurrency=req.body?.sample===true ? "INR" : currency(req.body?.baseCurrency ?? "INR");
    trip.id=randomUUID();
    await writeTrip(trip,session,audit,{ownerId:req.account?.ownerId});
    return {status:201,data:{id:trip.id}};
  });
}
async function budget(req,res){
  const id=validId(req.params.id),body=req.body || {};
  const hasBudget=Object.hasOwn(body,"budget");
  const hasStart=Object.hasOwn(body,"startDate");
  const hasDuration=Object.hasOwn(body,"durationDays");
  if(!hasBudget && !hasStart && !hasDuration) throw fail(400,"Specify budget, startDate, or durationDays.");
  if(hasBudget && body.budget!==null && (!Number.isSafeInteger(body.budget)||body.budget<=0)) {
    throw fail(400,"Budget must be positive integer paise or null.");
  }
  if(hasStart && body.startDate!==null && (typeof body.startDate!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.startDate) || !Number.isFinite(Date.parse(body.startDate)) || new Date(body.startDate).toISOString().slice(0,10)!==body.startDate)) {
    throw fail(400,"Start date must be YYYY-MM-DD or null.");
  }
  if(hasDuration && body.durationDays!==null && (!Number.isSafeInteger(body.durationDays)||body.durationDays<=0||body.durationDays>365)) {
    throw fail(400,"Trip duration must be between 1 and 365 days or null.");
  }
  return mutate(req,res,id,async(session,audit)=>{
    const doc=await Group.findById(id).session(session);
    const old=doc.toObject();
    if(hasBudget) doc.budgetPaise=body.budget;
    if(hasStart) doc.startDate=body.startDate;
    if(hasDuration) doc.durationDays=body.durationDays;
    await doc.save({session});
    await audit("groups",id,"update",old,doc.toObject());
    return {status:200,data:{id,budget:doc.budgetPaise,startDate:doc.startDate,durationDays:doc.durationDays}};
  });
}
async function archive(req,res){
  const id=validId(req.params.id),sourceId=validId(req.params.member);
  if(typeof req.body?.archived!=="boolean") throw fail(400,"Specify archived as true or false.");
  return mutate(req,res,id,async(session,audit)=>{
    const member=await Member.findOne({groupId:id,sourceId}).session(session);
    if(!member) throw absent("Member");
    const old=member.toObject();
    member.isDeleted=req.body.archived;
    await member.save({session});
    await audit("members",sourceId,member.isDeleted?"delete":"update",old,member.toObject());
    return {status:200,data:{id:sourceId,archived:member.isDeleted}};
  });
}
async function linkAccount(req,res) {
  if(!req.account) throw fail(403,"Enable Google sign-in to link trip members.");
  const groupId=validId(req.params.id),sourceId=validId(req.params.member);
  const value=req.body?.email;
  if(typeof value!=="string") throw fail(400,"Enter the member’s Google email, or leave it blank to remove access.");
  const email=value.trim().toLowerCase();
  if(email.length>254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw fail(400,"Enter a valid Google email address.");
  return mutate(req,res,groupId,async(session,audit)=>{
    const member=await Member.findOne({groupId,sourceId,isDeleted:false}).session(session);
    if(!member) throw absent("Active member");
    const old={groupId,linked:Boolean(member.accountEmail)};
    member.accountEmail=email || undefined;
    await member.save({session});
    await audit("members",sourceId,"link_account",old,{groupId,linked:Boolean(email)});
    return {status:200,data:{linked:Boolean(email)}};
  });
}
async function refund(req,res){
  return mutate(req,res,()=>validId(req.body?.groupId),async(session,audit,id)=>{
    const trip=await readTrip(id,session,req.account);
    const e=domain(()=>L.recordRefund(trip,{
      expenseId:req.body.expenseId,recipient:req.body.recipient,amount:req.body.amount,date:req.body.date,notes:req.body.notes,
    }));
    const [row]=await Refund.create([{
      groupId:id,sourceId:e.id,expenseId:e.expenseId,expenseDescription:e.expenseDescription,recipientId:e.recipient,
      amountPaise:e.amount,date:e.date.slice(0,10),metadata:{time:e.date,notes:e.notes},
      shares:e.shares.map(s=>({memberId:s.member,amountPaise:s.amount})),
    }],{session});
    await audit("refunds",e.id,"create",null,row.toObject());
    return {status:201,data:e};
  });
}
async function reverse(req,res){
  return mutate(req,res,()=>validId(req.body?.groupId),async(session,audit,id,group)=>{
    const trip=await readTrip(id,session,req.account);
    if(!ownsTrip(group,req.account)) {
      const payment=req.body.kind==="payment" && trip.payments.find(row=>row.id===req.body.id);
      if(!payment || payment.status!=="pending" || payment.from!==trip.access.memberId) {
        throw fail(403,"Only the sender or trip owner can cancel a pending payment.");
      }
    }
    const e=domain(()=>L.reverseTransaction(trip,req.body.kind,req.body.id));
    const [row]=await Reversal.create([{groupId:id,sourceId:e.id,kind:e.kind,transactionId:e.transactionId,
      date:e.date.slice(0,10),metadata:{time:e.date}}],{session});
    await audit("reversals",e.id,"create",null,row.toObject());
    return {status:201,data:e};
  },{memberAccess:true});
}
module.exports={list,get,create,budget,archive,linkAccount,refund,reverse,serialize};

"use strict";
const Ledger=require("../../dist/js/ledger.js");
const {Member,Payment}=require("../models/index.cjs");
const {absent,validId,domain,fail,readTrip,mutate}=require("./ledger.cjs");
const dueTransfers=(trip)=>Ledger.settlements(Ledger.summary(trip).rows)
  .sort((a,b)=>b.amount-a.amount);
function pendingPayments(trip) {
  const reversed=new Set(trip.reversals.filter(row=>row.kind==="payment").map(row=>row.transactionId));
  return trip.payments.filter(row=>row.status==="pending" && !reversed.has(row.id));
}
function recordableTransfers(trip) {
  const rows=Ledger.summary(trip).rows;
  const balances=new Map(rows.map(row=>[row.id,row]));
  for(const payment of pendingPayments(trip)) {
    const from=balances.get(payment.from),to=balances.get(payment.to);
    if(!from || !to || from.balance>=0 || to.balance<=0) continue;
    const reserved=Math.min(payment.amount,-from.balance,to.balance);
    from.balance+=reserved;
    to.balance-=reserved;
  }
  return Ledger.settlements(rows).sort((a,b)=>b.amount-a.amount);
}
const memberName=(trip,id)=>trip.members.find(m=>m.id===id)?.name;
const memberId=(trip,value)=>{
  if(typeof value!=="string") throw fail(400,"Choose valid members.");
  const m=trip.members.find(m=>m.id===value || m.name.toLocaleLowerCase("en-IN")===value.trim().toLocaleLowerCase("en-IN"));
  if(!m) throw absent("Member");
  return m.id;
};
async function addPayment(req,res) {
  let groupId,amount;
  const validate=()=>{
    groupId=validId(req.body?.groupId);
    amount=domain(()=>Ledger.decimal(req.body.amount));
    if(amount<=0) throw fail(400,"Payment must be greater than zero.");
    return groupId;
  };
  return mutate(req,res,validate,async(session,audit)=>{
    const trip=await readTrip(groupId,session,req.account);
    const from=memberId(trip,req.body.from),to=memberId(trip,req.body.to);
    if(from===to) throw fail(400,"Sender and receiver must be different.");
    let receiverEmail;
    if(req.account) {
      if(trip.access.memberId!==from) throw fail(403,"Record payments from your own linked trip member.");
      const receiver=await Member.findOne({groupId,sourceId:to,isDeleted:false}).select("accountEmail").session(session).lean();
      receiverEmail=receiver?.accountEmail;
      if(!receiverEmail) throw fail(409,"Link the receiver’s Google account before recording this payment.");
    }
    if(Ledger.summary(trip).unverifiedExpenses) throw fail(409,"Payments are unavailable with unverified expense shares.","DUPLICATE");
    const transfers=req.account ? recordableTransfers(trip) : dueTransfers(trip);
    const due=transfers.find(p=>p.from===from && p.to===to)?.amount || 0;
    if(amount>due) throw fail(409,"Payment exceeds the outstanding amount.","OVERPAYMENT");
    const payment=domain(()=>Ledger.recordPayment(
      trip,{from,to,amount,date:req.body.date,method:req.body.method,notes:req.body.notes},transfers,
    ));
    const [row]=await Payment.create([{
      groupId,sourceId:payment.id,senderId:from,receiverId:to,amountPaise:amount,
      ...(receiverEmail ? {status:"pending",receiverEmail} : {}),
      date:payment.date.slice(0,10),metadata:{time:payment.date,due,method:payment.method,notes:payment.notes},
    }],{session});
    await audit("payments",row.sourceId,"create",null,row.toObject());
    return {status:201,data:{from:memberName(trip,from),to:memberName(trip,to),amount:amount/100,stillOwes:(due-amount)/100,
      ...(receiverEmail ? {id:row.sourceId,status:"pending"} : {})}};
  },{memberAccess:true});
}
async function receive(req,res) {
  const groupId=validId(req.params.id),sourceId=validId(req.params.payment);
  return mutate(req,res,groupId,async(session,audit)=>{
    const trip=await readTrip(groupId,session,req.account);
    const row=await Payment.findOne({groupId,sourceId,isDeleted:false}).session(session);
    if(!row || Ledger.isReversed(trip,"payment",sourceId)) throw absent("Active payment");
    if(!req.account?.email || row.receiverEmail!==req.account.email || trip.access.memberId!==row.receiverId) {
      throw fail(403,"Only the linked receiver can mark this payment as received.");
    }
    if(row.status==="confirmed") return {status:200,data:{id:sourceId,status:"confirmed"}};
    const summary=Ledger.summary(trip);
    const from=summary.rows.find(member=>member.id===row.senderId);
    const to=summary.rows.find(member=>member.id===row.receiverId);
    const due=Math.min(-(from?.balance ?? 0),to?.balance ?? 0);
    if(summary.unverifiedExpenses || row.amountPaise>due) {
      throw fail(409,"The balances changed. Cancel this payment and record the current amount.","OVERPAYMENT");
    }
    const previous=row.toObject();
    row.status="confirmed";
    row.receivedAt=new Date();
    await row.save({session});
    await audit("payments",sourceId,"received",previous,row.toObject());
    return {status:200,data:{id:sourceId,status:"confirmed"}};
  },{memberAccess:true});
}
async function settlement(req,res) {
  const trip=await readTrip(validId(req.params.id),null,req.account);
  res.json({success:true,data:dueTransfers(trip).map(p=>({
    from:memberName(trip,p.from),to:memberName(trip,p.to),amount:p.amount/100,
  }))});
}
module.exports={addPayment,settlement,dueTransfers,recordableTransfers,pendingPayments,receive};

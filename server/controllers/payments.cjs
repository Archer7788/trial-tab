"use strict";
const Ledger=require("../../dist/js/ledger.js");
const {Payment}=require("../models/index.cjs");
const {absent,validId,domain,fail,readTrip,mutate}=require("./ledger.cjs");
const dueTransfers=(trip)=>Ledger.settlements(Ledger.summary(trip).rows)
  .sort((a,b)=>b.amount-a.amount);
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
    if(Ledger.summary(trip).unverifiedExpenses) throw fail(409,"Payments are unavailable with unverified expense shares.","DUPLICATE");
    const due=dueTransfers(trip).find(p=>p.from===from && p.to===to)?.amount || 0;
    if(amount>due) throw fail(409,"Payment exceeds the outstanding amount.","OVERPAYMENT");
    const payment=domain(()=>Ledger.recordPayment(trip,{from,to,amount,date:req.body.date,method:req.body.method,notes:req.body.notes}));
    const [row]=await Payment.create([{
      groupId,sourceId:payment.id,senderId:from,receiverId:to,amountPaise:amount,
      date:payment.date.slice(0,10),metadata:{time:payment.date,due,method:payment.method,notes:payment.notes},
    }],{session});
    await audit("payments",row.sourceId,"create",null,row.toObject());
    return {status:201,data:{from:memberName(trip,from),to:memberName(trip,to),amount:amount/100,stillOwes:(due-amount)/100}};
  });
}
async function settlement(req,res) {
  const trip=await readTrip(validId(req.params.id),null,req.account);
  res.json({success:true,data:dueTransfers(trip).map(p=>({
    from:memberName(trip,p.from),to:memberName(trip,p.to),amount:p.amount/100,
  }))});
}
module.exports={addPayment,settlement,dueTransfers};

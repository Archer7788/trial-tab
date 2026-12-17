"use strict";
const {createHash}=require("node:crypto");
const TripStore=require("../../dist/js/store.js");
const {Group,Member,Expense,Payment,Refund,Reversal}=require("../models/index.cjs");
const {domain,validId,expenseDoc,mutate}=require("./ledger.cjs");
const calendar=(s)=>new Date(s).toISOString().slice(0,10);
function migrations(input) {
  const book=domain(()=>TripStore.parse(JSON.stringify(input)));
  const ids=new Map();
  for(const trip of book.trips) {
    const groupId=trip.id==="legacy-trip" ? "legacy-"+createHash("sha256")
      .update(JSON.stringify([trip.title,trip.members.map(m=>m.id)])).digest("hex").slice(0,32) : validId(trip.id);
    ids.set(trip.id,groupId);
  }
  return {activeGroupId:ids.get(book.activeTripId),trips:book.trips.map(trip=>({...trip,id:ids.get(trip.id)}))};
}
async function writeTrip(trip,session,audit) {
  const groupId=trip.id;
  if(await Group.exists({_id:groupId}).session(session)) return false;
  async function add(Model,collection,id,data) {
    const [doc]=await Model.create([data],{session});
    await audit(collection,id,"create",null,doc.toObject());
  }
  await add(Group,"groups",groupId,{_id:groupId,title:trip.title,budgetPaise:trip.budget});
  for(const [displayOrder,m] of trip.members.entries()) {
    await add(Member,"members",validId(m.id),{groupId,sourceId:m.id,name:m.name,displayOrder,isDeleted:Boolean(m.archived)});
  }
  for(const e of trip.expenses) {
    validId(e.id);
    const payload=expenseDoc(groupId,{...e,shares:e.unverifiedShares ? [] : e.shares,category:
      e.category==="Transport" ? "Travel" : e.category==="Activities" ? "Fun" : e.category});
    await add(Expense,"expenses",e.id,payload);
  }
  for(const p of trip.payments) {
    await add(Payment,"payments",validId(p.id),{groupId,sourceId:p.id,senderId:p.from,receiverId:p.to,
      amountPaise:p.amount,date:calendar(p.date),metadata:{due:p.due,time:p.date,notes:p.notes,method:p.method}});
  }
  for(const f of trip.refunds) {
    await add(Refund,"refunds",validId(f.id),{groupId,sourceId:f.id,expenseId:f.expenseId,
      expenseDescription:f.expenseDescription,recipientId:f.recipient,amountPaise:f.amount,date:calendar(f.date),
      metadata:{time:f.date,notes:f.notes},shares:f.shares.map(s=>({memberId:s.member,amountPaise:s.amount}))});
  }
  for(const r of trip.reversals) {
    await add(Reversal,"reversals",validId(r.id),{groupId,sourceId:r.id,kind:r.kind,transactionId:r.transactionId,
      date:calendar(r.date),metadata:{time:r.date}});
  }
  return true;
}
async function importTrips(req,res) {
  const {trips,activeGroupId}=migrations(req.body);
  return mutate(req,res,null,async(session,audit)=>{
    let imported=0;
    for(const trip of trips) if(await writeTrip(trip,session,audit)) imported++;
    return {status:200,data:{imported,skipped:trips.length-imported,activeGroupId}};
  });
}
module.exports={migrations,importTrips,writeTrip};

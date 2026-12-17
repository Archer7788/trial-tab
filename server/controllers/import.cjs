"use strict";
const {createHash}=require("node:crypto");
const TripStore=require("../../dist/js/store.js");
const {clean}=require("../../dist/js/ledger.js");
const {Group,Member,Expense,Payment,Refund,Reversal}=require("../models/index.cjs");
const {domain,validId,expenseDoc,mutate}=require("./ledger.cjs");
const {groupScope,accountHash}=require("../middleware/auth.cjs");
const calendar=(s)=>new Date(s).toISOString().slice(0,10);
const normalize=(value)=>clean(value).toLocaleLowerCase("en-IN");
const category=(value)=>value==="Transport" ? "Travel" : value==="Activities" ? "Fun" : value;
const importedExpense=(groupId,e)=>expenseDoc(groupId,{
  ...e,shares:e.unverifiedShares ? [] : e.shares,category:category(e.category),
});

function naturalKey(title,members,expenses,baseCurrency="INR") {
  const names=new Map(members.map(m=>[m.sourceId,normalize(m.name)]));
  const receipts=expenses.map(e=>JSON.stringify([
    normalize(e.description),category(e.category),names.get(e.payerId),
    e.unknownCreatedAt ? null : domain(()=>new Date(e.createdAt).toISOString()),
    e.unknownCreatedAt ? null : e.date,
    e.splitMethod,e.basePaise,e.surchargePaise,e.totalPaise,e.rate,
    e.shares.map(s=>JSON.stringify([
      names.get(s.memberId),s.basePaise,s.extraPaise,s.amountPaise,s.weight,
    ])).sort(),
  ])).sort();
  return createHash("sha256")
    .update(JSON.stringify([normalize(title),[...names.values()].sort(),receipts,
      ...(baseCurrency==="INR" ? [] : [baseCurrency])])).digest("hex");
}

async function findImportedTrip(trip,sourceId,session,account) {
  const scope=groupScope(account);
  const sameId=await Group.exists({_id:trip.id,...scope}).session(session);
  if(sameId) return {id:sameId._id};
  if(account?.includeLegacy) {
    const legacyId=await Group.exists({_id:sourceId,ownerId:{$exists:false}}).session(session);
    if(legacyId) return {id:legacyId._id};
  }
  // Empty trips have no receipt history to distinguish them from other trips.
  if(!trip.expenses.length) return {};
  const natural=naturalKey(trip.title,trip.members.map(m=>({sourceId:m.id,name:m.name})),
    trip.expenses.map(e=>importedExpense(trip.id,e)),trip.baseCurrency);
  const importKey=account ? accountHash(account.ownerId,natural) : natural;
  const keys=account?.includeLegacy ? [importKey,natural] : [importKey];
  const sameKey=await Group.exists({importKey:{$in:keys},...scope}).session(session);
  if(sameKey) return {id:sameKey._id};

  // Check groups created before import keys were stored.
  const olderGroups=await Group.find({title:trip.title.trim(),importKey:{$exists:false},...scope})
    .collation({locale:"en",strength:2}).sort({isDeleted:1,_id:1}).select("_id title baseCurrency").session(session).lean();
  for(const group of olderGroups) {
    const members=await Member.find({groupId:group._id}).session(session).lean();
    const expenses=await Expense.find({groupId:group._id}).session(session).lean();
    if(naturalKey(group.title,members,expenses,group.baseCurrency)===natural) return {id:group._id};
  }
  return {importKey};
}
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
async function writeTrip(trip,session,audit,{importKey,ownerId}={}) {
  const groupId=trip.id;
  async function add(Model,collection,id,data) {
    const [doc]=await Model.create([data],{session});
    await audit(collection,id,"create",null,doc.toObject());
  }
  let group;
  try {
    [group]=await Group.create([{
      _id:groupId,title:trip.title,budgetPaise:trip.budget,baseCurrency:trip.baseCurrency,
      startDate:trip.startDate,durationDays:trip.durationDays,importKey,ownerId,
    }],{session});
  } catch(error) {
    // A concurrent import may win either unique key after our snapshot was taken.
    if(error.code===11000 && (error.keyPattern?.importKey || error.keyPattern?._id)) {
      error.addErrorLabel("TransientTransactionError");
    }
    throw error;
  }
  await audit("groups",groupId,"create",null,group.toObject());
  for(const [displayOrder,m] of trip.members.entries()) {
    await add(Member,"members",validId(m.id),{groupId,sourceId:m.id,name:m.name,displayOrder,isDeleted:Boolean(m.archived)});
  }
  for(const e of trip.expenses) {
    validId(e.id);
    await add(Expense,"expenses",e.id,importedExpense(groupId,e));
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
}
async function importTrips(req,res) {
  return mutate(req,res,null,async(session,audit)=>{
    const {trips,activeGroupId}=migrations(req.body);
    const account=req.account;
    let resolvedActiveId=activeGroupId;
    let imported=0;
    for(const source of trips) {
      const trip=account ? {...source,id:"account-"+accountHash(account.ownerId,source.id)} : source;
      const match=await findImportedTrip(trip,source.id,session,account);
      if(!match.id) {
        await writeTrip(trip,session,audit,{importKey:match.importKey,ownerId:account?.ownerId});
        imported++;
      }
      if(source.id===activeGroupId) resolvedActiveId=match.id ?? trip.id;
    }
    return {status:200,data:{imported,skipped:trips.length-imported,activeGroupId:resolvedActiveId}};
  });
}
module.exports={migrations,importTrips,writeTrip};

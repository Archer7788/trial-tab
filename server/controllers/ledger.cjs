"use strict";
const mongoose = require("mongoose");
const Ledger = require("../../dist/js/ledger.js");
const {Group,Member,Expense,Payment,Refund,Reversal} = require("../models/index.cjs");
const {groupScope}=require("../middleware/auth.cjs");
const fail = (status,message,code) => Object.assign(new Error(message),{status,code});
const absent = (what) => fail(404,what + " not found.");
const validId = (value) => {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) throw fail(400,"Use a valid record ID.");
  return value;
};
const domain = (fn) => {
  try { return fn(); } catch(error) { throw fail(400,error.message); }
};
async function readTrip(groupId,session,account) {
  const query = (q) => q.session(session || null).lean();
  const group = await query(Group.findOne({_id:groupId,isDeleted:false,...groupScope(account)}));
  if (!group) throw absent("Group");
  const members = await query(Member.find({groupId}).sort({displayOrder:1,_id:1}));
  const expenses = await query(Expense.find({groupId,isDeleted:false}).sort({createdAt:1,_id:1}));
  const payments = await query(Payment.find({groupId,isDeleted:false}));
  const refunds = await query(Refund.find({groupId}));
  const reversals = await query(Reversal.find({groupId}));
  return {
    version:1,id:groupId,title:group.title,budget:group.budgetPaise,
    startDate:group.startDate || null,durationDays:group.durationDays ?? null,
    members:members.map(x=>({id:x.sourceId,name:x.name,archived:x.isDeleted})),
    expenses:expenses.map(expenseView),
    payments:payments.map(x=>({id:x.sourceId,from:x.senderId,to:x.receiverId,amount:x.amountPaise,date:x.metadata?.time || x.date,
      due:x.metadata?.due,method:x.metadata?.method,notes:x.metadata?.notes})),
    refunds:refunds.map(x=>({id:x.sourceId,expenseId:x.expenseId,expenseDescription:x.expenseDescription,recipient:x.recipientId,
      amount:x.amountPaise,date:x.metadata?.time || x.date,notes:x.metadata?.notes,
      shares:x.shares.map(s=>({member:s.memberId,amount:s.amountPaise}))})),
    reversals:reversals.map(x=>({id:x.sourceId,kind:x.kind,transactionId:x.transactionId,date:x.metadata?.time || x.date})),
  };
}
const expenseView = (x) => ({
  id:x.sourceId, description:x.description, category:x.category, payer:x.payerId, type:x.splitMethod,
  base:x.basePaise, rate:x.rate, surcharge:x.surchargePaise, total:x.totalPaise, date:x.date,
  createdAt:x.unknownCreatedAt ? null : x.createdAt?.toISOString(), unverifiedShares:x.unverifiedShares,
  shares:x.shares.map(s=>({member:s.memberId,base:s.basePaise,extra:s.extraPaise,amount:s.amountPaise,...(s.weight === undefined ? {} : {weight:s.weight})})),
});
const expenseDoc = (groupId,x) => ({
  groupId,sourceId:x.id,description:x.description,category:x.category,payerId:x.payer,
  participantIds:x.shares.map(s=>s.member),splitMethod:x.type,basePaise:x.base,rate:x.rate,
  surchargePaise:x.surcharge,totalPaise:x.total,unverifiedShares:Boolean(x.unverifiedShares),
  date:x.date || x.createdAt?.slice(0,10) || new Date().toISOString().slice(0,10),
  ...(x.createdAt ? {createdAt:x.createdAt} : {}),
  unknownCreatedAt:!x.createdAt,
  shares:x.shares.map(s=>({memberId:s.member,basePaise:s.base,extraPaise:s.extra,amountPaise:s.amount,weight:s.weight})),
});
const rupees = (paise) => (paise / 100).toFixed(2);
const {execute:mutate}=require("../middleware/mutations.cjs");
function ready(req,_res,next) {
  next(mongoose.connection.readyState === 1 ? undefined : fail(500,"Database unavailable."));
}
async function listExpenses(req,res) {
  const groupId=validId(req.query.groupId);
  if (!await Group.exists({_id:groupId,isDeleted:false,...groupScope(req.account)})) throw absent("Group");
  const rows=await Expense.find({groupId,isDeleted:false}).sort({createdAt:-1}).lean();
  res.json({success:true,data:rows.map(expenseView)});
}
async function getExpense(req,res) {
  const groupId=validId(req.query.groupId);
  const row=await Expense.findOne({groupId,sourceId:validId(req.params.id),isDeleted:false}).lean();
  if (!row || !await Group.exists({_id:groupId,isDeleted:false,...groupScope(req.account)})) throw absent("Expense");
  res.json({success:true,data:expenseView(row)});
}
function expenseInput(body,current) {
  const old = current && {
    description:current.description, category:current.category, payer:current.payer, type:current.type,
    amount:rupees(current.base),rate:rupees(current.rate),
    custom:Object.fromEntries(current.shares.map(s=>[s.member,rupees(current.type === "Percentage" ? (s.weight ?? 0) : s.base)])),
  };
  const fields = ["description","category","payer","type","amount","rate","custom","participantIds"];
  const out={...old,...Object.fromEntries(fields.filter(k=>Object.hasOwn(body,k)).map(k=>[k,body[k]]))};
  if(out.category==="Transport") out.category="Travel";
  if(out.category==="Activities") out.category="Fun";
  return out;
}
async function saveExpense(req,res) {
  let groupId,id;
  const validate=()=>{
    groupId=validId(req.body?.groupId ?? req.query.groupId);
    id=req.params.id ? validId(req.params.id) : null;
    return groupId;
  };
  return mutate(req,res,validate,async(session,audit)=>{
    const trip=await readTrip(groupId,session,req.account);
    const current=id ? trip.expenses.find(e=>e.id===id) : null;
    if (id && !current) throw absent("Expense");
    const e=domain(()=>Ledger.saveExpense(trip,expenseInput(req.body ?? {},current),id));
    if (current?.date) e.date=current.date;
    const payload=expenseDoc(groupId,e);
    const row = current
      ? await Expense.findOne({groupId,sourceId:id,isDeleted:false}).session(session)
      : new Expense(payload);
    const previous=current ? row.toObject() : null;
    if (current) row.set(payload);
    await row.save({session});
    await audit("expenses",row.sourceId,current ? "update" : "create",previous,row.toObject());
    return {status:current ? 200 : 201,data:expenseView(row)};
  });
}
async function deleteExpense(req,res) {
  const id=validId(req.params.id),groupId=validId(req.query.groupId);
  return mutate(req,res,groupId,async(session,audit)=>{
    const trip=await readTrip(groupId,session,req.account);
    if (!trip.expenses.some(e=>e.id===id)) throw absent("Expense");
    domain(()=>Ledger.deleteExpense(trip,id));
    const row=await Expense.findOne({groupId,sourceId:id,isDeleted:false}).session(session);
    const previous=row.toObject();
    row.isDeleted=true;
    await row.save({session});
    await audit("expenses",id,"delete",previous,row.toObject());
    return {status:200,data:{id,isDeleted:true}};
  });
}
async function addMember(req,res) {
  return mutate(req,res,()=>validId(req.params.id),async(session,audit,groupId)=>{
    const trip=await readTrip(groupId,session,req.account);
    const name=Ledger.clean(req.body?.name);
    if(trip.members.some(m=>m.name.toLocaleLowerCase("en-IN")===name.toLocaleLowerCase("en-IN"))) throw fail(409,"This member is already on the trip.","DUPLICATE");
    const member=domain(()=>Ledger.addMember(trip,name));
    const row=new Member({groupId,sourceId:member.id,name:member.name,displayOrder:trip.members.length-1});
    await row.save({session});
    await audit("members",row.sourceId,"create",null,row.toObject());
    return {status:201,data:member};
  });
}
module.exports={fail,absent,validId,domain,readTrip,expenseDoc,expenseInput,mutate,ready,listExpenses,getExpense,saveExpense,deleteExpense,addMember};

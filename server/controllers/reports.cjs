"use strict";
const Ledger=require("../../dist/js/ledger.js");
const Insights=require("../../dist/js/insights.js");
const Radar=require("../../dist/js/radar.js");
const {Group,Expense}=require("../models/index.cjs");
const {validId,absent,fail,readTrip}=require("./ledger.cjs");
const {viewScope}=require("../middleware/trip-access.cjs");
const normalizedCategory={$switch:{branches:[
  {case:{$eq:["$category","Transport"]},then:"Travel"},
  {case:{$eq:["$category","Activities"]},then:"Fun"},
],default:"$category"}};
function reportPipeline(groupId) {
  return [
    {$match:{groupId,isDeleted:false}},
    {$facet:{
      paidByMember:[
        {$group:{_id:"$payerId",totalPaise:{$sum:"$totalPaise"},count:{$sum:1},averagePaise:{$avg:"$totalPaise"}}},
        {$lookup:{from:"members",let:{payer:"$_id"},pipeline:[
          {$match:{$expr:{$and:[{$eq:["$sourceId","$$payer"]},{$eq:["$groupId",groupId]}]}}},
          {$project:{name:1,displayOrder:1}},
        ],as:"member"}},
        {$set:{member:{$first:"$member"}}},{$sort:{"member.displayOrder":1}},{$project:{_id:0,memberId:"$_id",member:"$member.name",totalPaise:1,count:1,averagePaise:1}},
      ],
      byCategory:[
        {$group:{_id:normalizedCategory,totalPaise:{$sum:"$totalPaise"},count:{$sum:1},averagePaise:{$avg:"$totalPaise"}}},
        {$sort:{_id:1}},{$project:{_id:0,category:"$_id",totalPaise:1,count:1,averagePaise:1}},
      ],
      totals:[{$group:{_id:null,totalPaise:{$sum:"$totalPaise"},count:{$sum:1},averagePaise:{$avg:"$totalPaise"}}},{$project:{_id:0,totalPaise:1,count:1,averagePaise:1}}],
    }},
  ];
}
function positiveIntParam(raw, label) {
  if (raw === undefined || raw === "") return undefined;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 365) throw fail(400, label + " must be a whole number between 1 and 365.");
  return n;
}
async function expenses(req,res) {
  const groupId=validId(req.query.groupId);
  if(!await Group.exists({_id:groupId,isDeleted:false,...await viewScope(req.account)})) throw absent("Group");
  const [results]=await Expense.aggregate(reportPipeline(groupId));
  res.json({success:true,data:{...results,totals:results.totals[0] || {totalPaise:0,count:0,averagePaise:0}}});
}
async function financialHealth(req,res) {
  const groupId=validId(req.query.groupId);
  const elapsedDays=positiveIntParam(req.query.elapsedDays, "Elapsed days");
  const totalDays=positiveIntParam(req.query.totalDays, "Total trip days");
  const {trip,agg}=await Group.db.transaction(async session=>{
    const trip=await readTrip(groupId,session,req.account);
    const agg=await Expense.aggregate(reportPipeline(groupId)).session(session);
    return {trip,agg};
  });
  const summary=Ledger.summary(trip);
  const analysis=Radar.analyze(trip, {
    ledger:Ledger,
    insights:Insights,
    summary,
    elapsedDays,
    totalDays,
  });
  const aggregatedTotals=agg[0]?.totals?.[0] || {totalPaise:0,count:0,averagePaise:0};
  res.json({
    success:true,
    data:{
      groupId,
      title:trip.title,
      baseCurrency:trip.baseCurrency,
      ...analysis,
      aggregated:{
        totals:aggregatedTotals,
        paidByMember:agg[0]?.paidByMember || [],
        byCategory:agg[0]?.byCategory || [],
      },
    },
  });
}
module.exports={reportPipeline,expenses,financialHealth};

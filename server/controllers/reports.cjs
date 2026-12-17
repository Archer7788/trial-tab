"use strict";
const {Group,Expense}=require("../models/index.cjs");
const {validId,absent}=require("./ledger.cjs");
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
async function expenses(req,res) {
  const groupId=validId(req.query.groupId);
  if(!await Group.exists({_id:groupId,isDeleted:false,...await viewScope(req.account)})) throw absent("Group");
  const [results]=await Expense.aggregate(reportPipeline(groupId));
  res.json({success:true,data:{...results,totals:results.totals[0] || {totalPaise:0,count:0,averagePaise:0}}});
}
module.exports={reportPipeline,expenses};

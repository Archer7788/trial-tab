"use strict";
const {Group,Member,Expense,Payment,Evidence}=require("../models/index.cjs");
const {mutate,validId,absent,fail}=require("./ledger.cjs");
const {ownsTrip,viewScope}=require("../middleware/trip-access.cjs");

const png=Buffer.from("89504e470d0a1a0a","hex");
function imageType(bytes) {
  if(!Buffer.isBuffer(bytes) || bytes.length<16 || bytes.length>2*1024*1024) throw fail(400,"Choose a PNG, JPEG or WebP file up to 2 MB.");
  if(bytes.subarray(0,8).equals(png) && bytes.toString("ascii",12,16)==="IHDR") return "image/png";
  if(bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff &&
     bytes[bytes.length-2]===0xff && bytes[bytes.length-1]===0xd9) return "image/jpeg";
  if(bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP" &&
     bytes.readUInt32LE(4)===bytes.length-8) return "image/webp";
  throw fail(400,"Choose a PNG, JPEG or WebP file up to 2 MB.");
}

function selection({id,kind,recordId}) {
  if(kind!=="expense" && kind!=="payment") throw absent("Screenshot");
  return {groupId:validId(id),kind,recordId:validId(recordId)};
}

async function transactionFor(key,session=null) {
  const Model=key.kind==="expense" ? Expense : Payment;
  const row=await Model.findOne({groupId:key.groupId,sourceId:key.recordId,isDeleted:false}).session(session).lean();
  if(!row) throw absent("Transaction");
  return row;
}

async function get(req,res) {
  const key=selection(req.params);
  if(!await Group.exists({_id:key.groupId,isDeleted:false,...await viewScope(req.account)})) throw absent("Trip");
  await transactionFor(key);
  const proof=await Evidence.findOne(key).select("+bytes");
  if(!proof) throw absent("Screenshot");
  res.set({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"})
    .type(proof.contentType).send(proof.bytes);
}

async function put(req,res) {
  const key=selection(req.params), contentType=imageType(req.body);
  return mutate(req,res,key.groupId,async(session,audit,_id,group)=>{
    const transaction=await transactionFor(key,session);
    if(!ownsTrip(group,req.account)) {
      const sourceId=key.kind==="expense" ? transaction.payerId : transaction.senderId;
      const member=await Member.exists({groupId:key.groupId,sourceId,accountEmail:req.account.email,isDeleted:false}).session(session);
      if(!member) throw fail(403,"Only the payer or trip owner can upload this screenshot.");
    }
    await Evidence.findOneAndUpdate(key,{$set:{contentType,bytes:req.body}},{session,upsert:true,runValidators:true});
    await audit("evidence",key.recordId,"upload",null,{...key,contentType});
    return {status:200,data:{hasProof:true}};
  },{memberAccess:true});
}

module.exports={get,put,imageType};

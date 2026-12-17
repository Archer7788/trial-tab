"use strict";
const mongoose=require("mongoose");
const {createHash}=require("node:crypto");
const {Group,AuditLog,IdempotencyKey}=require("../models/index.cjs");
const fail=(status,message,code)=>Object.assign(new Error(message),{status,code});
const canonical = (x) => x && typeof x==="object" ?
  (Array.isArray(x) ? "["+x.map(canonical).join(",")+"]" :
    "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}") : JSON.stringify(x);
const fingerprint = (body) => createHash("sha256").update(canonical(body ?? null)).digest("hex");
async function execute(req, res, groupId, operation) {
  const key=req.method==="POST" ? req.get("Idempotency-Key") : undefined;
  if(key !== undefined && !/^[\x21-\x7e]{1,160}$/.test(key)) throw fail(400,"Invalid Idempotency-Key.");
  const route=req.path, signature=fingerprint([req.body ?? null,req.query]);
  function replay(doc) {
    if(doc.route!==route || doc.fingerprint!==signature) throw fail(409,"That key was already used for a different request.","DUPLICATE");
    return {status:doc.status,data:doc.response};
  }
  let result;
  try {
    result=await mongoose.connection.transaction(async session=>{
      if(key) {
        const doc=await IdempotencyKey.findOne({key}).session(session).lean();
        if(doc) return replay(doc);
      }
      if(groupId) {
        const group=await Group.findOneAndUpdate({_id:groupId,isDeleted:false},{$inc:{version:1}},{session,new:true});
        if(!group) throw fail(404,"Group not found.");
      }
      const audit=async(collection,recordId,action,oldValue,newValue)=>{
        await AuditLog.create([{collection,recordId,action,oldValue,newValue}],{session});
      };
      const out=await operation(session,audit);
      if(key) await IdempotencyKey.create([{key,route,fingerprint:signature,status:out.status,response:out.data}],{session});
      return out;
    });
  } catch(error) {
    if(error.code!==11000) throw error;
    const doc=key && await IdempotencyKey.findOne({key}).lean();
    if(!doc) throw fail(409,"That record already exists.","DUPLICATE");
    result=replay(doc);
  }
  res.status(result.status).json({success:true,data:result.data});
}
module.exports={execute,fingerprint};

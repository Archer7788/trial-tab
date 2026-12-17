"use strict";
const mongoose=require("mongoose");
const {createHash}=require("node:crypto");
const {Group,AuditLog,IdempotencyKey}=require("../models/index.cjs");
const {errorResponse}=require("./errors.cjs");
const {groupScope,accountHash}=require("./auth.cjs");
const {viewScope}=require("./trip-access.cjs");
const fail=(status,message,code)=>Object.assign(new Error(message),{status,code});
const canonical = (x) => x && typeof x==="object" ?
  (Array.isArray(x) ? "["+x.map(canonical).join(",")+"]" :
    "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}") : JSON.stringify(x);
const fingerprint = (body) => createHash("sha256").update(canonical(body ?? null)).digest("hex");
async function execute(req, res, groupId, operation, {memberAccess=false}={}) {
  const header=req.method==="POST" ? req.get("Idempotency-Key") : undefined;
  if(header !== undefined && !/^[\x21-\x7e]{1,160}$/.test(header)) throw fail(400,"Invalid Idempotency-Key.");
  const key=header && req.account ? "account "+accountHash(req.account.ownerId,header) : header;
  const route=req.path, signature=fingerprint([req.body ?? null,req.query]);
  function replay(doc) {
    if(doc.route!==route || doc.fingerprint!==signature) throw fail(409,"That key was already used for a different request.","DUPLICATE");
    const body=doc.status>=400 ? doc.response : {success:true,data:doc.response};
    return {status:doc.status,body};
  }
  const record=(status,response)=>({key,route,fingerprint:signature,status,response});
  let result;
  try {
    result=await mongoose.connection.transaction(async session=>{
      if(key) {
        const doc=await IdempotencyKey.findOne({key}).session(session).lean();
        if(doc) return doc;
      }
      const id=typeof groupId==="function" ? groupId() : groupId;
      let group;
      if(id) {
        const scope=memberAccess ? await viewScope(req.account,session) : groupScope(req.account);
        group=await Group.findOneAndUpdate(
          {_id:id,isDeleted:false,...scope},{$inc:{version:1}},{session,new:true},
        );
        if(!group) throw fail(404,"Group not found.");
      }
      const audit=async(collection,recordId,action,oldValue,newValue)=>{
        await AuditLog.create([{collection,recordId,action,oldValue,newValue}],{session});
      };
      const out=await operation(session,audit,id,group);
      const doc=record(out.status,out.data);
      if(key) await IdempotencyKey.create([doc],{session});
      return doc;
    });
  } catch(error) {
    const failure=error.code===11000 ? fail(409,"That record already exists.","DUPLICATE") : error;
    if(!key) throw failure;
    const {status,body}=errorResponse(failure);
    if(status===500) console.error(req.method,status,body.error.code);
    // The failed transaction has rolled back. Only its response may now be saved.
    try {
      result=await IdempotencyKey.findOneAndUpdate(
        {key},{$setOnInsert:record(status,body)},{upsert:true,new:true},
      ).lean();
    } catch(saveError) {
      if(saveError.code!==11000) throw saveError;
      result=await IdempotencyKey.findOne({key}).lean();
      if(!result) throw saveError;
    }
  }
  const {status,body}=replay(result);
  res.status(status).json(body);
}
module.exports={execute,fingerprint};

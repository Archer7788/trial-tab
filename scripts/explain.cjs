"use strict";
const mongoose=require("mongoose");
const {Expense}=require("../server/models/index.cjs");
async function main(){
  const {MONGODB_URI,MONGODB_DB}=process.env;
  if(!MONGODB_URI || !MONGODB_DB) throw Error("Configure the DB in .env");
  await mongoose.connect(MONGODB_URI,{dbName:MONGODB_DB,serverSelectionTimeoutMS:5000});
  await Expense.init();
  const groupId=process.argv[2] || "munnar";
  const q=()=>Expense.find({groupId,isDeleted:false}).sort({createdAt:-1});
  for(const [mode,hint] of [["without index",{$natural:1}],["with index",{groupId:1,createdAt:-1}]]){
    const x=(await q().hint(hint).explain("executionStats")).executionStats;
    console.log(mode, {returned:x.nReturned,documentsExamined:x.totalDocsExamined,keysExamined:x.totalKeysExamined,milliseconds:x.executionTimeMillis});
  }
}
main().catch(()=>{console.error("Could not explain the query.");process.exitCode=1;}).finally(()=>mongoose.disconnect());

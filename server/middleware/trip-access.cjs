"use strict";
const {Member}=require("../models/index.cjs");
const {groupScope}=require("./auth.cjs");

function ownsTrip(group,account) {
  return group.ownerId ? group.ownerId===account?.ownerId : !account || account.includeLegacy;
}

async function viewScope(account,session=null) {
  const owned=groupScope(account);
  if(!account?.email) return owned;
  const groups=await Member.distinct("groupId",{accountEmail:account.email,isDeleted:false}).session(session);
  return {$or:[owned,{_id:{$in:groups}}]};
}

module.exports={ownsTrip,viewScope};

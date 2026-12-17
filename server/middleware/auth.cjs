"use strict";
const {createClient}=require("@supabase/supabase-js");
const {createHash}=require("node:crypto");

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const invalidConfig=()=>Object.assign(new Error("Invalid Supabase Auth configuration."),{code:"INVALID_SUPABASE_CONFIG"});

function createAuth(env=process.env) {
  const url=env.SUPABASE_URL?.trim();
  const publishableKey=env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const legacyOwner=env.TRAILTAB_LEGACY_OWNER_ID?.trim().toLowerCase();
  if(!url && !publishableKey && !legacyOwner) return null;
  // Only a browser-safe key can be exposed by the public config endpoint.
  if(!url || !/^sb_publishable_[\w-]+$/.test(publishableKey ?? "") ||
     (legacyOwner && !uuid.test(legacyOwner))) {
    throw invalidConfig();
  }
  let project;
  try { project=new URL(url); } catch { throw invalidConfig(); }
  const local=["localhost","127.0.0.1"].includes(project.hostname);
  if((project.protocol!=="https:" && !(local && project.protocol==="http:")) ||
     project.username || project.password || project.pathname!=="/" || project.search || project.hash) {
    throw invalidConfig();
  }
  const client=createClient(project.origin,publishableKey,{
    auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},
  });
  async function requireUser(req,res,next) {
    res.set("Cache-Control","no-store");
    const token=/^Bearer (\S+)$/i.exec(req.get("Authorization") ?? "")?.[1];
    if(token) {
      const {data,error}=await client.auth.getUser(token);
      const user=data?.user;
      if(!error && uuid.test(user?.id ?? "") && !user.is_anonymous &&
         user.identities?.some(identity=>identity.provider==="google")) {
        const ownerId=user.id.toLowerCase();
        const google=user.identities.find(identity=>identity.provider==="google");
        const email=google.identity_data?.email_verified===true && typeof google.identity_data.email==="string"
          ? google.identity_data.email.trim().toLowerCase() : undefined;
        req.account={ownerId,includeLegacy:ownerId===legacyOwner,email};
        return next();
      }
      if(error && (error.name==="AuthRetryableFetchError" || error.status>=500 || error.status===429)) {
        return res.status(503).json({success:false,error:{
          code:"AUTH_UNAVAILABLE",message:"Sign-in verification is temporarily unavailable.",
        }});
      }
    }
    res.status(401).json({success:false,error:{
      code:"SIGN_IN_REQUIRED",message:"Sign in with Google to continue.",
    }});
  }
  return {publicConfig:{url:project.origin,publishableKey},requireUser};
}

const legacyGroup={ownerId:{$exists:false}};
function groupScope(account) {
  if(!account) return legacyGroup;
  const owned={ownerId:account.ownerId};
  return account.includeLegacy ? {$or:[owned,legacyGroup]} : owned;
}

function accountHash(ownerId,value) {
  return createHash("sha256").update(JSON.stringify([ownerId,value])).digest("hex");
}
module.exports={createAuth,groupScope,accountHash};

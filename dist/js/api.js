"use strict";
const TrailAPI=(()=>{
  const root="/api/v1";
  async function send(path,method,body,contentType) {
    const headers=contentType ? {"Content-Type":contentType} : {};
    if(method==="POST") headers["Idempotency-Key"]=crypto.randomUUID();
    const token=await TrailAuth.accessToken();
    if(token) headers.Authorization="Bearer "+token;
    return fetch(root+path,{method,headers,body,cache:"no-store"});
  }
  async function result(res) {
    const data=await res.json();
    if(!res.ok || !data.success) throw Error(data.error?.message || "TrailTab request failed.");
    return data.data;
  }
  async function request(path,method="GET",body) {
    return result(await send(path,method,JSON.stringify(body),body===undefined ? undefined : "application/json"));
  }
  function evidencePath(id,kind,recordId) {
    return group(id)+"/evidence/"+esc(kind)+"/"+esc(recordId);
  }
  async function readProof(id,kind,recordId) {
    const res=await send(evidencePath(id,kind,recordId),"GET");
    if(!res.ok) await result(res);
    return res.blob();
  }
  async function uploadProof(id,kind,recordId,file) {
    return result(await send(evidencePath(id,kind,recordId),"PUT",file,"application/octet-stream"));
  }
  async function mode(){
    try {
      const data=await request("/health");
      return data.mongodb==="connected" ? "online" : "offline";
    } catch {return "static";}
  }
  const esc=encodeURIComponent;
  const url=(groupId,path="/expenses")=>path+"?groupId="+esc(groupId);
  const group=(id)=>"/groups/"+esc(id);
  const money=TrailCurrency.decimalText;
  async function apply(before,after,sample){
    const added=after.trips.find(t=>!before.trips.some(o=>o.id===t.id));
    if(added) return (await request("/groups","POST",{title:added.title,baseCurrency:added.baseCurrency,sample})).id;
    const id=after.activeTripId;
    const a=after.trips.find(t=>t.id===id),b=before.trips.find(t=>t.id===id);
    if(before.activeTripId!==id) return id;
    if(a.budget!==b.budget || a.startDate!==b.startDate || a.durationDays!==b.durationDays) {
      const patch={};
      if(a.budget!==b.budget) patch.budget=a.budget;
      if(a.startDate!==b.startDate) patch.startDate=a.startDate ?? null;
      if(a.durationDays!==b.durationDays) patch.durationDays=a.durationDays ?? null;
      await request(group(id),"PATCH",patch);
    }
    for(const m of a.members){
      const prior=b.members.find(x=>x.id===m.id);
      if(!prior) await request(group(id)+"/members","POST",{name:m.name});
      else if(prior.archived!==m.archived) await request(group(id)+"/members/"+esc(m.id),"PATCH",{archived:m.archived});
    }
    for (const e of a.expenses) {
      const prior=b.expenses.find(x=>x.id===e.id);
      if(prior && JSON.stringify(prior)===JSON.stringify(e)) continue;
      const body={groupId:id,description:e.description,payer:e.payer,category:e.category,
        type:e.type,amount:money(e.base),rate:money(e.rate),participantIds:e.shares.map(s=>s.member),
        custom:Object.fromEntries(e.shares.map(s=>[s.member,money(e.type==="Percentage" ? s.weight : s.base)]))};
      if(e.fxInput) body.foreign=e.fxInput;
      await request(prior ? url(id,"/expenses/"+esc(e.id)) : "/expenses",prior?"PATCH":"POST",body);
    }
    for(const e of b.expenses) if(!a.expenses.some(x=>x.id===e.id)) await request(url(id,"/expenses/"+esc(e.id)),"DELETE");
    for(const p of a.payments) if(!b.payments.some(x=>x.id===p.id)) await request("/payments","POST",{
      groupId:id,from:p.from,to:p.to,amount:money(p.amount),date:p.date,method:p.method,notes:p.notes});
    for(const f of a.refunds) if(!b.refunds.some(x=>x.id===f.id)) await request("/refunds","POST",{...f,groupId:id});
    for(const r of a.reversals) if(!b.reversals.some(x=>x.id===r.id)) await request("/reversals","POST",{
      groupId:id,kind:r.kind,id:r.transactionId});
    return id;
  }
  return {request,mode,group,apply,readProof,uploadProof};
})();

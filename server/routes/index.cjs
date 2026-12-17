"use strict";
const express = require("express");
const health = require("../controllers/health.cjs");
const ledger = require("../controllers/ledger.cjs");
const payments=require("../controllers/payments.cjs");
const {groupScope}=require("../middleware/auth.cjs");
module.exports = (databaseStatus,auth) => {
  const router = express.Router();
  router.get("/health", health(databaseStatus));
  router.get("/auth/config", (_req,res)=>res.set("Cache-Control","no-store").json({
    success:true,data:auth?.publicConfig ?? null,
  }));
  if(auth) router.use(auth.requireUser);
  const evidence=require("../controllers/evidence.cjs");
  router.put("/groups/:id/evidence/:kind/:recordId",ledger.ready,
    express.raw({type:"application/octet-stream",limit:"2mb",inflate:false}),evidence.put);
  router.use(express.json({limit:"512kb"}));
  router.get("/exchange-rate",require("../controllers/exchange.cjs").getQuote);
  router.get("/groups/:id/evidence/:kind/:recordId",ledger.ready,evidence.get);
  router.get("/expenses",ledger.ready,ledger.listExpenses);
  router.post("/expenses",ledger.ready,ledger.saveExpense);
  router.get("/expenses/:id",ledger.ready,ledger.getExpense);
  router.patch("/expenses/:id",ledger.ready,ledger.saveExpense);
  router.delete("/expenses/:id",ledger.ready,ledger.deleteExpense);
  router.post("/groups/:id/members",ledger.ready,ledger.addMember);
  router.post("/payments",ledger.ready,payments.addPayment);
  router.post("/groups/:id/payments/:payment/receive",ledger.ready,payments.receive);
  router.get("/groups/:id/settlement",ledger.ready,payments.settlement);
  const groups=require("../controllers/groups.cjs");
  router.get("/groups",ledger.ready,groups.list);
  router.get("/groups/:id",ledger.ready,groups.get);
  router.post("/groups",ledger.ready,groups.create);
  router.patch("/groups/:id",ledger.ready,groups.budget);
  router.patch("/groups/:id/members/:member",ledger.ready,groups.archive);
  router.put("/groups/:id/members/:member/account",ledger.ready,groups.linkAccount);
  const subscriptions=require("../controllers/subscriptions.cjs");
  router.put("/groups/:id/subscriptions/:expense",ledger.ready,subscriptions.configure);
  router.post("/groups/:id/subscriptions/:expense/bills",ledger.ready,subscriptions.record);
  router.post("/refunds",ledger.ready,groups.refund);
  router.post("/reversals",ledger.ready,groups.reverse);
  router.post("/import",ledger.ready,require("../controllers/import.cjs").importTrips);
  const reports=require("../controllers/reports.cjs");
  router.get("/reports/expenses",ledger.ready,reports.expenses);
  router.get("/reports/financial-health",ledger.ready,reports.financialHealth);
  router.get("/auditlogs",ledger.ready,async(req,res)=>{
    const {AuditLog,Group}=require("../models/index.cjs");
    const recordId=ledger.validId(req.query.recordId);
    const groupIds=await Group.distinct("_id",groupScope(req.account));
    const rows=await AuditLog.find({recordId,$or:[
      {collection:"groups",recordId:{$in:groupIds}},
      {"newValue.groupId":{$in:groupIds}},
      {"oldValue.groupId":{$in:groupIds}},
    ]}).sort({time:-1}).lean();
    res.json({success:true,data:rows});
  });
  return router;
};

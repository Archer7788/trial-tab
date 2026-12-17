"use strict";
const express = require("express");
const health = require("../controllers/health.cjs");
const ledger = require("../controllers/ledger.cjs");
const payments=require("../controllers/payments.cjs");
module.exports = (databaseStatus) => {
  const router = express.Router();
  router.get("/health", health(databaseStatus));
  router.get("/expenses",ledger.ready,ledger.listExpenses);
  router.post("/expenses",ledger.ready,ledger.saveExpense);
  router.get("/expenses/:id",ledger.ready,ledger.getExpense);
  router.patch("/expenses/:id",ledger.ready,ledger.saveExpense);
  router.delete("/expenses/:id",ledger.ready,ledger.deleteExpense);
  router.post("/groups/:id/members",ledger.ready,ledger.addMember);
  router.post("/payments",ledger.ready,payments.addPayment);
  router.get("/groups/:id/settlement",ledger.ready,payments.settlement);
  router.post("/import",ledger.ready,require("../controllers/import.cjs").importTrips);
  router.get("/auditlogs",ledger.ready,async(req,res)=>{
    const {AuditLog}=require("../models/index.cjs");
    const recordId=ledger.validId(req.query.recordId);
    const rows=await AuditLog.find({recordId}).sort({time:-1}).lean();
    res.json({success:true,data:rows});
  });
  return router;
};

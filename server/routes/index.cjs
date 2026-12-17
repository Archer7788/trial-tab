"use strict";
const express = require("express");
const health = require("../controllers/health.cjs");
const ledger = require("../controllers/ledger.cjs");
module.exports = (databaseStatus) => {
  const router = express.Router();
  router.get("/health", health(databaseStatus));
  router.get("/expenses",ledger.ready,ledger.listExpenses);
  router.post("/expenses",ledger.ready,ledger.saveExpense);
  router.get("/expenses/:id",ledger.ready,ledger.getExpense);
  router.patch("/expenses/:id",ledger.ready,ledger.saveExpense);
  router.delete("/expenses/:id",ledger.ready,ledger.deleteExpense);
  router.post("/groups/:id/members",ledger.ready,ledger.addMember);
  return router;
};

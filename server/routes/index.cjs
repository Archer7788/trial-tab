"use strict";
const express = require("express");
const health = require("../controllers/health.cjs");
module.exports = (databaseStatus) => {
  const router = express.Router();
  router.get("/health", health(databaseStatus));
  return router;
};

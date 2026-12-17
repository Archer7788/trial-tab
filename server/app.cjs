"use strict";
const path = require("node:path");
const express = require("express");
const api = require("./routes/index.cjs");
const {notFound,handleError} = require("./middleware/errors.cjs");

function createApp({databaseStatus = () => false} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use("/api/v1", express.json({limit:"512kb"}), api(databaseStatus), notFound);
  app.use(express.static(path.join(__dirname, "..", "dist")));
  app.use(notFound);
  app.use(handleError);
  return app;
}
module.exports = {createApp};

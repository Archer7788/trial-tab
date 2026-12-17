"use strict";
const path = require("node:path");
const express = require("express");
const api = require("./routes/index.cjs");
const {notFound,handleError} = require("./middleware/errors.cjs");
const {createAuth}=require("./middleware/auth.cjs");

function createApp({databaseStatus = () => false,auth=createAuth()} = {}) {
  const app = express();
  app.disable("x-powered-by");
  if(auth) {
    const sdk=path.join(path.dirname(require.resolve("@supabase/supabase-js/package.json")),"dist","umd","supabase.js");
    app.get("/vendor/supabase.js",(_req,res)=>res.sendFile(sdk));
    app.use((_req,res,next)=>{
      res.set({
        "Referrer-Policy":"no-referrer",
        "Content-Security-Policy":`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ${auth.publicConfig.url}; base-uri 'self'; frame-ancestors 'none'`,
      });
      next();
    });
  }
  app.use("/api/v1", express.json({limit:"512kb"}), api(databaseStatus,auth), notFound);
  app.use(express.static(path.join(__dirname, "..", "dist")));
  app.use(notFound);
  app.use(handleError);
  return app;
}
module.exports = {createApp};

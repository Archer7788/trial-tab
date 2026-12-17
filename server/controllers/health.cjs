"use strict";
module.exports = (databaseStatus) => (_req,res) => {
  res.json({success:true,data:{service:"TrailTab",mongodb:databaseStatus() ? "connected" : "not_connected"}});
};

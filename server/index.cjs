"use strict";
const dns = require("node:dns");
const mongoose = require("mongoose");
const {createApp} = require("./app.cjs");

async function start() {
  const app = createApp({databaseStatus: () => mongoose.connection.readyState === 1});
  const uri = process.env.MONGODB_URI;
  if (uri) {
    if (uri.startsWith("mongodb+srv://") && dns.getServers().every(s => s === "127.0.0.1" || s === "::1")) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
    }
    await mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || "trailtab_dev",
      serverSelectionTimeoutMS: 5000,
    });
    const models = require("./models/index.cjs");
    await Promise.all(Object.values(models).map(model => model.init()));
  }
  const port = Number(process.env.PORT || 8000);
  const server = app.listen(port, "127.0.0.1", (error) => {
    if (error) return;
    console.log("TrailTab listening on http://localhost:" + server.address().port);
  });
  server.on("error", async (error) => {
    console.error("TrailTab could not start:", error.code || error.name);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}
start().catch((error) => {
  console.error("TrailTab startup failed:", error.code || error.name);
  process.exitCode = 1;
});

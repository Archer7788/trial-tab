"use strict";
const mongoose = require("mongoose");
const {createApp} = require("./app.cjs");

async function start() {
  const app = createApp({databaseStatus: () => mongoose.connection.readyState === 1});
  const uri = process.env.MONGODB_URI;
  if (uri) {
    await mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || "trailtab_dev",
      serverSelectionTimeoutMS: 5000,
    });
    const models = require("./models/index.cjs");
    await Promise.all(Object.values(models).map(model => model.init()));
  }
  const port = Number(process.env.PORT || 8000);
  const server = app.listen(port, "127.0.0.1", () => {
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

import { createServer } from "node:http";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { connectDb, disconnectDb } from "./config/db.js";
import routes from "./routes/index.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { initSockets } from "./sockets/index.js";
import { flushAll } from "./services/editor.service.js";
import { expireStale } from "./services/interview.service.js";
import { startLanguageRefresh, stopLanguageRefresh } from "./services/languages.service.js";

async function main() {
  await connectDb();
  await startLanguageRefresh();

  const app = express();
  app.get("/", (_req, res) => {
  res.json({
    message: "CodeRoom API is running!",
    status: "healthy",
    environment: env.NODE_ENV
  });
});

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString()
  });
});

  if (env.isProduction) app.set("trust proxy", 1); // correct client IPs behind Render's proxy
  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        // Same-origin / server-to-server requests have no Origin header.
        if (!origin || env.clientOrigins.includes(origin.replace(/\/$/, ""))) return cb(null, true);
        cb(new Error("Origin not allowed by CORS"));
      },
    })
  );
  app.use(express.json({ limit: "256kb" }));
  app.use("/api", routes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  const server = createServer(app);
  const io = initSockets(server);

  server.listen(env.PORT, () => {
    console.log(`[server] CodeRoom API on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    console.log(`[server] execution: ${env.executionConfigured ? "configured" : "NOT configured"}, video: ${env.livekitConfigured ? "configured" : "NOT configured"}`);
  });

  const sweep = () => void expireStale().catch((e) => console.error("[expiry] sweep failed:", e.message));
  sweep();
  const timer = setInterval(sweep, 60_000);
  timer.unref();

  let closing = false;
  const shutdown = async (signal: string) => {
    if (closing) return;
    closing = true;
    console.log(`[server] ${signal} received, shutting down`);
    setTimeout(() => process.exit(1), 10_000).unref();
    clearInterval(timer);
    stopLanguageRefresh();
    await flushAll(); // persist any unsaved editor state first
    await io.close();
    server.closeIdleConnections();
    await disconnectDb();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("[server] failed to start:", err);
  process.exit(1);
});

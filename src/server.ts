import { app } from "./app";
import { env } from "./config/env";
import { pool } from "./config/db";
const server = app.listen(env.PORT, () =>
  console.log("EventHive listening on port", env.PORT),
);
function shutdown() {
  server.close(() => void pool.end());
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

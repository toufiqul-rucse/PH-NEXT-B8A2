import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import "dotenv/config";
test("EventHive HTTP contract on isolated PostgreSQL schema", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL);
  const schema = "test_" + randomUUID().replaceAll("-", "");
  url.searchParams.set("options", "-c search_path=" + schema);
  process.env.DATABASE_URL = url.href;
  process.env.JWT_SECRET = randomUUID();
  process.env.JWT_EXPIRES_IN = "7d";
  const { pool } = await import("../dist/config/db.js");
  t.after(async () => {
    try {
      await pool.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    } finally {
      await pool.end();
    }
  });
  await pool.query("CREATE SCHEMA " + schema);
  await import("../scripts/init.mjs");
  const { app } = await import("../dist/app.js");
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  async function call(method, path, status, token, body) {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/v1/" + path,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: token } : {}),
        },
        body: JSON.stringify(body),
      },
    );
    const result = await r.json();
    if (status === null) return r.status;
    assert.equal(
      r.status,
      status,
      method + " " + path + " " + JSON.stringify(result),
    );
    assert.equal(result.success, status < 400);
    assert.ok(result.message);
    if (status === 500)
      assert.deepEqual(result, {
        success: false,
        message: "Internal Server Error",
      });
    if (status < 400)
      assert.deepEqual(Object.keys(result).sort(), [
        "data",
        "message",
        "success",
      ]);
    return result.data;
  }
  async function register(name, role) {
    const body = {
      name,
      email: name + "@example.org",
      password: "password123",
      role,
    };
    const u = await call("POST", "auth/signup", 201, null, body);
    assert.equal(u.role, role ?? "attendee");
    assert.ok(!("password" in u));
    await call("POST", "auth/signup", 409, null, body);
    const credentials = { email: body.email, password: body.password };
    await call("POST", "auth/login", 401, null, {
      ...credentials,
      password: "wrong",
    });
    const login = await call("POST", "auth/login", 200, null, credentials);
    assert.deepEqual(login.user, {
      id: u.id,
      name,
      email: u.email,
      role: u.role,
    });
    return login.token;
  }
  const owner = await register("owner", "organizer"),
    other = await register("guest", "organizer"),
    buyer = "Bearer " + (await register("buyer"));
  const data = {
    title: "TypeScript",
    description: "Deep dive",
    category: "tech",
    date: "2099-01-01T00:00:00.000Z",
    location: "Dhaka",
    price: 12.35,
    total_seats: 2,
  };
  await t.test("authorization and validation", async () => {
    for (const token of [
      null,
      "invalid",
      "Bearer broken",
      jwt.sign({ id: 1, role: "organizer" }, process.env.JWT_SECRET, {
        expiresIn: -1,
      }),
    ])
      await call("GET", "bookings", 401, token);
    await call("POST", "events", 403, buyer, data);
    await call("POST", "events", 400, owner, { ...data, price: -1 });
    await call("GET", "events/1abc", 400);
    await call("DELETE", "events/42", 404, buyer);
    await call("PATCH", "bookings/42/cancel", 404, buyer);
    await call("POST", "bookings", 404, buyer, {
      event_id: 42,
      tickets_booked: 1,
    });
  });
  const e = await call("POST", "events", 201, owner, data);
  const path = "events/" + e.id;
  const order = { event_id: e.id, tickets_booked: 2 };
  await t.test("public search, detail and ownership", async () => {
    assert.equal(e.available_seats, 2);
    assert.equal((await call("GET", path, 200)).organizer.name, "owner");
    for (const s of ["dIvE", "script"])
      assert.deepEqual(await call("GET", "events?search=" + s, 200), [e]);
    assert.deepEqual(await call("GET", "events?search=missing", 200), []);
    await call("PATCH", path, 400, owner, {});
    await call("PATCH", path, 403, other, { price: 1 });
    await call("DELETE", path, 403, buyer);
    await call("POST", "bookings", 403, owner, order);
    await call("POST", "bookings", 400, buyer, { ...order, tickets_booked: 0 });
  });
  await t.test(
    "rollback on foreign key failure and safe error responses",
    async () => {
      const missing = jwt.sign(
        { id: 9999, role: "attendee" },
        process.env.JWT_SECRET,
      );
      await call("POST", "bookings", 500, missing, order);
      assert.equal((await call("GET", path, 200)).available_seats, 2);
      await assert.rejects(
        pool.query("UPDATE events SET available_seats=-1 WHERE id=$1", [e.id]),
        { code: "23514" },
      );
    },
  );
  const b = await call("POST", "bookings", 201, buyer, order);
  const cancel = "bookings/" + b.id + "/cancel";
  await t.test(
    "confirmed seats, price snapshots and cancellation rules",
    async () => {
      await assert.rejects(
        pool.query("DELETE FROM events WHERE id=$1", [e.id]),
        { code: "23514" },
      );
      assert.equal(b.total_price, "24.70");
      await call("POST", "bookings", 400, other, order);
      await call("DELETE", path, 400, owner);
      await call("PATCH", path, 400, owner, { total_seats: 1 });
      assert.equal(
        (await call("PATCH", path, 200, owner, { total_seats: 3, price: 20 }))
          .available_seats,
        1,
      );
      assert.deepEqual(await call("GET", "bookings", 200, other), []);
      const [history] = await call("GET", "bookings", 200, buyer);
      assert.equal(history.total_price, b.total_price);
      assert.deepEqual(history.event, {
        id: e.id,
        title: e.title,
        date: e.date,
        location: e.location,
      });
      await call("PATCH", cancel, 403, other);
      await call("PATCH", path, 200, owner, { date: "2000-01-01T00:00:00Z" });
      await call("PATCH", cancel, 400, buyer);
      await call("POST", "bookings", 400, other, {
        ...order,
        tickets_booked: 1,
      });
      await call("PATCH", path, 200, owner, { date: e.date });
    },
  );
  await t.test(
    "concurrent requests restore and sell seats only once",
    async () => {
      assert.deepEqual(
        (
          await Promise.all(
            [1, 2].map(() => call("PATCH", cancel, null, buyer)),
          )
        ).sort(),
        [200, 409],
      );
      assert.equal((await call("GET", path, 200)).available_seats, 3);
      assert.deepEqual(
        (
          await Promise.all(
            [1, 2].map(() => call("POST", "bookings", null, other, order)),
          )
        ).sort(),
        [201, 400],
      );
      const [ticket] = await call("GET", "bookings", 200, other);
      assert.equal(ticket.total_price, "40.00");
      await call("PATCH", "bookings/" + ticket.id + "/cancel", 200, other);
      assert.equal(await call("DELETE", path, 200, owner), null);
      await call("GET", path, 404);
      assert.deepEqual(await call("GET", "bookings", 200, buyer), []);
    },
  );
});

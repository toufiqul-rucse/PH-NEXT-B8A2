# EventHive

A community events and ticket booking API built with Express 5, strict TypeScript and PostgreSQL. Organizers manage their events. Anyone can search the catalog. Signed-in users can reserve tickets and cancel their own reservations.

[GitHub repository](https://github.com/toufiqul-rucse/PH-NEXT-B8A2) | [Render deployment](https://eventhive-api-3p69.onrender.com/) | [Live event list](https://eventhive-api-3p69.onrender.com/api/v1/events)

The interview video was not submitted.

## Local setup

Use Node.js 24 LTS (22 also supported), npm and PostgreSQL 14 or newer. Create an empty database named `eventhive` and give your database user permission to create tables and functions.

1. Run `npm ci`.
2. Copy `.env.example` to `.env` and supply the database connection and a private random JWT secret. Generate a secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Run `npm run db:init` to apply [the schema](db/schema.sql).
4. Run `npm run build`, then `npm start`. Visit [the event list](http://localhost:3000/api/v1/events).

```dotenv
DATABASE_URL=postgresql://postgres:password@localhost:5432/eventhive
JWT_SECRET=replace-with-a-random-secret
JWT_EXPIRES_IN=7d
PORT=3000
```

For integration tests, set `TEST_DATABASE_URL` in `.env` to a separate local PostgreSQL database with schema creation privileges. Run `npm test`. The tests compile the app, start a temporary HTTP server, create a unique schema and drop that schema after the run. They cover all ten routes, authorization, transaction rollback, seat limits, price changes and competing requests.

## API reference

Prefix every path below with `/api/v1`. Send JSON bodies with `Content-Type: application/json`. Protected requests accept either `Authorization: Bearer <token>` or `Authorization: <token>`. IDs and ticket counts are positive integers. Dates use ISO 8601 with a timezone. Returned monetary values are strings with two decimal places.

| Method and path | Access | Request | Success and data |
| --- | --- | --- | --- |
| POST /auth/signup | Public | name, email, password, optional role | 201 User registered successfully. Account with timestamps |
| POST /auth/login | Public | email, password | 200 Login successful. Token and user |
| POST /events | Organizer | All seven event fields below | 201 Event created successfully. Event |
| GET /events | Public | Optional ?search=tech | 200 Events retrieved successfully. Event array |
| GET /events/:id | Public | Path ID | 200 Event retrieved successfully. Event with organizer |
| PATCH /events/:id | Creating organizer | One or more event fields | 200 Event updated successfully. Event |
| DELETE /events/:id | Creating organizer | No body | 200 Event deleted successfully. null |
| POST /bookings | Signed in | event_id, tickets_booked | 201 Tickets booked successfully. Booking |
| GET /bookings | Signed in | No body | 200 Bookings retrieved successfully. Own history array |
| PATCH /bookings/:id/cancel | Booking owner | No body | 200 Booking cancelled successfully. Booking |

### Accounts

```json
{"name":"Sarah Connor","email":"sarah@example.com","password":"securePassword123","role":"organizer"}
```

Omit role for an attendee. Passwords must be nonempty and fit bcrypt's 72-byte limit. Signup returns id, name, email, role, created_at and updated_at. Send only email and password to login.

```json
{"success":true,"message":"Login successful","data":{"token":"<JWT>","user":{"id":1,"name":"Sarah Connor","email":"sarah@example.com","role":"organizer"}}}
```

### Events

```json
{
  "title":"TypeScript Masterclass",
  "description":"Practical backend design",
  "category":"tech",
  "date":"2030-12-10T10:00:00.000Z",
  "location":"Dhaka Tech Hub",
  "total_seats":50,
  "price":1500
}
```

An event includes these fields plus id, organizer_id, available_seats, created_at and updated_at. Price must be nonnegative with at most two decimal places. The server sets ownership from the token and starts with all seats available. Detail adds an organizer object containing id, name and email. Search matches part of the title or description ignoring case. Lists are newest first and return [] when empty.

For example, PATCH with `{"total_seats":60,"price":1200}` leaves 50 seats available if 10 tickets are confirmed. Existing totals stay unchanged. Capacity cannot fall below confirmed sales. Deleting an event requires zero confirmed bookings and removes its cancelled bookings.

### Bookings

Send `{"event_id":1,"tickets_booked":2}` as an attendee or another organizer.

```json
{
  "success":true,
  "message":"Tickets booked successfully",
  "data":{
    "id":1,"event_id":1,"attendee_id":2,"tickets_booked":2,
    "total_price":"3000.00","status":"confirmed",
    "created_at":"2030-11-15T11:15:00.000Z","updated_at":"2030-11-15T11:15:00.000Z"
  }
}
```

Cancellation returns the same fields with status cancelled and a refreshed updated_at. History entries contain id, tickets_booked, total_price, status, created_at and a nested event with id, title, date and location. Both booking and cancellation close when the event starts.

### Errors

```json
{"success":false,"message":"Validation Error","errors":[{"field":"tickets_booked","message":"Must be at least 1"}]}
```

Business errors omit the errors array. 400 covers invalid requests, insufficient seats, started events and blocked capacity changes or deletions. 401 signals invalid login or missing, invalid or expired credentials. 403 covers ownership, role violations and self-booking. 404 means the resource was not found. 409 covers duplicate emails and repeat cancellation. Unexpected failures return 500 without database details.

## Implementation and deployment

Each feature under `src/modules` connects routes to controllers and services. Controllers validate input with Zod. Services use parameterized SQL through pg.Pool. Inventory changes lock the event row inside a transaction. PostgreSQL calculates totals using decimal arithmetic and triggers refresh updated_at.

To deploy, create a Neon database and copy its TLS connection string. Connect the GitHub repository to Render as a Blueprint using [render.yaml](render.yaml). Supply DATABASE_URL privately. Render generates JWT_SECRET and supplies PORT. The start command initializes the schema before launching Express. Verify the deployment by sending `GET /api/v1/events`. An empty database returns HTTP 200 with an empty `data` array.

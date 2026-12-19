BEGIN;
CREATE TABLE IF NOT EXISTS users (
 id serial PRIMARY KEY,
 name text NOT NULL,
 email text NOT NULL UNIQUE,
 password text NOT NULL,
 role text NOT NULL DEFAULT 'attendee' CHECK(role IN ('attendee','organizer')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS events (
 id serial PRIMARY KEY,
 title text NOT NULL,
 description text NOT NULL,
 category text NOT NULL,
 date timestamptz NOT NULL,
 location text NOT NULL,
 total_seats integer NOT NULL CHECK(total_seats > 0),
 available_seats integer NOT NULL CHECK(available_seats BETWEEN 0 AND total_seats),
 price numeric(16,2) NOT NULL CHECK(price >= 0),
 organizer_id integer NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS bookings (
 id serial PRIMARY KEY,
 event_id integer NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 attendee_id integer NOT NULL REFERENCES users(id),
 tickets_booked integer NOT NULL CHECK(tickets_booked > 0),
 total_price numeric(26,2) NOT NULL CHECK(total_price >= 0),
 status text NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS confirmed_sales ON bookings(event_id) WHERE status='confirmed';
CREATE INDEX IF NOT EXISTS attendee_history ON bookings(attendee_id,created_at DESC);
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.updated_at := clock_timestamp();
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER touch BEFORE UPDATE ON users
 FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE OR REPLACE TRIGGER touch BEFORE UPDATE ON events
 FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE OR REPLACE TRIGGER touch BEFORE UPDATE ON bookings
 FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
-- A direct cascade must never erase a confirmed reservation.
CREATE OR REPLACE FUNCTION protect_confirmed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Cannot remove confirmed bookings' USING ERRCODE = '23514';
END;
$$;
CREATE OR REPLACE TRIGGER guard_confirmed BEFORE DELETE ON bookings
 FOR EACH ROW WHEN (OLD.status = 'confirmed') EXECUTE FUNCTION protect_confirmed();
COMMIT;

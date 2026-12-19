import { pool, transaction } from "../../config/db";
import { AppError } from "../../utils/http";
import { lockEvent } from "../event/inventory";
function requireFuture(date: Date) {
  if (date.getTime() <= Date.now())
    throw new AppError(400, "Event has already started");
}
export function book(user: number, id: number, count: number) {
  return transaction(async (client) => {
    const event = await lockEvent(client, id);
    if (event.organizer_id === user)
      throw new AppError(403, "Cannot book your own event");
    requireFuture(event.date);
    if (event.available_seats < count)
      throw new AppError(400, "Insufficient available seats for this event");
    await client.query(
      "UPDATE events SET available_seats=available_seats-$2 WHERE id=$1",
      [id, count],
    );
    const { rows } = await client.query(
      `INSERT INTO bookings(event_id,attendee_id,tickets_booked,total_price)
VALUES ($1,$2,$3::integer,$3::integer*$4::numeric) RETURNING *`,
      [id, user, count, event.price],
    );
    return rows[0];
  });
}
export async function history(user: number) {
  const { rows } = await pool.query(
    `SELECT b.id,e.id AS event_id,e.title,e.date,e.location,b.tickets_booked,b.total_price,b.status,b.created_at
FROM bookings b JOIN events e ON e.id=b.event_id
WHERE b.attendee_id=$1 ORDER BY b.created_at DESC,b.id DESC`,
    [user],
  );
  return rows.map(({ event_id, title, date, location, ...booking }) => ({
    ...booking,
    event: { id: event_id, title, date, location },
  }));
}
export function cancel(user: number, id: number) {
  return transaction(async (client) => {
    // Serialize on the event before reading mutable booking state.
    const lookup = await client.query(
      "SELECT event_id FROM bookings WHERE id=$1",
      [id],
    );
    if (!lookup.rows.length) throw new AppError(404, "Booking not found");
    const eventId = lookup.rows[0].event_id;
    const event = await lockEvent(client, eventId);
    const {
      rows: [booking],
    } = await client.query("SELECT * FROM bookings WHERE id=$1 FOR UPDATE", [
      id,
    ]);
    if (!booking) throw new AppError(404, "Booking not found");
    if (booking.attendee_id !== user)
      throw new AppError(403, "Booking belongs to another user");
    if (booking.status === "cancelled")
      throw new AppError(409, "Booking already cancelled");
    requireFuture(event.date);
    const result = await client.query(
      "UPDATE bookings SET status='cancelled' WHERE id=$1 RETURNING *",
      [id],
    );
    await client.query(
      "UPDATE events SET available_seats=available_seats+$2 WHERE id=$1",
      [eventId, booking.tickets_booked],
    );
    return result.rows[0];
  });
}

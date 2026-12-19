import type { PoolClient } from "pg";
import { transaction } from "../../config/db";
import type { Actor } from "../../middleware/auth.middleware";
import { AppError } from "../../utils/http";
export async function lockEvent(client: PoolClient, id: number) {
  const { rows } = await client.query<{
    organizer_id: number;
    date: Date;
    available_seats: number;
    price: string;
  }>(
    "SELECT organizer_id,date,available_seats,price FROM events WHERE id=$1 FOR UPDATE",
    [id],
  );
  if (!rows.length) throw new AppError(404, "Event not found");
  return rows[0];
}
export function editOwned<T>(
  id: number,
  user: Actor,
  work: (client: PoolClient, sold: number) => Promise<T>,
) {
  return transaction(async (client) => {
    const event = await lockEvent(client, id);
    if (user.role !== "organizer" || user.id !== event.organizer_id)
      throw new AppError(403, "Only the event organizer can modify this event");
    const { rows } = await client.query(
      "SELECT COALESCE(SUM(tickets_booked),0) AS sold FROM bookings WHERE event_id=$1 AND status='confirmed'",
      [id],
    );
    return work(client, Number(rows[0].sold));
  });
}

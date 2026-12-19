import { pool } from "../../config/db";
import type { Actor } from "../../middleware/auth.middleware";
import { AppError } from "../../utils/http";
import type { EventInput } from "./event.schema";
import { editOwned } from "./inventory";
export async function create(input: EventInput, owner: number) {
  const { title, description, category, date, location, total_seats, price } =
    input;
  const { rows } = await pool.query(
    `INSERT INTO events(title,description,category,date,location,total_seats,available_seats,price,organizer_id)
VALUES($1,$2,$3,$4,$5,$6,$6,$7,$8) RETURNING *`,
    [title, description, category, date, location, total_seats, price, owner],
  );
  return rows[0];
}
export async function list(search: string) {
  const pattern = "%" + search.replace(/[\\%_]/g, "\\$&") + "%";
  return (
    await pool.query(
      "SELECT * FROM events WHERE title ILIKE $1 OR description ILIKE $1 ORDER BY created_at DESC,id DESC",
      [pattern],
    )
  ).rows;
}
export async function get(id: number) {
  const { rows } = await pool.query(
    `SELECT e.*,json_build_object('id',u.id,'name',u.name,'email',u.email) AS organizer
FROM events e JOIN users u ON u.id=e.organizer_id WHERE e.id=$1`,
    [id],
  );
  if (!rows.length) throw new AppError(404, "Event not found");
  return rows[0];
}
export function update(id: number, user: Actor, input: Partial<EventInput>) {
  return editOwned(id, user, async (client, sold) => {
    const { title, description, category, date, location, total_seats, price } =
      input;
    if (total_seats !== undefined && total_seats < sold)
      throw new AppError(400, "Capacity cannot be lower than tickets sold");
    const { rows } = await client.query(
      `UPDATE events SET title=COALESCE($2,title), description=COALESCE($3,description),
category=COALESCE($4,category), date=COALESCE($5,date), location=COALESCE($6,location),
total_seats=COALESCE($7,total_seats), price=COALESCE($8,price),
available_seats=COALESCE($9,available_seats) WHERE id=$1 RETURNING *`,
      [
        id,
        title,
        description,
        category,
        date,
        location,
        total_seats,
        price,
        total_seats === undefined ? null : total_seats - sold,
      ],
    );
    return rows[0];
  });
}
export function remove(id: number, user: Actor) {
  return editOwned(id, user, async (client, sold) => {
    if (sold)
      throw new AppError(400, "Cannot delete an event with confirmed bookings");
    await client.query("DELETE FROM events WHERE id=$1", [id]);
    return null;
  });
}

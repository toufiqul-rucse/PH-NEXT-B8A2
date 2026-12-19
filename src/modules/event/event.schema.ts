import { z } from "zod";
import { positive } from "../../utils/http";
const text = z.string().trim().min(1);
export const eventInput = z.strictObject({
  title: text,
  description: text,
  location: text,
  category: text,
  date: z.iso
    .datetime({ offset: true })
    .refine((value) => Number.isFinite(Date.parse(value))),
  total_seats: positive,
  price: z.number().nonnegative().lt(1e14).multipleOf(0.01),
});
export type EventInput = z.infer<typeof eventInput>;
export const changes = eventInput
  .partial()
  .refine(
    (body) => Object.keys(body).length > 0,
    "Supply at least one event field",
  );

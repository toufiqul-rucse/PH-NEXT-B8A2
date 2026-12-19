import type { RequestHandler } from "express";
import * as service from "./booking.service";
import { z } from "zod";
import { success, positive, resourceId } from "../../utils/http";
const reservation = z.strictObject({
  event_id: positive,
  tickets_booked: positive,
});
export const book: RequestHandler = async (req, res) => {
  const { event_id, tickets_booked } = reservation.parse(req.body);
  success(
    res,
    "Tickets booked successfully",
    await service.book(req.user!.id, event_id, tickets_booked),
    201,
  );
};
export const history: RequestHandler = async (req, res) =>
  success(
    res,
    "Bookings retrieved successfully",
    await service.history(req.user!.id),
  );
export const cancel: RequestHandler = async (req, res) =>
  success(
    res,
    "Booking cancelled successfully",
    await service.cancel(req.user!.id, resourceId(req.params)),
  );

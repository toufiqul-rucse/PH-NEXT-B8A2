import { Router } from "express";
import * as controller from "./booking.controller";
import { authenticate } from "../../middleware/auth.middleware";
export const bookings = Router();
bookings.use(authenticate);
bookings.post("/", controller.book);
bookings.get("/", controller.history);
bookings.patch("/:id/cancel", controller.cancel);

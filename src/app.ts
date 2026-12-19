import express from "express";
import { auth } from "./modules/auth/auth.route";
import { events } from "./modules/event/event.route";
import { bookings } from "./modules/booking/booking.route";
import { handleError } from "./middleware/error.middleware";
import { AppError } from "./utils/http";
export const app = express();
app.disable("x-powered-by");
app.use(express.json());
app.use("/api/v1/auth", auth);
app.use("/api/v1/events", events);
app.use("/api/v1/bookings", bookings);
app.use(() => {
  throw new AppError(404, "Route not found");
});
app.use(handleError);

import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
import { AppError, positive } from "../utils/http";
const claims = z.object({
  id: positive,
  role: z.enum(["organizer", "attendee"]),
});
export type Actor = z.infer<typeof claims>;
declare global {
  namespace Express {
    interface Request {
      user?: Actor;
    }
  }
}
export const authenticate: RequestHandler = (req, res, next) => {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  try {
    req.user = claims.parse(
      jwt.verify(token || "", env.JWT_SECRET, { algorithms: ["HS256"] }),
    );
  } catch {
    throw new AppError(401, "Missing or invalid token");
  }
  next();
};
export const organizer: RequestHandler = (req, res, next) => {
  if (req.user?.role !== "organizer")
    throw new AppError(403, "Organizer access required");
  next();
};

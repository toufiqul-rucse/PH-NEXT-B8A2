import type { RequestHandler } from "express";
import * as service from "./auth.service";
import { z } from "zod";
import { success } from "../../utils/http";
const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().email(),
  password: z
    .string()
    .min(1)
    .refine((v) => Buffer.byteLength(v) <= 72, "Password exceeds 72 bytes"),
});
const registration = credentials.extend({
  name: z.string().trim().min(1),
  role: z.enum(["attendee", "organizer"]).default("attendee"),
});
export const signup: RequestHandler = async (req, res) =>
  success(
    res,
    "User registered successfully",
    await service.signup(registration.parse(req.body)),
    201,
  );
export const login: RequestHandler = async (req, res) =>
  success(
    res,
    "Login successful",
    await service.login(credentials.parse(req.body)),
  );

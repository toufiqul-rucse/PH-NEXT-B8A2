import type { Response } from "express";
import { z } from "zod";
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function success(
  res: Response,
  message: string,
  data: unknown,
  status = 200,
) {
  res.status(status).json({ success: true, message, data });
}
export const positive = z
  .number()
  .int()
  .min(1, "Must be at least 1")
  .max(2147483647);
export function resourceId(params: unknown) {
  return z
    .object({
      id: z
        .string()
        .regex(/^[1-9]\d*$/)
        .transform(Number)
        .pipe(positive),
    })
    .parse(params).id;
}

import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/http";
export const handleError: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ZodError) {
    res
      .status(400)
      .json({
        success: false,
        message: "Validation Error",
        errors: error.issues.map((i) => ({
          field: i.path.join(".") || "body",
          message: i.message,
        })),
      });
    return;
  }
  const failure =
    error instanceof AppError
      ? error
      : error?.type === "entity.parse.failed" ||
          error?.type === "entity.too.large" ||
          error instanceof URIError
        ? new AppError(400, "Invalid request")
        : new AppError(500, "Internal Server Error");
  res.status(failure.status).json({ success: false, message: failure.message });
};

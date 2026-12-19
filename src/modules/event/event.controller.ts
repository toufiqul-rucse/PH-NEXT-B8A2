import type { RequestHandler } from "express";
import * as service from "./event.service";
import { z } from "zod";
import { success, positive, resourceId } from "../../utils/http";
import { eventInput, changes } from "./event.schema";
export const create: RequestHandler = async (req, res) =>
  success(
    res,
    "Event created successfully",
    await service.create(eventInput.parse(req.body), req.user!.id),
    201,
  );
export const list: RequestHandler = async (req, res) =>
  success(
    res,
    "Events retrieved successfully",
    await service.list(z.string().default("").parse(req.query.search)),
  );
export const get: RequestHandler = async (req, res) =>
  success(
    res,
    "Event retrieved successfully",
    await service.get(resourceId(req.params)),
  );
export const update: RequestHandler = async (req, res) =>
  success(
    res,
    "Event updated successfully",
    await service.update(
      resourceId(req.params),
      req.user!,
      changes.parse(req.body),
    ),
  );
export const remove: RequestHandler = async (req, res) =>
  success(
    res,
    "Event deleted successfully",
    await service.remove(resourceId(req.params), req.user!),
  );

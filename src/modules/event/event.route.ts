import { Router } from "express";
import * as controller from "./event.controller";
import { authenticate, organizer } from "../../middleware/auth.middleware";
export const events = Router();
events.get("/", controller.list);
events.get("/:id", controller.get);
events.post("/", authenticate, organizer, controller.create);
events.patch("/:id", authenticate, controller.update);
events.delete("/:id", authenticate, controller.remove);

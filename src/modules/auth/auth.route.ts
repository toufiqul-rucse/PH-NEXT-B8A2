import { Router } from "express";
import * as controller from "./auth.controller";
export const auth = Router();
auth.post("/signup", controller.signup);
auth.post("/login", controller.login);

import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { pool } from "../../config/db";
import { env } from "../../config/env";
import { AppError } from "../../utils/http";
type Credentials = { email: string; password: string };
export async function signup(
  input: Credentials & { name: string; role: "attendee" | "organizer" },
) {
  const hash = await bcrypt.hash(input.password, 10);
  const { rows } = await pool.query(
    `INSERT INTO users(name,email,password,role)
VALUES ($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING
RETURNING id,name,email,role,created_at,updated_at`,
    [input.name, input.email, hash, input.role],
  );
  if (!rows.length) throw new AppError(409, "Email already registered");
  return rows[0];
}
export async function login(input: Credentials) {
  const { rows } = await pool.query(
    "SELECT id,name,email,role,password FROM users WHERE email=$1",
    [input.email],
  );
  if (!rows.length || !(await bcrypt.compare(input.password, rows[0].password)))
    throw new AppError(401, "Invalid email or password");
  const { password, ...user } = rows[0];
  const token = jwt.sign({ id: user.id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
  return { token, user };
}

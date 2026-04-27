import { z } from "zod";
import { ROLES } from "../config/constants.js";

const allowedRoles = [
  ROLES.CUSTOMER,
  ROLES.STORE_OWNER,
  ROLES.LOCAL_MOBILITY_PROVIDER,
];

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  phone: z
    .string()
    .trim()
    .min(8)
    .max(32)
    .regex(/^[+0-9\s-]+$/, "Phone number contains invalid characters.")
    .optional(),
  role: z.enum(allowedRoles),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});

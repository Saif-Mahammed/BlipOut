import { z } from "zod";
import { ROLES } from "../config/constants.js";

const allowedRoles = [
  ROLES.CUSTOMER,
  ROLES.STORE_OWNER,
  ROLES.THELA_VENDOR,
];

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long")
  .regex(/[A-Z]/, "Must contain at least one uppercase letter")
  .regex(/[0-9]/, "Must contain at least one number");

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: passwordSchema,
  phone: z
    .string()
    .trim()
    .min(8)
    .max(32)
    .regex(/^\+?[0-9\s-]+$/, "Phone number contains invalid characters."),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit OTP.").optional(),
  role: z.enum(allowedRoles),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  // Existing store-issued driver credentials can contain six characters.
  // Password strength is enforced when credentials are created, not at login.
  password: z.string().min(6).max(128),
});

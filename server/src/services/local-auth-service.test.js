import { beforeEach, expect, jest, test } from "@jest/globals";
import bcrypt from "bcryptjs";
import { loginSchema, registerSchema } from "../validators/auth.js";

const query = jest.fn();
jest.unstable_mockModule("../db/pool.js", () => ({ query, getPool: jest.fn() }));
jest.unstable_mockModule("../lib/redis.js", () => ({ ensureRedisConnection: async () => null }));
const { loginWithLocalAuth } = await import("./local-auth-service.js");

beforeEach(() => { query.mockReset(); });

test("login accepts the six-character password policy used for store-issued driver accounts", () => {
  expect(loginSchema.safeParse({ email: "driver@example.invalid", password: "Rider6" }).success).toBe(true);
  expect(loginSchema.safeParse({ email: "driver@example.invalid", password: "short" }).success).toBe(false);
});

test("public signup retains stronger password requirements and does not allow driver self-registration", () => {
  const account = { fullName: "Test Customer", email: "customer@example.invalid", phone: "9876543210", role: "customer", password: "Rider6" };
  expect(registerSchema.safeParse(account).success).toBe(false);
  expect(registerSchema.safeParse({ ...account, password: "Customer123" }).success).toBe(true);
  expect(registerSchema.safeParse({ ...account, password: "Customer123", role: "local_mobility_provider" }).success).toBe(false);
});

test("correct store-issued credentials return a delivery session; incorrect credentials stay rejected", async () => {
  const profile = {
    id: "10000000-0000-0000-0000-000000000001", auth_subject: "local:driver-regression", auth_provider: "local",
    email: "driver@example.invalid", full_name: "Test Driver", default_role: "local_mobility_provider",
    password_hash: await bcrypt.hash("Rider6", 4),
  };
  query.mockResolvedValue({ rows: [profile], rowCount: 1 });
  const input = loginSchema.parse({ email: profile.email, password: "Rider6" });
  await expect(loginWithLocalAuth(input)).resolves.toMatchObject({ token: expect.any(String), profile: { role: "local_mobility_provider" } });
  await expect(loginWithLocalAuth({ ...input, password: "Wrong6" })).rejects.toMatchObject({ statusCode: 401, code: "AUTH_INVALID_CREDENTIALS" });
});

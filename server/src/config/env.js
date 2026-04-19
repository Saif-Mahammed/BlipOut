import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "../..");

const envCandidates = [
  path.join(serverRoot, ".env"),
  path.resolve(process.cwd(), "server/.env"),
  path.resolve(process.cwd(), ".env"),
];

let envLoaded = false;

const DEFAULT_LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:5432/blipout_local";

for (const candidate of envCandidates) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate });
    envLoaded = true;
    break;
  }
}

if (!envLoaded) {
  dotenv.config();
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 4000),
  appUrl: process.env.APP_URL || "http://localhost:5173",
  localDatabaseUrl: process.env.LOCAL_DATABASE_URL || DEFAULT_LOCAL_DATABASE_URL,
  databaseUrl:
    process.env.DATABASE_URL ||
    (process.env.NODE_ENV === "production"
      ? ""
      : process.env.LOCAL_DATABASE_URL || DEFAULT_LOCAL_DATABASE_URL),
  kindeIssuerUrl: process.env.KINDE_ISSUER_URL || "",
  kindeApiAudience: process.env.KINDE_API_AUDIENCE || "",
  enableDevAuthBypass: process.env.ENABLE_DEV_AUTH_BYPASS === "true",
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.0-flash",
  groqApiKey: process.env.GROQ_API_KEY || "",
  groqModel: process.env.GROQ_MODEL || "llama-3.1-8b-instant",
  maxProofFileSizeMb: Number(process.env.MAX_PROOF_FILE_SIZE_MB || 8),
};

export function assertServerEnv() {
  if (!env.databaseUrl) {
    throw new Error(
      "DATABASE_URL is required in production. For local development, start Postgres on 127.0.0.1:5432 or set LOCAL_DATABASE_URL / DATABASE_URL in server/.env.",
    );
  }
}

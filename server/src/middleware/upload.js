import fs from "fs";
import path from "path";
import multer from "multer";
import { env } from "../config/env.js";
import { FILE_MIME_TYPES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";

const uploadDir = path.resolve("server/uploads/order-proofs");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

export const proofUpload = multer({
  storage,
  limits: {
    fileSize: env.maxProofFileSizeMb * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (!FILE_MIME_TYPES.has(file.mimetype)) {
      cb(new AppError("Only JPG, PNG, and WEBP images are allowed.", 415, "INVALID_FILE"));
      return;
    }

    cb(null, true);
  },
});

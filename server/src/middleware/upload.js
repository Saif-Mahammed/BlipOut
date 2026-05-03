import fs from "fs";
import path from "path";
import multer from "multer";
import { env } from "../config/env.js";
import { FILE_MIME_TYPES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";

const uploadDir = path.resolve("server/uploads/order-proofs");
const vendorPhotoDir = path.resolve("server/uploads/vendor-photos");
const provisionDir = path.resolve("server/uploads/proofs-of-provision");
const reviewPhotoDir = path.resolve("server/uploads/review-photos");
fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(vendorPhotoDir, { recursive: true });
fs.mkdirSync(provisionDir, { recursive: true });
fs.mkdirSync(reviewPhotoDir, { recursive: true });

function createStorage(destination) {
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, destination),
    filename: (req, file, cb) => {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
      cb(null, `${Date.now()}-${safeName}`);
    },
  });
}

const storage = createStorage(uploadDir);
const vendorPhotoStorage = createStorage(vendorPhotoDir);
const reviewPhotoStorage = createStorage(reviewPhotoDir);
const provisionStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const orderDir = path.join(provisionDir, String(req.params.orderId || "unknown"));
    fs.mkdirSync(orderDir, { recursive: true });
    cb(null, orderDir);
  },
  filename: (req, file, cb) => {
    const suffix = file.mimetype === "image/png" ? "png" : file.mimetype === "image/webp" ? "webp" : "jpg";
    const kind = req.proofKind || req.body?.proofKind || "proof";
    cb(null, `${kind}.${suffix}`);
  },
});

function imageOnlyUpload(storageEngine) {
  return multer({
    storage: storageEngine,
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
}

export const proofUpload = imageOnlyUpload(storage);
export const vendorPhotoUpload = imageOnlyUpload(vendorPhotoStorage);
export const reviewPhotoUpload = imageOnlyUpload(reviewPhotoStorage);
export const provisionUpload = multer({
  storage: provisionStorage,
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

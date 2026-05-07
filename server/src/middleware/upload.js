import fs from "fs";
import path from "path";
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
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

const MIME_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function createFilename(req, file, destination, actualMime) {
  const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
  const suffix = MIME_EXTENSIONS[actualMime] || "jpg";
  if (destination === provisionDir) {
    const kind = req.proofKind || req.body?.proofKind || "proof";
    return `${kind}.${suffix}`;
  }
  return `${Date.now()}-${safeName}`;
}

function resolveDestination(req, destination) {
  if (destination !== provisionDir) {
    return destination;
  }

  const orderDir = path.join(provisionDir, String(req.params.orderId || "unknown"));
  fs.mkdirSync(orderDir, { recursive: true });
  return orderDir;
}

function createImageUpload(destination) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: parseInt(env.maxProofFileSizeMb || "5", 10) * 1024 * 1024,
      files: 1,
    },
    fileFilter: (req, file, cb) => {
      if (!FILE_MIME_TYPES.has(file.mimetype)) {
        cb(new AppError("Only JPEG, PNG, and WebP images are allowed.", 415, "INVALID_FILE"));
        return;
      }

      cb(null, true);
    },
  });

  return {
    single(fieldName) {
      return [
        upload.single(fieldName),
        async (req, res, next) => {
          try {
            if (!req.file) {
              next();
              return;
            }

            const detected = await fileTypeFromBuffer(req.file.buffer);
            if (
              !detected ||
              !FILE_MIME_TYPES.has(detected.mime) ||
              detected.mime !== req.file.mimetype
            ) {
              next(
                new AppError(
                  "Only JPEG, PNG, and WebP images are allowed.",
                  415,
                  "INVALID_FILE",
                ),
              );
              return;
            }

            const finalDestination = resolveDestination(req, destination);
            const filename = createFilename(req, req.file, destination, detected.mime);
            const finalPath = path.join(finalDestination, filename);
            await fs.promises.writeFile(finalPath, req.file.buffer);

            req.file = {
              ...req.file,
              destination: finalDestination,
              filename,
              path: finalPath,
              mimetype: detected.mime,
            };
            next();
          } catch (error) {
            next(error);
          }
        },
      ];
    },
  };
}

export const proofUpload = createImageUpload(uploadDir);
export const vendorPhotoUpload = createImageUpload(vendorPhotoDir);
export const reviewPhotoUpload = createImageUpload(reviewPhotoDir);
export const provisionUpload = createImageUpload(provisionDir);

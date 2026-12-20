import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import { env } from "../config/env.js";
import { FILE_MIME_TYPES } from "../config/constants.js";
import { AppError } from "../utils/app-error.js";

const uploadDir = path.resolve("server/uploads/order-proofs");
const vendorPhotoDir = path.resolve("server/uploads/vendor-photos");
const provisionDir = path.resolve("server/uploads/proofs-of-provision");
const reviewPhotoDir = path.resolve("server/uploads/review-photos");
const productImageDir = path.resolve("server/uploads/products");
const storeAssetDir = path.resolve("server/uploads/stores");
const disputeEvidenceDir = path.resolve("server/uploads/dispute-evidence");
const chatPhotoDir = path.resolve("server/uploads/chat-photos");
fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(vendorPhotoDir, { recursive: true });
fs.mkdirSync(provisionDir, { recursive: true });
fs.mkdirSync(reviewPhotoDir, { recursive: true });
fs.mkdirSync(productImageDir, { recursive: true });
fs.mkdirSync(storeAssetDir, { recursive: true });
fs.mkdirSync(disputeEvidenceDir, { recursive: true });
fs.mkdirSync(chatPhotoDir, { recursive: true });

const MIME_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function createFilename(req, file, destination, actualMime) {
  const suffix = MIME_EXTENSIONS[actualMime] || "jpg";
  if (destination === provisionDir) {
    const kind = req.proofKind || req.body?.proofKind || "proof";
    return `${kind}-${crypto.randomUUID()}.${suffix}`;
  }
  return `${crypto.randomUUID()}.${suffix}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveDestination(req, destination) {
  if (destination !== provisionDir) {
    return destination;
  }

  const orderId = String(req.params.orderId || "");
  if (!UUID_RE.test(orderId)) {
    throw new AppError("Invalid order ID.", 400, "INVALID_ORDER_ID");
  }
  const orderDir = path.join(provisionDir, orderId);
  fs.mkdirSync(orderDir, { recursive: true });
  return orderDir;
}

function createImageUpload(destination, options = {}) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: parseInt(options.maxFileSizeMb || env.maxProofFileSizeMb || "5", 10) * 1024 * 1024,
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
export const productImageUpload = createImageUpload(productImageDir, { maxFileSizeMb: "2" });
export const storeAssetUpload = createImageUpload(storeAssetDir, { maxFileSizeMb: "2" });
export const chatPhotoUpload = createImageUpload(chatPhotoDir, { maxFileSizeMb: "5" });

const EVIDENCE_MIME_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

const evidenceMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => {
    if (!EVIDENCE_MIME_EXT[file.mimetype]) {
      cb(new AppError("Only JPEG, PNG, WebP photos and MP4, WebM, MOV videos are allowed.", 415, "INVALID_FILE"));
      return;
    }
    cb(null, true);
  },
});

export const disputeEvidenceUpload = [
  evidenceMulter.array("files", 4),
  async (req, _res, next) => {
    try {
      const files = Array.isArray(req.files) ? req.files : [];
      const saved = [];
      for (const file of files) {
        const detected = await fileTypeFromBuffer(file.buffer);
        const mime = detected?.mime && EVIDENCE_MIME_EXT[detected.mime] ? detected.mime : file.mimetype;
        const ext = EVIDENCE_MIME_EXT[mime];
        if (!ext) {
          throw new AppError("Unsupported photo or video format.", 415, "INVALID_FILE");
        }
        const filename = `${crypto.randomUUID()}.${ext}`;
        const finalPath = path.join(disputeEvidenceDir, filename);
        await fs.promises.writeFile(finalPath, file.buffer);
        saved.push({
          filename,
          url: `/uploads/dispute-evidence/${filename}`,
          mimeType: mime,
          kind: mime.startsWith("video/") ? "video" : "image",
        });
      }
      req.uploadedEvidence = saved;
      next();
    } catch (error) {
      next(error);
    }
  },
];

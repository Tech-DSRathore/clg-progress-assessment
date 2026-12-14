import mongoose from "mongoose";
import multer from "multer";

const MAX_MB = 10;

// HASH SET: allowed file types, O(1) check
const ALLOWED = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/zip",
  "application/x-zip-compressed",
  "image/jpeg",
  "image/png",
  "text/plain",
]);

// Keeps the uploaded file in memory (req.file.buffer), then we save it to GridFS
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) return cb(null, true);
    const err = new Error("This file type is not allowed. Use PDF, Word, PowerPoint, Excel, ZIP, JPG, PNG or TXT.");
    err.statusCode = 400;
    cb(err);
  },
});

// GridFS "bucket" = files stored in MongoDB collections uploads.files + uploads.chunks
const bucket = () =>
  new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "uploads" });

// Save req.file to GridFS → returns the info we embed in our documents
export function saveFile(file, ownerId) {
  return new Promise((resolve, reject) => {
    const stream = bucket().openUploadStream(file.originalname, {
      contentType: file.mimetype,
      metadata: { owner: ownerId },
    });
    stream.on("error", reject);
    stream.on("finish", () =>
      resolve({ fileId: stream.id, name: file.originalname, size: file.size, mime: file.mimetype })
    );
    stream.end(file.buffer);
  });
}

// Delete a file from GridFS (ignores "already deleted")
export async function deleteFile(fileId) {
  if (!fileId) return;
  try {
    await bucket().delete(new mongoose.Types.ObjectId(String(fileId)));
  } catch {
    /* file was already gone */
  }
}

// Stream a stored file to the browser as a download
export function sendFile(res, file) {
  res.set({
    "Content-Type": file.mime || "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
  });
  bucket()
    .openDownloadStream(new mongoose.Types.ObjectId(String(file.fileId)))
    .on("error", () => {
      if (!res.headersSent) res.status(404).json({ message: "File not found" });
      else res.end();
    })
    .pipe(res);
}
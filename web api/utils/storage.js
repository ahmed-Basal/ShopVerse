/**
 * Pluggable Media Storage Adapter (Local Disk + S3/Cloudflare R2)
 * - Local adapter guarantees target directory creation and absolute paths.
 * - S3/R2 adapter activates automatically when S3_BUCKET + S3_ACCESS_KEY_ID + S3_SECRET_ACCESS_KEY are set.
 * - Provides deleteImage() for orphan cleanup on entity update/delete.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const logger = require("./logger");

const UPLOADS_ROOT =
  process.env.VERCEL === "1"
    ? path.join(os.tmpdir(), "uploads")
    : path.join(__dirname, "..", "uploads");

function isS3Enabled() {
  return Boolean(
    process.env.S3_BUCKET &&
      process.env.S3_ACCESS_KEY_ID &&
      process.env.S3_SECRET_ACCESS_KEY
  );
}

let s3Client = null;
function getS3Client() {
  if (!s3Client) {
    const { S3Client } = require("@aws-sdk/client-s3");
    s3Client = new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      },
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    });
  }
  return s3Client;
}

/**
 * Save processed buffer to local disk or S3/R2.
 * Returns stored identifier (filename for local, full public URL for S3).
 */
async function saveImage(buffer, folder, filename, contentType = "image/jpeg") {
  if (isS3Enabled()) {
    const { PutObjectCommand } = require("@aws-sdk/client-s3");
    const key = `${folder}/${filename}`;
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      })
    );
    const publicBase = (process.env.S3_PUBLIC_URL || "").replace(/\/$/, "");
    return publicBase ? `${publicBase}/${key}` : key;
  }

  const targetDir = path.join(UPLOADS_ROOT, folder);
  fs.mkdirSync(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, filename);
  await fs.promises.writeFile(targetPath, buffer);
  return filename;
}

/**
 * Safely delete an existing local or S3 asset (never deletes seeded sv-* assets).
 */
async function deleteImage(folder, fileRef) {
  if (!fileRef || typeof fileRef !== "string") return;
  if (fileRef.startsWith("data:")) return;

  const baseName = fileRef.split("/").pop();
  if (!baseName || baseName.startsWith("sv-")) return; // Protect seeded demo assets

  try {
    if (isS3Enabled() && (fileRef.startsWith("http") || fileRef.includes("/"))) {
      const { DeleteObjectCommand } = require("@aws-sdk/client-s3");
      const key = `${folder}/${baseName}`;
      await getS3Client().send(
        new DeleteObjectCommand({
          Bucket: process.env.S3_BUCKET,
          Key: key,
        })
      );
      return;
    }

    if (fileRef.startsWith("http")) return;
    const localPath = path.join(UPLOADS_ROOT, folder, baseName);
    if (fs.existsSync(localPath)) {
      await fs.promises.unlink(localPath);
    }
  } catch (err) {
    logger.warn({ err, folder, fileRef }, "Failed to delete orphaned image asset");
  }
}

function buildImageUrl(filename, folder) {
  if (!filename) return null;
  if (filename.startsWith("http") || filename.startsWith("data:")) return filename;
  const baseUrl = (process.env.BASE_URL || "http://localhost:8000").replace(/\/$/, "");
  return `${baseUrl}/${folder}/${filename}`;
}

module.exports = {
  isS3Enabled,
  saveImage,
  deleteImage,
  buildImageUrl,
  UPLOADS_ROOT,
};

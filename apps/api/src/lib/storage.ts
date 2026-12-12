import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, isStorageConfigured, r2Endpoint } from "../env.js";
import { AppError } from "./errors.js";

let client: S3Client | null = null;

function getClient() {
  if (!isStorageConfigured || !r2Endpoint) {
    throw new AppError(
      503,
      "STORAGE_NOT_CONFIGURED",
      "Image storage is not configured. Set the R2_* environment variables to enable uploads."
    );
  }
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: r2Endpoint,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID!,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
      },
    });
  }
  return client;
}

export function publicUrl(key?: string | null): string | null {
  if (!key) return null;
  if (key.startsWith("http://") || key.startsWith("https://")) return key;
  if (!env.R2_PUBLIC_URL) return null;
  return `${env.R2_PUBLIC_URL.replace(/\/$/, "")}/${key.replace(/^\//, "")}`;
}

export async function createPresignedUpload(contentType: string, folder: string) {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];
  if (!allowed.includes(contentType)) {
    throw new AppError(400, "UNSUPPORTED_FILE_TYPE", `Unsupported file type: ${contentType}`);
  }

  const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, "").replace(/^\/+|\/+$/g, "") || "uploads";
  const extension = contentType.split("/")[1]?.replace("jpeg", "jpg") ?? "bin";
  const key = `${safeFolder}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET!,
    Key: key,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(getClient(), command, { expiresIn: 600 });
  return {
    uploadUrl,
    key,
    publicUrl: publicUrl(key),
    headers: { "Content-Type": contentType },
  };
}

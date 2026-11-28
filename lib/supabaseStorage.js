import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import path from "node:path";

let supabaseClient;

function getStorageConfig() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "omnibox-files";

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Set SUPABASE_URL and SUPABASE_SECRET_KEY to enable file uploads.",
    );
  }

  if (!supabaseClient) {
    supabaseClient = createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return { supabaseUrl: supabaseUrl.replace(/\/+$/, ""), bucket, supabase: supabaseClient };
}

function makePrivateFileUrl(supabaseUrl, bucket, storageKey) {
  const encodedBucket = encodeURIComponent(bucket);
  const encodedKey = storageKey.split("/").map(encodeURIComponent).join("/");
  return `${supabaseUrl}/storage/v1/object/authenticated/${encodedBucket}/${encodedKey}`;
}

async function uploadFileToStorage(file, ownerId) {
  const { supabaseUrl, bucket, supabase } = getStorageConfig();
  const extension = path.extname(file.originalname).match(/^\.[a-zA-Z0-9]{1,12}$/)?.[0].toLowerCase() || "";
  const storageKey = `${ownerId}/${randomUUID()}${extension}`;

  const { error } = await supabase.storage.from(bucket).upload(storageKey, file.buffer, {
    contentType: file.mimetype || "application/octet-stream",
    upsert: false,
  });

  if (error) throw error;

  return {
    storageKey,
    fileUrl: makePrivateFileUrl(supabaseUrl, bucket, storageKey),
  };
}

async function createSignedDownloadUrl(storageKey, downloadName) {
  const { bucket, supabase } = getStorageConfig();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storageKey, 60, { download: downloadName });

  if (error) throw error;
  return data.signedUrl;
}

async function removeStoredFile(storageKey) {
  const { bucket, supabase } = getStorageConfig();
  const { error } = await supabase.storage.from(bucket).remove([storageKey]);

  if (error) throw error;
}

export { uploadFileToStorage, createSignedDownloadUrl, removeStoredFile };

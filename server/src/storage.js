import { createClient } from "@supabase/supabase-js";

const BUCKET = process.env.SUPABASE_BUCKET || "recipe-images";
let client;

function sb() {
  if (!client) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) {
      throw new Error("SUPABASE_URL or SUPABASE_SERVICE_KEY is missing");
    }
    client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false },
    });
  }
  return client;
}

// Uploads an image and returns its public URL
export async function uploadImage(buffer, contentType = "image/jpeg", ext = ".jpg") {
  const name = `${new Date().toISOString().slice(0, 7)}/${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
  const { error } = await sb().storage.from(BUCKET).upload(name, buffer, { contentType, upsert: false });
  if (error) throw new Error(`storage upload failed: ${error.message}`);
  return sb().storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
}
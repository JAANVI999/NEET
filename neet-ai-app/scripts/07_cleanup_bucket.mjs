// #genai - Delete the old question-diagrams bucket and keep only question-images.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !service) throw new Error("Missing Supabase env vars");

const supabase = createClient(url, service, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const OLD_BUCKET = "question-diagrams";
const KEEP_BUCKET = "question-images";

const { data: buckets, error: listError } = await supabase.storage.listBuckets();
if (listError) throw listError;

const bucketNames = buckets.map((b) => b.name);
console.log("Existing buckets:", bucketNames);

if (!bucketNames.includes(OLD_BUCKET)) {
  console.log(`"${OLD_BUCKET}" bucket does not exist — nothing to delete.`);
} else {
  // Recursively list and delete all objects (handles subfolders like 2025/)
  async function deleteAllInBucket(prefix = "") {
    const { data: items, error } = await supabase.storage
      .from(OLD_BUCKET)
      .list(prefix, { limit: 1000 });
    if (error) { console.error("List error:", error.message); return; }
    if (!items?.length) return;

    const filePaths = [];
    const folderNames = [];
    for (const item of items) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) {
        // It's a folder
        folderNames.push(fullPath);
      } else {
        filePaths.push(fullPath);
      }
    }

    if (filePaths.length) {
      const { error: removeError } = await supabase.storage.from(OLD_BUCKET).remove(filePaths);
      if (removeError) console.error("Remove error:", removeError.message);
      else console.log(`  Deleted ${filePaths.length} files under "${prefix || "/"}"`);
    }

    for (const folder of folderNames) {
      await deleteAllInBucket(folder);
    }
  }

  await deleteAllInBucket();

  // Now delete the bucket
  const { error: deleteError } = await supabase.storage.deleteBucket(OLD_BUCKET);
  if (deleteError) {
    console.error(`Failed to delete bucket "${OLD_BUCKET}":`, deleteError.message);
  } else {
    console.log(`✓ Deleted bucket "${OLD_BUCKET}"`);
  }
}

if (bucketNames.includes(KEEP_BUCKET)) {
  console.log(`✓ Keeping bucket "${KEEP_BUCKET}"`);
} else {
  console.log(`Note: "${KEEP_BUCKET}" bucket does not exist yet — it will be created on first upload.`);
}

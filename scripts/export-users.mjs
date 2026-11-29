/**
 * Read-only script to fetch all registered Supabase Auth users via
 * `auth.admin.listUsers` (with pagination) and export them to gitignored
 * `exports/users.json` and `exports/users.csv`.
 *
 * Usage:
 *   node scripts/export-users.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function csvEscape(value) {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

async function main() {
  const rootDir = process.cwd();
  loadEnvFile(path.join(rootDir, ".env.local"));
  loadEnvFile(path.join(rootDir, ".env"));

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment / .env.local",
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const perPage = 1000;
  let page = 1;
  const allUsers = [];

  console.log("Fetching users from Supabase Auth (read-only)...");

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error) {
      console.error(`Error fetching page ${page}:`, error.message);
      process.exit(1);
    }

    const batch = data?.users ?? [];
    allUsers.push(...batch);
    console.log(`  Page ${page}: fetched ${batch.length} users (total: ${allUsers.length})`);

    if (batch.length < perPage) {
      break;
    }
    page += 1;
  }

  const records = allUsers.map((u) => ({
    id: u.id,
    email: u.email ?? "",
    email_confirmed_at: u.email_confirmed_at ?? null,
    created_at: u.created_at ?? null,
    last_sign_in_at: u.last_sign_in_at ?? null,
    provider: u.app_metadata?.provider ?? "email",
    full_name: u.user_metadata?.full_name ?? u.user_metadata?.name ?? "",
  }));

  const exportDir = path.join(rootDir, "exports");
  fs.mkdirSync(exportDir, { recursive: true });

  const jsonPath = path.join(exportDir, "users.json");
  fs.writeFileSync(jsonPath, JSON.stringify(records, null, 2), "utf8");

  const headers = [
    "id",
    "email",
    "email_confirmed_at",
    "created_at",
    "last_sign_in_at",
    "provider",
    "full_name",
  ];
  const csvLines = [
    headers.join(","),
    ...records.map((r) => headers.map((h) => csvEscape(r[h])).join(",")),
  ];
  const csvPath = path.join(exportDir, "users.csv");
  fs.writeFileSync(csvPath, csvLines.join("\n"), "utf8");

  const withEmail = records.filter((r) => Boolean(r.email)).length;
  const confirmed = records.filter((r) => Boolean(r.email_confirmed_at)).length;

  console.log("\nExport complete (read-only):");
  console.log(`  Total accounts : ${records.length}`);
  console.log(`  With email     : ${withEmail}`);
  console.log(`  Confirmed email: ${confirmed}`);
  console.log(`  JSON output    : exports/users.json`);
  console.log(`  CSV output     : exports/users.csv`);
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});

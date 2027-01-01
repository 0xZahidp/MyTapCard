import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { authenticateBearerUser, isAdminUser, jsonResponse } from "@/lib/payments.server";

const BUCKETS = ["avatars", "payment-proofs"];

const refuse = (code: string, status: number) => jsonResponse({ ok: false, code }, status);

/** Checks the password without touching the session of the person who asks. */
async function isPasswordRight(email: string, password: string): Promise<boolean> {
  const client = createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error && error.code !== "invalid_credentials") throw error;
  return !error;
}

/** Every file of a user is in a folder with their id. */
async function deleteFiles(userId: string) {
  for (const bucket of BUCKETS) {
    const files = supabaseAdmin.storage.from(bucket);
    for (;;) {
      const { data, error } = await files.list(userId, { limit: 100 });
      if (error) throw error;
      if (data.length === 0) break;
      const removed = await files.remove(data.map((file) => `${userId}/${file.name}`));
      if (removed.error) throw removed.error;
      // Nothing was removed, so asking again would never end
      if (removed.data.length === 0) throw new Error(`Files in ${bucket} could not be removed`);
    }
  }
}

async function handleDelete(request: Request): Promise<Response> {
  const auth = await authenticateBearerUser(request);
  if (!auth.ok) return auth.response;
  const { userId } = auth;

  let body: { email?: unknown; password?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return refuse("invalid", 400);
  }

  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !data.user?.email) return refuse("not_found", 404);
  const { email, identities } = data.user;

  if (typeof body?.email !== "string" || body.email.trim().toLowerCase() !== email.toLowerCase()) {
    return refuse("email", 400);
  }
  // Otherwise the site could lose its only admin
  if (await isAdminUser(userId)) return refuse("admin", 403);

  try {
    if (identities?.some((identity) => identity.provider === "email")) {
      const { password } = body;
      if (typeof password !== "string" || !password || !(await isPasswordRight(email, password))) {
        return refuse("password", 403);
      }
    }

    // The database removes cards, links, payments and settings together with the account. These are
    // not linked to it, so they go first: if one fails, the person can still sign in and try again.
    await deleteFiles(userId);
    // Rows where this person was invited stay, without a name. They count for the referral limit.
    for (const [table, column] of [
      ["pro_requests", "user_id"],
      ["referrals", "referrer_id"],
      ["user_roles", "user_id"],
    ]) {
      const result = await supabaseAdmin
        .from(table as any)
        .delete()
        .eq(column, userId);
      if (result.error) throw result.error;
    }

    const deleted = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleted.error) throw deleted.error;
  } catch (err) {
    console.error("[account/delete] Failed:", err instanceof Error ? err.message : err);
    return refuse("failed", 500);
  }
  return jsonResponse({ ok: true });
}

export const Route = createFileRoute("/api/account/delete")({
  server: { handlers: { POST: ({ request }) => handleDelete(request) } },
});

import { supabaseAdmin } from "@/integrations/supabase/client.server";

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

/** Authenticate an API request using the Supabase Bearer access token. */
export async function authenticateBearerUser(
  request: Request,
): Promise<{ ok: true; userId: string; email: string | null } | { ok: false; response: Response }> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: "Missing authorization Bearer token" }, 401),
    };
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: "Invalid or expired session token" }, 401),
    };
  }

  return {
    ok: true,
    userId: data.user.id,
    email: data.user.email ?? null,
  };
}

/** Check whether a user holds the admin role. */
export async function isAdminUser(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("user_roles" as any)
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  return !error && Boolean(data);
}

/** Grant or extend Pro status for `days` days on the user's profile. */
export async function fulfillProOrder(userId: string, days = 365): Promise<string> {
  const safeDays = Math.min(Math.max(Math.trunc(days), 1), 3660);
  const { data: profile, error: fetchError } = await supabaseAdmin
    .from("profiles")
    .select("pro_until")
    .eq("id", userId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to read profile for fulfillment: ${fetchError.message}`);
  }

  const currentMs = profile?.pro_until ? new Date(profile.pro_until).getTime() : 0;
  const baseMs = Math.max(Number.isFinite(currentMs) ? currentMs : 0, Date.now());
  const nextProUntil = new Date(baseMs + safeDays * 86_400_000).toISOString();

  const { error: updateError } = await supabaseAdmin
    .from("profiles")
    .update({
      is_pro: true,
      pro_until: nextProUntil,
    } as any)
    .eq("id", userId);

  if (updateError) {
    throw new Error(`Failed to update profile Pro status: ${updateError.message}`);
  }

  return nextProUntil;
}

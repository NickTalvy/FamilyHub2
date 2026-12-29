// Google OAuth callback. JWT verification must be OFF for this function only,
// because Google redirects the browser here with no Supabase login header.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

function redirect(url: string) {
  return new Response(null, { status: 302, headers: { Location: url } });
}

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID") || "";
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
  const url = new URL(req.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const admin = createClient(supabaseUrl, service);

  const fail = (returnTo: string, reason: string) =>
    redirect(returnTo + (returnTo.includes("?") ? "&" : "?") + "google=error&reason=" + encodeURIComponent(reason));

  if (!code || !state) return new Response("Missing Google sign-in details", { status: 400 });

  const { data: row } = await admin.from("google_oauth_states").select("*").eq("state", state).maybeSingle();
  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    return new Response("This Google connect link expired. Go back to Settings and try again.", { status: 400 });
  }

  const redirectUri = supabaseUrl + "/functions/v1/family-events-oauth";
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const token = await tokenRes.json();
  if (!tokenRes.ok || !token.refresh_token) {
    return fail(row.return_to, token.error_description || "Google did not return a refresh token");
  }

  let calendarId = "";
  let calendarSummary = "Family";
  const listRes = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", {
    headers: { Authorization: "Bearer " + token.access_token },
  });
  if (listRes.ok) {
    const list = await listRes.json();
    const items = list.items || [];
    const family = items.find((c: { summary?: string }) => (c.summary || "").toLowerCase() === "family") || items[0];
    if (family) {
      calendarId = family.id;
      calendarSummary = family.summary || "Family";
    }
  }

  await admin.from("google_oauth").upsert({
    household_id: row.household_id,
    refresh_token: token.refresh_token,
    calendar_id: calendarId || null,
    calendar_summary: calendarSummary,
    connected_at: new Date().toISOString(),
  });
  await admin.from("google_oauth_states").delete().eq("state", state);
  return redirect(row.return_to + (row.return_to.includes("?") ? "&" : "?") + "google=connected");
});

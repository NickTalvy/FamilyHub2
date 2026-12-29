// Hub event sync to Google Calendar. JWT verification must stay ON.
// The Google refresh token never leaves this function.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const COLORS: Record<string, string> = { nick: "9", sarah: "11", charlotte: "3", collin: "10", family: "5" };

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function googleTitle(assignee: string, title: string, personName: string) {
  if (!assignee || assignee === "family") return title;
  return (personName || assignee) + ": " + title;
}

async function hideGoogleCopy(
  admin: ReturnType<typeof createClient>,
  householdId: string,
  googleEventId: string | null | undefined,
) {
  if (!googleEventId) return;
  await admin.from("hub_google_tombstones").upsert({
    household_id: householdId,
    google_event_id: googleEventId,
    hidden_until: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
  }).then(() => {}, () => {});
}

async function invalidateFeedCache(admin: ReturnType<typeof createClient>, householdId: string) {
  await admin.from("calendar_feed_cache").delete().eq("household_id", householdId).then(() => {}, () => {});
}

function googleGone(status: number) {
  return status === 404 || status === 410;
}

async function deleteGoogleEvent(token: string, calendarId: string, googleEventId: string) {
  const del = await fetch(
    "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(calendarId) + "/events/" + encodeURIComponent(googleEventId),
    { method: "DELETE", headers: { Authorization: "Bearer " + token } },
  );
  // 204 is success. 404/410 means this calendar has no such event.
  console.log("google delete", del.status, googleEventId ? "event" : "missing-id");
  if (del.ok || del.status === 204 || googleGone(del.status)) return del.status;
  let detail = "";
  try {
    const body = await del.json();
    detail = body?.error?.message || "";
  } catch {
    detail = "";
  }
  console.error("google delete failed", del.status, detail || "Google could not delete the event");
  throw new Error(detail || "Google could not delete the event");
}

function refuseForeignDelete(
  writeCalendarId: string,
  ev: { id?: string; google_event_id?: string | null; google_calendar_id?: string | null },
  body: { google_event_id?: string; google_calendar_id?: string },
) {
  if (!ev.id) throw new Error("Only hub events can be deleted from Google");
  const requestedCalendar = String(body.google_calendar_id || "");
  const storedCalendar = String(ev.google_calendar_id || "");
  if (requestedCalendar && requestedCalendar !== writeCalendarId) {
    throw new Error("The hub can delete events only on the calendar it writes to");
  }
  if (storedCalendar && storedCalendar !== writeCalendarId) {
    throw new Error("The hub can delete events only on the calendar it writes to");
  }
  const requestedId = String(body.google_event_id || "");
  const storedId = String(ev.google_event_id || "");
  if (requestedId && storedId && requestedId !== storedId) {
    throw new Error("That Google event does not belong to this hub event");
  }
  if (requestedId && !storedId) {
    throw new Error("That Google event does not belong to a hub event");
  }
}

async function deleteHubEventFromGoogle(
  admin: ReturnType<typeof createClient>,
  householdId: string,
  token: string,
  writeCalendarId: string,
  ev: { id?: string; google_event_id?: string | null; google_calendar_id?: string | null },
  body: { google_event_id?: string; google_calendar_id?: string },
) {
  refuseForeignDelete(writeCalendarId, ev, body);
  const googleEventId = String(ev.google_event_id || "");
  if (ev.id) {
    await admin.from("hub_events").update({
      sync_status: "pending_delete",
      sync_error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", ev.id).eq("household_id", householdId).then(() => {}, () => {});
  }
  if (googleEventId) {
    if (!writeCalendarId) throw new Error("Pick which Google calendar to write to");
    const status = await deleteGoogleEvent(token, writeCalendarId, googleEventId);
    if (!googleGone(status) && status !== 204 && status !== 200) {
      throw new Error("Google could not delete the event");
    }
    await hideGoogleCopy(admin, householdId, googleEventId);
  }
  if (ev.id) await admin.from("hub_events").delete().eq("id", ev.id).eq("household_id", householdId);
  await invalidateFeedCache(admin, householdId);
  return googleEventId || null;
}

function payload(ev: Record<string, string | boolean | null>, personName: string) {
  const assignee = String(ev.assignee || "family");
  const body: Record<string, unknown> = {
    summary: googleTitle(assignee, String(ev.title || ""), personName),
    description: String(ev.notes || ""),
    colorId: COLORS[assignee] || COLORS.family,
  };
  if (ev.all_day) {
    const start = String(ev.start_date);
    const inclusiveEnd = String(ev.end_date || start);
    const [y, m, d] = inclusiveEnd.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    body.start = { date: start };
    body.end = { date: next };
  } else {
    body.start = { dateTime: ev.starts_at, timeZone: "America/New_York" };
    body.end = { dateTime: ev.ends_at || ev.starts_at, timeZone: "America/New_York" };
  }
  if (ev.repeat_rule === "weekly") body.recurrence = ["RRULE:FREQ=WEEKLY"];
  if (ev.repeat_rule === "monthly") body.recurrence = ["RRULE:FREQ=MONTHLY"];
  if (ev.repeat_rule === "yearly") body.recurrence = ["RRULE:FREQ=YEARLY"];
  return body;
}

async function accessToken(refresh: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("GOOGLE_CLIENT_ID") || "",
      client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") || "",
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error(data.error_description || "Google login expired. Connect Google again.");
  return data.access_token as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";
    if (!auth) return json({ error: "Sign in required" }, 401);

    const userClient = createClient(supabaseUrl, anon, { global: { headers: { Authorization: auth } } });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) return json({ error: "Sign in required" }, 401);

    const admin = createClient(supabaseUrl, service);
    const { data: member } = await admin.from("members").select("id,household_id,role").eq("user_id", userData.user.id).maybeSingle();
    if (!member || member.role !== "parent") return json({ error: "Only a parent can change Google Calendar" }, 403);

    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action = body.action || "sync";

    if (action === "oauth-start") {
      const clientId = Deno.env.get("GOOGLE_CLIENT_ID") || "";
      if (!clientId) return json({ error: "Google client ID is not set in Supabase secrets" }, 500);
      const state = crypto.randomUUID();
      const returnTo = String(body.return_to || "");
      if (!/^https:\/\/nicktalvy\.github\.io\/FamilyHub2\/?/.test(returnTo) && !/^http:\/\/localhost:\d+\/?/.test(returnTo)) {
        return json({ error: "Return address is not allowed" }, 400);
      }
      await admin.from("google_oauth_states").insert({
        state,
        household_id: member.household_id,
        user_id: userData.user.id,
        return_to: returnTo,
        expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      });
      const redirectUri = supabaseUrl + "/functions/v1/family-events-oauth";
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly");
      url.searchParams.set("access_type", "offline");
      url.searchParams.set("prompt", "consent");
      url.searchParams.set("state", state);
      return json({ url: url.toString() });
    }

    const { data: conn } = await admin.from("google_oauth").select("refresh_token,calendar_id,calendar_summary").eq("household_id", member.household_id).maybeSingle();

    if (action === "status") {
      return json({ connected: !!conn, calendar_id: conn?.calendar_id || null, calendar_summary: conn?.calendar_summary || null });
    }

    if (!conn) return json({ error: "Connect Google in Settings first" }, 400);
    const token = await accessToken(conn.refresh_token);

    if (action === "list-calendars") {
      const res = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", {
        headers: { Authorization: "Bearer " + token },
      });
      const data = await res.json();
      if (!res.ok) return json({ error: data.error?.message || "Could not list calendars" }, 502);
      return json({
        calendars: (data.items || []).map((c: { id: string; summary: string }) => ({ id: c.id, summary: c.summary })),
        calendar_id: conn.calendar_id,
      });
    }

    if (action === "set-calendar") {
      await admin.from("google_oauth").update({
        calendar_id: body.calendar_id,
        calendar_summary: body.calendar_summary || "",
      }).eq("household_id", member.household_id);
      return json({ ok: true });
    }

    if (action === "disconnect") {
      await admin.from("google_oauth").delete().eq("household_id", member.household_id);
      return json({ ok: true });
    }

    const calendarId = conn.calendar_id;
    if (!calendarId) return json({ error: "Pick which Google calendar to write to" }, 400);

    if (action === "delete-google") {
      return json({ error: "Google feed events are read-only" }, 403);
    }

    if (action === "delete") {
      const eventId = String(body.event_id || body.delete_id || "");
      if (!eventId) return json({ error: "Hub event was not found for Google delete" }, 404);
      const found = await admin.from("hub_events").select("id,google_event_id,google_calendar_id").eq("household_id", member.household_id).eq("id", eventId).maybeSingle();
      if (!found.data) return json({ error: "Only hub events can be deleted from Google" }, 403);
      const ev = found.data;
      try {
        refuseForeignDelete(calendarId, ev, body);
      } catch (err) {
        return json({ error: err instanceof Error ? err.message : "Delete refused" }, 403);
      }
      try {
        const googleEventId = await deleteHubEventFromGoogle(admin, member.household_id, token, calendarId, ev, body);
        return json({ ok: true, deleted: true, google_event_id: googleEventId, results: [{ id: eventId, ok: true, deleted: true, google_event_id: googleEventId }] });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Google could not delete the event";
        await admin.from("hub_events").update({
          sync_status: "pending_delete",
          sync_error: message,
          updated_at: new Date().toISOString(),
        }).eq("id", ev.id);
        return json({ error: message, pending_delete: true }, 502);
      }
    }

    let query = admin.from("hub_events").select("*").eq("household_id", member.household_id);
    if (body.event_id) query = query.eq("id", body.event_id);
    else query = query.in("sync_status", ["pending", "error", "pending_delete"]);
    const { data: events, error: eventsError } = await query;
    if (eventsError) {
      console.error("hub event lookup failed", eventsError.message);
      return json({ error: "Could not read hub events" }, 500);
    }
    if (body.event_id && !(events || []).length && !body.delete_id) {
      console.error("hub event missing for sync", body.event_id);
      return json({ error: "Hub event was not found for Google sync" }, 404);
    }
    const results = [];
    let wroteGoogle = false;

    for (const ev of events || []) {
      const { data: person } = await admin.from("members").select("display_name").eq("household_id", member.household_id).eq("color_key", ev.assignee).maybeSingle();
      const personName = ev.assignee === "family" ? "Family" : person?.display_name || ev.assignee;
      try {
        if ((body.delete_id && body.delete_id === ev.id) || ev.sync_status === "pending_delete") {
          const googleEventId = await deleteHubEventFromGoogle(admin, member.household_id, token, calendarId, ev, body);
          wroteGoogle = true;
          results.push({ id: ev.id, ok: true, deleted: true, google_event_id: googleEventId });
          continue;
        }

        const googleBody = payload(ev, personName);
        let googleId = ev.google_event_id as string | null;
        const endpoint = "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(calendarId) + "/events";
        const res = await fetch(googleId ? endpoint + "/" + encodeURIComponent(googleId) : endpoint, {
          method: googleId ? "PATCH" : "POST",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify(googleBody),
        });
        const saved = await res.json();
        console.log("google write", googleId ? "PATCH" : "POST", res.status, ev.id);
        if (!res.ok) {
          console.error("google write failed", res.status, saved.error?.message || "Google write failed");
          throw new Error(saved.error?.message || "Google write failed");
        }
        if (googleId && saved.id && saved.id !== googleId) {
          throw new Error("Google returned a different event id. The original event was left unchanged.");
        }
        googleId = saved.id || googleId;
        await admin.from("hub_events").update({
          google_event_id: googleId,
          google_calendar_id: calendarId,
          sync_status: "synced",
          sync_error: null,
          updated_at: new Date().toISOString(),
        }).eq("id", ev.id);
        wroteGoogle = true;
        results.push({ id: ev.id, ok: true, google_event_id: googleId });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Google write failed";
        const deleting = (body.delete_id && body.delete_id === ev.id) || ev.sync_status === "pending_delete";
        await admin.from("hub_events").update({
          sync_status: deleting ? "pending_delete" : "error",
          sync_error: message,
          updated_at: new Date().toISOString(),
        }).eq("id", ev.id);
        results.push({ id: ev.id, ok: false, error: message });
      }
    }

    if (body.delete_id && !(events || []).some((e) => e.id === body.delete_id)) {
      return json({ error: "Only hub events can be deleted from Google" }, 403);
    }

    if (wroteGoogle) await invalidateFeedCache(admin, member.household_id);

    const failed = results.filter((row) => row && row.ok === false);
    if (failed.length) {
      console.error("hub event sync failed", failed.map((row) => row.error).join("; "));
      return json({ error: failed[0].error || "Google sync failed", results }, 502);
    }
    return json({ results });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Sync failed" }, 500);
  }
});

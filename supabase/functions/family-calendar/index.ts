// Family Hub v2 · Phase 2
// Fetches Google secret iCal feeds, expands only the visible window, returns JSON.
// Secret URLs never leave this function.
// Written to stay under the Supabase free-plan CPU limit on large calendars.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

const CACHE_MS = 10 * 60 * 1000;
const MAX_EVENTS_PER_FEED = 1500;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function allowedIcsUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return host === "calendar.google.com" || host.endsWith(".google.com");
  } catch {
    return false;
  }
}

function unfold(ics: string) {
  return ics.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function nthSunday(year: number, month: number, n: number) {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + (n - 1) * 7;
}

// America/New_York offset without Intl. DST: 2nd Sunday March to 1st Sunday November.
function nyOffsetMs(year: number, month: number, day: number, hour: number) {
  const start = nthSunday(year, 3, 2);
  const end = nthSunday(year, 11, 1);
  let dst = false;
  if (month > 3 && month < 11) dst = true;
  else if (month === 3 && (day > start || (day === start && hour >= 2))) dst = true;
  else if (month === 11 && (day < end || (day === end && hour < 2))) dst = true;
  return (dst ? -4 : -5) * 3600000;
}

function pad(n: number) {
  return n < 10 ? "0" + n : String(n);
}

function ymdUtc(ms: number) {
  const d = new Date(ms);
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
}

function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return ymdUtc(Date.UTC(y, m - 1, d + n));
}

function daysBetween(a: string, b: string) {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

function weekday(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Sun
}

function nyWallToUtcMs(dateIso: string, hour: number, minute: number) {
  const [y, m, d] = dateIso.split("-").map(Number);
  return Date.UTC(y, m - 1, d, hour, minute) - nyOffsetMs(y, m, d, hour);
}

function nyDateFromUtcMs(ms: number) {
  // Convert UTC instant to NY calendar date with the offset at that instant.
  let guess = new Date(ms - 5 * 3600000);
  const y = guess.getUTCFullYear();
  const m = guess.getUTCMonth() + 1;
  const d = guess.getUTCDate();
  const off = nyOffsetMs(y, m, d, guess.getUTCHours());
  guess = new Date(ms + off);
  return guess.getUTCFullYear() + "-" + pad(guess.getUTCMonth() + 1) + "-" + pad(guess.getUTCDate());
}

type Stamp = { allDay: boolean; date: string; hour: number; minute: number; utcMs: number };

function parseStamp(value: string, params: string): Stamp {
  const allDay = params.includes("VALUE=DATE") || /^\d{8}$/.test(value);
  const y = +value.slice(0, 4);
  const m = +value.slice(4, 6);
  const d = +value.slice(6, 8);
  const date = value.slice(0, 4) + "-" + value.slice(4, 6) + "-" + value.slice(6, 8);
  if (allDay) {
    return { allDay: true, date, hour: 0, minute: 0, utcMs: nyWallToUtcMs(date, 0, 0) };
  }
  const hour = +value.slice(9, 11) || 0;
  const minute = +value.slice(11, 13) || 0;
  if (value.endsWith("Z")) {
    const utcMs = Date.UTC(y, m - 1, d, hour, minute, +value.slice(13, 15) || 0);
    return { allDay: false, date: nyDateFromUtcMs(utcMs), hour, minute, utcMs };
  }
  return { allDay: false, date, hour, minute, utcMs: nyWallToUtcMs(date, hour, minute) };
}

function lineValue(block: string, key: string) {
  const token = "\n" + key;
  let i = block.indexOf(token);
  if (i < 0 && block.startsWith(key)) i = -1;
  else if (i >= 0) i += 1;
  if (i < 0) return null;
  const end = block.indexOf("\n", i);
  const line = block.slice(i, end < 0 ? block.length : end);
  const colon = line.indexOf(":");
  if (colon < 0) return null;
  return { params: line.slice(0, colon).toUpperCase(), value: line.slice(colon + 1).trim() };
}

function allLineValues(block: string, key: string) {
  const out: { params: string; value: string }[] = [];
  let from = 0;
  while (from < block.length) {
    const i = block.indexOf(key, from);
    if (i < 0) break;
    if (i > 0 && block[i - 1] !== "\n") {
      from = i + key.length;
      continue;
    }
    const end = block.indexOf("\n", i);
    const line = block.slice(i, end < 0 ? block.length : end);
    const colon = line.indexOf(":");
    if (colon > 0) out.push({ params: line.slice(0, colon).toUpperCase(), value: line.slice(colon + 1).trim() });
    from = i + key.length;
  }
  return out;
}

const BYDAY: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function parseRrule(rule: string) {
  const out: Record<string, string> = {};
  for (const part of rule.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0) out[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1);
  }
  return out;
}

type OutEvent = {
  id: string;
  feed_id: string;
  title: string;
  person_key: string;
  all_day: boolean;
  start: string;
  end: string;
  date: string;
  location?: string;
  description?: string;
};

function icsText(value: string) {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function pushOcc(
  out: OutEvent[],
  feed: { id: string; person_key: string },
  uid: string,
  title: string,
  startMs: number,
  endMs: number,
  allDay: boolean,
  date: string,
  windowStart: number,
  windowEnd: number,
  location: string,
  description: string,
) {
  if (endMs < windowStart || startMs > windowEnd) return;
  if (out.length >= MAX_EVENTS_PER_FEED) return;
  const row: OutEvent = {
    id: feed.id + ":" + uid + ":" + startMs,
    feed_id: feed.id,
    title,
    person_key: feed.person_key,
    all_day: allDay,
    start: new Date(startMs).toISOString(),
    end: new Date(endMs).toISOString(),
    date,
  };
  if (location) row.location = location;
  if (description) row.description = description;
  out.push(row);
}

function expandBlock(
  block: string,
  feed: { id: string; person_key: string },
  windowStart: number,
  windowEnd: number,
  windowStartDate: string,
  windowEndDate: string,
  overrides: Set<string>,
  out: OutEvent[],
) {
  const startLine = lineValue(block, "DTSTART");
  if (!startLine) return;
  const start = parseStamp(startLine.value, startLine.params);
  const endLine = lineValue(block, "DTEND");
  const end = endLine ? parseStamp(endLine.value, endLine.params) : null;
  const duration = end ? Math.max(0, end.utcMs - start.utcMs) : start.allDay ? 86400000 : 3600000;
  const rruleLine = lineValue(block, "RRULE");
  const uid = lineValue(block, "UID")?.value || "event";
  const title = icsText(lineValue(block, "SUMMARY")?.value || "Event").replace(/\n/g, " ");
  const location = icsText(lineValue(block, "LOCATION")?.value || "");
  const description = icsText(lineValue(block, "DESCRIPTION")?.value || "");
  const recLine = lineValue(block, "RECURRENCE-ID");
  const recurrenceId = recLine ? parseStamp(recLine.value, recLine.params).utcMs : null;

  const ex = new Set<string>();
  for (const exLine of allLineValues(block, "EXDATE")) {
    for (const piece of exLine.value.split(",")) {
      const st = parseStamp(piece, exLine.params);
      ex.add(st.allDay ? st.date : String(st.utcMs));
    }
  }

  const emit = (date: string, hour: number, minute: number) => {
    const startMs = start.allDay ? nyWallToUtcMs(date, 0, 0) : nyWallToUtcMs(date, hour, minute);
    if (ex.has(date) || ex.has(String(startMs))) return;
    if (!recurrenceId && overrides.has(uid + "|" + startMs)) return;
    pushOcc(out, feed, uid, title, startMs, startMs + duration, start.allDay, date, windowStart, windowEnd, location, description);
  };

  if (!rruleLine) {
    if (start.utcMs + duration < windowStart || start.utcMs > windowEnd) return;
    emit(start.date, start.hour, start.minute);
    return;
  }

  const rule = parseRrule(rruleLine.value);
  const freq = (rule.FREQ || "DAILY").toUpperCase();
  const interval = Math.max(1, parseInt(rule.INTERVAL || "1", 10) || 1);
  const count = rule.COUNT ? parseInt(rule.COUNT, 10) : 0;
  const untilMs = rule.UNTIL ? parseStamp(rule.UNTIL, "").utcMs : 0;
  if (untilMs && untilMs < windowStart) return;

  const byday = (rule.BYDAY || "")
    .split(",")
    .map((d) => BYDAY[d.replace(/[^A-Z]/g, "")])
    .filter((n) => n !== undefined);

  // Walk only the visible window, not from DTSTART.
  let seen = 0;
  const hardEnd = untilMs ? Math.min(windowEnd, untilMs) : windowEnd;
  let cursor = start.date;
  if (cursor < windowStartDate) {
    if (freq === "DAILY") {
      const delta = daysBetween(start.date, windowStartDate);
      const skip = Math.floor(delta / interval) * interval;
      cursor = addDays(start.date, Math.max(0, skip));
      if (count) seen = Math.floor(skip / interval);
    } else if (freq === "WEEKLY") {
      cursor = windowStartDate;
      // COUNT before the window is computed below only when needed.
    } else {
      cursor = windowStartDate.slice(0, 8) + (freq === "YEARLY" ? start.date.slice(5) : start.date.slice(8));
      if (cursor < windowStartDate) {
        if (freq === "MONTHLY") {
          const [y, m] = windowStartDate.split("-").map(Number);
          cursor = y + "-" + pad(m) + "-" + start.date.slice(8);
        } else {
          cursor = windowStartDate.slice(0, 4) + start.date.slice(4);
        }
      }
    }
  }

  if (count && freq === "WEEKLY") {
    // Count weekly hits from DTSTART up to the window, cheaply by week.
    let d = start.date;
    while (d < windowStartDate && seen < count) {
      const wd = weekday(d);
      const weeks = Math.floor(daysBetween(start.date, d) / 7);
      const match = byday.length ? byday.includes(wd) : wd === weekday(start.date);
      if (match && weeks % interval === 0) seen++;
      d = addDays(d, 1);
      if (daysBetween(start.date, d) > 4000) break;
    }
    if (seen >= count) return;
  }

  for (let i = 0; i < 80; i++) {
    if (cursor > windowEndDate) break;
    if (count && seen >= count) break;
    const startMs = start.allDay ? nyWallToUtcMs(cursor, 0, 0) : nyWallToUtcMs(cursor, start.hour, start.minute);
    if (startMs > hardEnd) break;

    let include = false;
    if (cursor >= start.date) {
      if (freq === "DAILY") include = daysBetween(start.date, cursor) % interval === 0;
      else if (freq === "WEEKLY") {
        const weeks = Math.floor(daysBetween(start.date, cursor) / 7);
        const wd = weekday(cursor);
        include = weeks % interval === 0 && (byday.length ? byday.includes(wd) : wd === weekday(start.date));
      } else if (freq === "MONTHLY") include = cursor.slice(8) === start.date.slice(8);
      else if (freq === "YEARLY") include = cursor.slice(5) === start.date.slice(5);
    }

    if (include) {
      const before = out.length;
      emit(cursor, start.hour, start.minute);
      if (out.length > before || ex.has(cursor)) seen++;
      else seen++;
    }

    if (freq === "DAILY") cursor = addDays(cursor, interval);
    else if (freq === "WEEKLY") cursor = addDays(cursor, 1);
    else if (freq === "MONTHLY") {
      const [y, m] = cursor.split("-").map(Number);
      const nm = m + interval;
      cursor = (y + Math.floor((nm - 1) / 12)) + "-" + pad(((nm - 1) % 12) + 1) + "-" + start.date.slice(8);
    } else cursor = String(+cursor.slice(0, 4) + interval) + cursor.slice(4);
  }
}

export function parseFeed(
  ics: string,
  feed: { id: string; person_key: string },
  windowStart: number,
  windowEnd: number,
) {
  const text = unfold(ics);
  const windowStartDate = nyDateFromUtcMs(windowStart);
  const windowEndDate = nyDateFromUtcMs(windowEnd);
  const blocks: string[] = [];
  let from = 0;
  while (from < text.length) {
    const a = text.indexOf("BEGIN:VEVENT", from);
    if (a < 0) break;
    const b = text.indexOf("END:VEVENT", a);
    if (b < 0) break;
    blocks.push(text.slice(a, b));
    from = b + 10;
  }

  const overrides = new Set<string>();
  for (const block of blocks) {
    const rec = lineValue(block, "RECURRENCE-ID");
    const uid = lineValue(block, "UID")?.value;
    if (rec && uid) overrides.add(uid + "|" + parseStamp(rec.value, rec.params).utcMs);
  }

  const out: OutEvent[] = [];
  for (const block of blocks) {
    expandBlock(block, feed, windowStart, windowEnd, windowStartDate, windowEndDate, overrides, out);
    if (out.length >= MAX_EVENTS_PER_FEED) break;
  }
  return out;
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
    const { data: member, error: memErr } = await admin
      .from("members")
      .select("id,household_id,role")
      .eq("user_id", userData.user.id)
      .maybeSingle();
    if (memErr || !member) return json({ error: "This login is not in the family" }, 403);

    const { data: feeds, error: feedErr } = await admin
      .from("calendar_feeds")
      .select("id,label,person_key,ics_url,active,sort_order")
      .eq("household_id", member.household_id)
      .eq("active", true)
      .order("sort_order");
    if (feedErr) return json({ error: "Could not read calendar settings" }, 500);

    const now = Date.now();
    const windowStart = now - 7 * 86400000;
    const windowEnd = now + 42 * 86400000;
    const events: OutEvent[] = [];
    const feedStatus: unknown[] = [];

    const cacheRes = await admin
      .from("calendar_feed_cache")
      .select("feed_id,fetched_at,ok,error,events")
      .eq("household_id", member.household_id);
    const cached = cacheRes.error ? [] : cacheRes.data || [];

    const cacheById = new Map(cached.map((row) => [row.feed_id, row]));

    await Promise.all((feeds || []).map(async (feed) => {
      const hit = cacheById.get(feed.id);
      if (hit && now - new Date(hit.fetched_at).getTime() < CACHE_MS) {
        if (hit.ok) events.push(...((hit.events || []) as OutEvent[]));
        feedStatus.push({
          id: feed.id,
          label: feed.label,
          person_key: feed.person_key,
          ok: hit.ok,
          error: hit.error || undefined,
        });
        return;
      }

      let ok = false;
      let error = "";
      let parsed: OutEvent[] = [];
      try {
        if (!allowedIcsUrl(feed.ics_url)) throw new Error("That calendar address is not a Google iCal link");
        const res = await fetch(feed.ics_url, { headers: { "User-Agent": "FamilyHub/2" } });
        if (!res.ok) throw new Error("Google did not return the calendar");
        const ics = await res.text();
        parsed = parseFeed(ics, feed, windowStart, windowEnd);
        ok = true;
        events.push(...parsed);
      } catch (err) {
        error = err instanceof Error ? err.message : "Could not read this calendar";
        if (hit?.ok && Array.isArray(hit.events)) events.push(...(hit.events as OutEvent[]));
      }

      feedStatus.push({ id: feed.id, label: feed.label, person_key: feed.person_key, ok, error: error || undefined });
      await admin.from("calendar_feed_cache").upsert({
        feed_id: feed.id,
        household_id: member.household_id,
        fetched_at: new Date().toISOString(),
        ok,
        error: error || null,
        events: ok ? parsed : hit?.events || [],
      }).then(() => {}, () => {});
    }));

    return json({ events, feeds: feedStatus, fetched_at: new Date().toISOString() });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Calendar sync failed" }, 500);
  }
});

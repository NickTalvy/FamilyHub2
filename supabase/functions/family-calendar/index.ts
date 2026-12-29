// Family Hub v2 · Phase 2
// Fetches Google secret iCal feeds on the server, expands repeats, returns JSON.
// Secret URLs never leave this function.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

const TZ = "America/New_York";
const CACHE_MS = 8 * 60 * 1000;
const cache = new Map<string, { at: number; body: unknown }>();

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

function parseLine(line: string) {
  const idx = line.indexOf(":");
  if (idx < 0) return null;
  const left = line.slice(0, idx);
  const value = line.slice(idx + 1);
  const parts = left.split(";");
  const name = parts[0].toUpperCase();
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1);
  }
  return { name, params, value };
}

function nyWallToUtc(dateIso: string, hm: string) {
  const want = dateIso + "T" + hm;
  let t = Date.parse(dateIso + "T" + hm + ":00Z");
  for (let i = 0; i < 4; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date(t));
    const map: Record<string, string> = {};
    for (const x of parts) map[x.type] = x.value;
    const hour = map.hour === "24" ? "00" : map.hour;
    const got = `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
    const deltaMin = (Date.parse(want + ":00Z") - Date.parse(got + ":00Z")) / 60000;
    if (!deltaMin) break;
    t += deltaMin * 60000;
  }
  return new Date(t);
}

function parseIcsDate(value: string, params: Record<string, string>) {
  const allDay = params.VALUE === "DATE" || /^\d{8}$/.test(value);
  if (allDay) {
    const y = value.slice(0, 4);
    const m = value.slice(4, 6);
    const d = value.slice(6, 8);
    return { allDay: true, date: `${y}-${m}-${d}`, instant: nyWallToUtc(`${y}-${m}-${d}`, "00:00") };
  }
  const y = value.slice(0, 4);
  const m = value.slice(4, 6);
  const d = value.slice(6, 8);
  const hh = value.slice(9, 11) || "00";
  const mm = value.slice(11, 13) || "00";
  const date = `${y}-${m}-${d}`;
  if (value.endsWith("Z")) {
    return { allDay: false, date, instant: new Date(Date.UTC(+y, +m - 1, +d, +hh, +mm, +(value.slice(13, 15) || "0"))) };
  }
  // TZID or floating times are treated as America/New_York for this family hub.
  return { allDay: false, date, instant: nyWallToUtc(date, `${hh}:${mm}`) };
}

function ymdInNy(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function addDays(iso: string, n: number) {
  const dt = new Date(iso + "T12:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

function weekdayNy(iso: string) {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: TZ }).format(new Date(iso + "T12:00:00Z"));
}

const BYDAY: Record<string, string> = { SU: "Sun", MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat" };

type ParsedEvent = {
  uid: string;
  summary: string;
  start: ReturnType<typeof parseIcsDate>;
  end: ReturnType<typeof parseIcsDate> | null;
  rrule: string | null;
  exdates: string[];
  recurrenceId: string | null;
};

function parseEvents(ics: string): ParsedEvent[] {
  const lines = unfold(ics).split("\n");
  const events: ParsedEvent[] = [];
  let cur: Record<string, { params: Record<string, string>; value: string }[]> | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (line === "BEGIN:VEVENT") {
      cur = {};
      continue;
    }
    if (line === "END:VEVENT" && cur) {
      const startLine = cur.DTSTART?.[0];
      if (startLine) {
        const start = parseIcsDate(startLine.value, startLine.params);
        const endLine = cur.DTEND?.[0];
        const end = endLine ? parseIcsDate(endLine.value, endLine.params) : null;
        const exdates: string[] = [];
        for (const ex of cur.EXDATE || []) {
          for (const piece of ex.value.split(",")) {
            const parsed = parseIcsDate(piece, ex.params);
            exdates.push(parsed.allDay ? parsed.date : parsed.instant.toISOString());
          }
        }
        events.push({
          uid: cur.UID?.[0]?.value || crypto.randomUUID(),
          summary: (cur.SUMMARY?.[0]?.value || "Event").replace(/\\,/g, ",").replace(/\\n/g, " "),
          start,
          end,
          rrule: cur.RRULE?.[0]?.value || null,
          exdates,
          recurrenceId: cur["RECURRENCE-ID"]?.[0]
            ? parseIcsDate(cur["RECURRENCE-ID"][0].value, cur["RECURRENCE-ID"][0].params).instant.toISOString()
            : null,
        });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const parsed = parseLine(line);
    if (!parsed) continue;
    cur[parsed.name] = cur[parsed.name] || [];
    cur[parsed.name].push({ params: parsed.params, value: parsed.value });
  }
  return events;
}

function parseRrule(rule: string) {
  const out: Record<string, string> = {};
  for (const part of rule.split(";")) {
    const [k, v] = part.split("=");
    if (k && v) out[k.toUpperCase()] = v;
  }
  return out;
}

function expandEvent(ev: ParsedEvent, windowStart: Date, windowEnd: Date) {
  const durationMs = ev.end
    ? Math.max(0, ev.end.instant.getTime() - ev.start.instant.getTime())
    : ev.start.allDay
    ? 24 * 3600 * 1000
    : 60 * 60 * 1000;
  const occurrences: { start: Date; end: Date; allDay: boolean; date: string }[] = [];

  const pushIfVisible = (start: Date, date: string) => {
    const end = new Date(start.getTime() + durationMs);
    if (end < windowStart || start > windowEnd) return;
    const key = ev.start.allDay ? date : start.toISOString();
    if (ev.exdates.includes(key) || ev.exdates.includes(date)) return;
    occurrences.push({ start, end, allDay: ev.start.allDay, date });
  };

  if (!ev.rrule) {
    pushIfVisible(ev.start.instant, ev.start.date);
    return occurrences;
  }

  const rule = parseRrule(ev.rrule);
  const freq = (rule.FREQ || "DAILY").toUpperCase();
  const interval = Math.max(1, parseInt(rule.INTERVAL || "1", 10) || 1);
  const count = rule.COUNT ? parseInt(rule.COUNT, 10) : 0;
  const until = rule.UNTIL ? parseIcsDate(rule.UNTIL, {}).instant : null;
  const byday = (rule.BYDAY || "")
    .split(",")
    .map((d) => BYDAY[d.replace(/[^A-Z]/g, "")] )
    .filter(Boolean);

  let made = 0;
  let cursorDate = ev.start.date;
  const startHm = ev.start.allDay
    ? "00:00"
    : new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(ev.start.instant);

  for (let i = 0; i < 800; i++) {
    if (until && nyWallToUtc(cursorDate, "00:00") > until) break;
    const instant = ev.start.allDay ? nyWallToUtc(cursorDate, "00:00") : nyWallToUtc(cursorDate, startHm);
    if (instant > windowEnd && made > 0) break;

    let include = false;
    if (freq === "DAILY") include = true;
    else if (freq === "WEEKLY") {
      const wd = weekdayNy(cursorDate);
      include = byday.length ? byday.includes(wd) : wd === weekdayNy(ev.start.date);
    } else if (freq === "MONTHLY") include = cursorDate.slice(8) === ev.start.date.slice(8);
    else if (freq === "YEARLY") include = cursorDate.slice(5) === ev.start.date.slice(5);

    if (include) {
      const before = occurrences.length;
      pushIfVisible(instant, cursorDate);
      if (occurrences.length > before) made++;
      if (count && made >= count) break;
    }

    if (freq === "DAILY") cursorDate = addDays(cursorDate, interval);
    else if (freq === "WEEKLY") cursorDate = addDays(cursorDate, byday.length ? 1 : 7 * interval);
    else if (freq === "MONTHLY") {
      const [y, m] = cursorDate.split("-").map(Number);
      const nm = m + interval;
      const ny = y + Math.floor((nm - 1) / 12);
      const nmo = ((nm - 1) % 12) + 1;
      cursorDate = `${ny}-${String(nmo).padStart(2, "0")}-${ev.start.date.slice(8)}`;
    } else cursorDate = `${Number(cursorDate.slice(0, 4)) + interval}${cursorDate.slice(4)}`;
  }
  return occurrences;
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

    const cacheKey = member.household_id;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return json(hit.body);

    const { data: feeds, error: feedErr } = await admin
      .from("calendar_feeds")
      .select("id,label,person_key,ics_url,active,sort_order")
      .eq("household_id", member.household_id)
      .eq("active", true)
      .order("sort_order");
    if (feedErr) return json({ error: "Could not read calendar settings" }, 500);

    const now = new Date();
    const windowStart = new Date(now.getTime() - 7 * 86400000);
    const windowEnd = new Date(now.getTime() + 42 * 86400000);
    const events: unknown[] = [];
    const feedStatus: unknown[] = [];

    for (const feed of feeds || []) {
      if (!allowedIcsUrl(feed.ics_url)) {
        feedStatus.push({ id: feed.id, label: feed.label, person_key: feed.person_key, ok: false, error: "That calendar address is not a Google iCal link" });
        continue;
      }
      try {
        const res = await fetch(feed.ics_url, { headers: { "User-Agent": "FamilyHub/2" } });
        if (!res.ok) throw new Error("Google did not return the calendar");
        const ics = await res.text();
        const parsed = parseEvents(ics);
        const overrides = new Set(parsed.filter((e) => e.recurrenceId).map((e) => e.uid + "|" + e.recurrenceId));
        for (const ev of parsed) {
          const occs = expandEvent(ev, windowStart, windowEnd);
          for (const occ of occs) {
            if (!ev.recurrenceId && overrides.has(ev.uid + "|" + occ.start.toISOString())) continue;
            events.push({
              id: feed.id + ":" + ev.uid + ":" + occ.start.toISOString(),
              feed_id: feed.id,
              title: ev.summary,
              person_key: feed.person_key,
              all_day: occ.allDay,
              start: occ.start.toISOString(),
              end: occ.end.toISOString(),
              date: occ.allDay ? occ.date : ymdInNy(occ.start),
            });
          }
        }
        feedStatus.push({ id: feed.id, label: feed.label, person_key: feed.person_key, ok: true });
      } catch (err) {
        feedStatus.push({
          id: feed.id,
          label: feed.label,
          person_key: feed.person_key,
          ok: false,
          error: err instanceof Error ? err.message : "Could not read this calendar",
        });
      }
    }

    const body = { events, feeds: feedStatus, fetched_at: new Date().toISOString() };
    cache.set(cacheKey, { at: Date.now(), body });
    return json(body);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Calendar sync failed" }, 500);
  }
});

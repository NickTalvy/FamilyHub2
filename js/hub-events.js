/* Hub calendar events: expand repeats, hide Google duplicates, build titles. */
(function (global) {
  "use strict";

  var COLORS = { nick: "9", sarah: "11", charlotte: "3", collin: "10", family: "5" };

  function googleTitle(assignee, title, personName) {
    if (!assignee || assignee === "family") return title;
    return (personName || assignee) + ": " + title;
  }

  function colorId(assignee) {
    return COLORS[assignee] || COLORS.family;
  }

  function addDays(iso, n) {
    var p = iso.split("-").map(Number);
    var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return dt.toISOString().slice(0, 10);
  }

  function ymdInNy(iso) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date(iso));
  }

  function googleIdFromFeedEvent(feedEvent) {
    var raw = String((feedEvent && (feedEvent.google_event_id || feedEvent.uid || feedEvent.id)) || "");
    if (!raw) return "";
    var parts = raw.split(":");
    var uid = parts.length >= 3 ? parts.slice(1, -1).join(":") : raw;
    uid = uid.replace(/@google\.com$/i, "");
    return uid;
  }

  function idsMatch(feedId, googleId) {
    if (!feedId || !googleId) return false;
    var a = String(feedId);
    var b = String(googleId);
    if (a === b) return true;
    if (a.indexOf(b) >= 0) return true;
    var stripped = a.replace(/@google\.com$/i, "");
    if (stripped === b || stripped.indexOf(b + "_") === 0) return true;
    return false;
  }

  function expandHubEvent(ev, windowStart, windowEnd) {
    var out = [];
    if (!ev) return out;
    if (ev.all_day && !ev.start_date) return out;
    if (!ev.all_day && (!ev.starts_at || isNaN(new Date(ev.starts_at).getTime()))) return out;
    var startDate = ev.all_day ? ev.start_date : ymdInNy(ev.starts_at);
    var durationMs = ev.all_day
      ? 86400000
      : Math.max(0, new Date(ev.ends_at || ev.starts_at) - new Date(ev.starts_at));
    function push(date) {
      var startMs = ev.all_day ? Date.parse(date + "T12:00:00Z") : new Date(ev.starts_at).getTime() + (Date.parse(date + "T12:00:00Z") - Date.parse(startDate + "T12:00:00Z"));
      if (!ev.all_day) {
        var base = new Date(ev.starts_at);
        var shiftDays = Math.round((Date.parse(date + "T12:00:00Z") - Date.parse(startDate + "T12:00:00Z")) / 86400000);
        startMs = base.getTime() + shiftDays * 86400000;
      }
      var endMs = ev.all_day ? startMs + 86400000 : startMs + durationMs;
      if (endMs < windowStart || startMs > windowEnd) return;
      out.push({
        id: "hub:" + ev.id + ":" + date,
        hub_id: ev.id,
        google_event_id: ev.google_event_id || null,
        title: ev.title,
        person_key: ev.assignee || "family",
        all_day: !!ev.all_day,
        start: new Date(ev.all_day ? startMs : startMs).toISOString(),
        end: new Date(endMs).toISOString(),
        date: date,
        hub: true,
        sync_status: ev.sync_status || "pending",
        notes: ev.notes || ""
      });
    }
    if (!ev.repeat_rule) {
      push(startDate);
      return out;
    }
    var cursor = startDate;
    for (var i = 0; i < 80; i++) {
      if (Date.parse(cursor + "T12:00:00Z") > windowEnd + 86400000) break;
      push(cursor);
      if (ev.repeat_rule === "weekly") cursor = addDays(cursor, 7);
      else if (ev.repeat_rule === "monthly") {
        var parts = cursor.split("-").map(Number);
        var nm = parts[1] + 1;
        var ny = parts[0] + (nm > 12 ? 1 : 0);
        var nmo = nm > 12 ? 1 : nm;
        cursor = ny + "-" + String(nmo).padStart(2, "0") + "-" + String(parts[2]).padStart(2, "0");
      } else cursor = String(Number(cursor.slice(0, 4)) + 1) + cursor.slice(4);
    }
    return out;
  }

  function mergeCalendar(feedEvents, hubEvents, windowStart, windowEnd, hiddenGoogleIds) {
    var expanded = [];
    (hubEvents || []).forEach(function (ev) {
      expanded = expanded.concat(expandHubEvent(ev, windowStart, windowEnd));
    });
    var googleIds = [];
    expanded.forEach(function (e) {
      if (e.google_event_id) googleIds.push(e.google_event_id);
    });
    (hubEvents || []).forEach(function (ev) {
      if (ev.google_event_id) googleIds.push(ev.google_event_id);
    });
    Object.keys(hiddenGoogleIds || {}).forEach(function (gid) {
      if (hiddenGoogleIds[gid]) googleIds.push(gid);
    });
    var feeds = (feedEvents || []).filter(function (e) {
      var id = String(e.id || "");
      var extracted = googleIdFromFeedEvent(e);
      return !googleIds.some(function (gid) {
        return idsMatch(id, gid) || idsMatch(extracted, gid);
      });
    });
    return feeds.concat(expanded);
  }

  function googlePayload(ev, personName) {
    var body = {
      summary: googleTitle(ev.assignee, ev.title, personName),
      description: ev.notes || "",
      colorId: colorId(ev.assignee)
    };
    if (ev.all_day) {
      body.start = { date: ev.start_date };
      body.end = { date: addDays(ev.end_date || ev.start_date, 1) };
    } else {
      body.start = { dateTime: ev.starts_at, timeZone: "America/New_York" };
      body.end = { dateTime: ev.ends_at || ev.starts_at, timeZone: "America/New_York" };
    }
    if (ev.repeat_rule === "weekly") body.recurrence = ["RRULE:FREQ=WEEKLY"];
    if (ev.repeat_rule === "monthly") body.recurrence = ["RRULE:FREQ=MONTHLY"];
    if (ev.repeat_rule === "yearly") body.recurrence = ["RRULE:FREQ=YEARLY"];
    return body;
  }

  global.FamilyHubEvents = {
    googleTitle: googleTitle,
    colorId: colorId,
    expandHubEvent: expandHubEvent,
    mergeCalendar: mergeCalendar,
    googlePayload: googlePayload,
    googleIdFromFeedEvent: googleIdFromFeedEvent
  };
})(typeof window !== "undefined" ? window : globalThis);

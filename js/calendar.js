/* Family Hub v2 · Phase 2 calendar view. View only. */
(function (global) {
  "use strict";

  var H0 = 7, H1 = 21;

  function hoursOf(iso, tz) {
    var parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date(iso));
    var map = {};
    parts.forEach(function (p) { map[p.type] = p.value; });
    var h = parseInt(map.hour, 10);
    if (h === 24) h = 0;
    return h + parseInt(map.minute, 10) / 60;
  }

  function fmtHour(h) {
    var ap = h >= 12 ? "PM" : "AM";
    var hh = h % 12;
    if (hh === 0) hh = 12;
    return hh + " " + ap;
  }

  function fmtT(h) {
    var hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    var ap = hh >= 12 ? "p" : "a";
    var x = hh % 12;
    if (x === 0) x = 12;
    return x + (mm ? ":" + String(mm).padStart(2, "0") : "") + ap;
  }

  function demoEvents(helpers) {
    var today = helpers.ymd();
    var mon = helpers.startOfWeek(today);
    var rows = [];
    function add(dayOffset, startHm, endHm, title, person, allDay) {
      var date = helpers.addDays(mon, dayOffset);
      rows.push({
        id: "demo-" + rows.length,
        title: title,
        person_key: person,
        all_day: !!allDay,
        date: date,
        start: allDay ? helpers.nyWall(date, "00:00") : helpers.nyWall(date, startHm),
        end: allDay ? helpers.nyWall(helpers.addDays(date, 1), "00:00") : helpers.nyWall(date, endHm)
      });
    }
    add(0, "07:30", "08:15", "School drop-off", "sarah");
    add(0, "08:30", "17:00", "Work", "nick");
    rows[rows.length - 1].location = "Office";
    rows[rows.length - 1].description = "Bring the laptop";
    add(0, "15:05", "15:45", "School pickup", "sarah");
    add(0, "16:30", "17:30", "Collin · Karate", "collin");
    add(0, "17:30", "18:15", "Charlotte · Piano", "charlotte");
    add(0, "18:30", "19:30", "Family dinner", "family");
    add(1, "07:30", "08:15", "School drop-off", "nick");
    add(1, "10:00", "11:00", "Dentist cleaning", "sarah");
    add(1, "15:05", "15:45", "School pickup", "sarah");
    add(2, "13:00", "14:30", "Garden club meeting", "sarah");
    add(2, "17:30", "18:15", "Charlotte · Piano", "charlotte");
    add(3, "16:30", "17:30", "Collin · Karate", "collin");
    add(3, "18:00", "19:00", "Flight lesson", "nick");
    add(4, "18:00", "20:00", "Family movie night", "family");
    add(5, "09:30", "11:00", "Farmers market", "sarah");
    add(6, "10:00", "11:30", "Church", "family");
    add(0, "", "", "Spirit week", "family", true);
    add(2, "", "", "Library books due", "charlotte", true);
    add(4, "", "", "Picture day", "family", true);
    return rows;
  }

  function eventAttr(e, canEdit) {
    if (e.hub_id) return ' data-hubevent="' + String(e.hub_id).replace(/"/g, "") + '"';
    if (e.id) return ' data-feedevent="' + String(e.id).replace(/"/g, "") + '"';
    return "";
  }

  function layoutTimed(events) {
    var items = events.slice().sort(function (a, b) {
      return a.s - b.s || b.e - a.e;
    });
    var clusters = [];
    var current = [];
    var clusterEnd = -Infinity;
    items.forEach(function (ev) {
      if (current.length && ev.s >= clusterEnd) {
        clusters.push(current);
        current = [];
        clusterEnd = -Infinity;
      }
      current.push(ev);
      clusterEnd = Math.max(clusterEnd, ev.e);
    });
    if (current.length) clusters.push(current);
    clusters.forEach(function (cluster, clusterIndex) {
      var columns = [];
      cluster.forEach(function (ev) {
        var placed = false;
        for (var c = 0; c < columns.length; c++) {
          var last = columns[c][columns[c].length - 1];
          if (last.e <= ev.s) {
            columns[c].push(ev);
            ev.col = c;
            placed = true;
            break;
          }
        }
        if (!placed) {
          ev.col = columns.length;
          columns.push([ev]);
        }
      });
      cluster.forEach(function (ev) {
        ev.cols = columns.length;
        ev.cluster = clusterIndex;
        ev.clusterStart = Math.min.apply(null, cluster.map(function (item) { return item.s; }));
        ev.clusterEnd = Math.max.apply(null, cluster.map(function (item) { return item.e; }));
      });
    });
    return items;
  }

  function fitOverlapColumns(root) {
    (root || document).querySelectorAll(".week .col").forEach(function (col) {
      var width = col.clientWidth || 0;
      var split = col.getAttribute("data-split") === "1";
      var usable = split ? Math.max(44, width - 60) : width;
      var maxCols = Math.max(1, Math.floor((usable - 6) / 44));
      var groups = {};
      col.querySelectorAll(".ev[data-cluster]:not([data-long])").forEach(function (el) {
        var key = el.getAttribute("data-cluster");
        groups[key] = groups[key] || [];
        groups[key].push(el);
      });
      col.querySelectorAll(".morechip, .slotdots").forEach(function (chip) { chip.remove(); });
      col.querySelectorAll(".ev[data-long]").forEach(function (el) {
        el.classList.remove("overflow");
        if (split) {
          el.style.left = "3px";
          el.style.width = "52px";
          el.style.right = "auto";
        }
      });
      Object.keys(groups).forEach(function (key) {
        var nodes = groups[key];
        var cols = parseInt(nodes[0].getAttribute("data-cols"), 10) || 1;
        nodes.forEach(function (el) { el.classList.remove("overflow"); });
        if (cols <= maxCols) {
          nodes.forEach(function (el) {
            var column = parseInt(el.getAttribute("data-col"), 10) || 0;
            var inset = split ? 60 : 3;
            if (cols === 1 && !split) {
              el.style.left = "4px";
              el.style.right = "4px";
              el.style.width = "auto";
            } else {
              el.style.left = "calc(" + inset + "px + " + column + " * ((100% - " + (inset + 3) + "px) / " + cols + "))";
              el.style.width = "calc(((100% - " + (inset + 3) + "px) / " + cols + ") - 3px)";
              el.style.right = "auto";
            }
          });
          return;
        }
        nodes.forEach(function (el) { el.classList.add("overflow"); });
        var dots = document.createElement("button");
        dots.type = "button";
        dots.className = "slotdots";
        dots.setAttribute("data-daypanel", col.getAttribute("data-day") || "");
        dots.setAttribute("data-hourpanel", nodes[0].getAttribute("data-hour") || "");
        dots.innerHTML = "<b>+" + nodes.length + "</b>" + nodes.slice(0, 3).map(function (el) {
          return '<i class="' + (el.className.match(/\b(nick|sarah|charlotte|collin|family)\b/) || ["family"])[0] + '"></i>';
        }).join("");
        var slotTop = Math.min.apply(null, nodes.map(function (el) { return parseFloat(el.getAttribute("data-top")) || 0; }));
        dots.style.top = "calc(" + (isFinite(slotTop) ? slotTop : 0) + "% + 2px)";
        dots.style.left = split ? "60px" : "4px";
        dots.style.right = "4px";
        col.appendChild(dots);
      });
    });
  }

  function render(opts) {
    var state = opts.state;
    var events = (opts.events || []).filter(function (e) {
      return state.filters[e.person_key] !== false;
    });
    var weekStart = state.calWeek;
    var days = [];
    for (var i = 0; i < 7; i++) days.push(opts.addDays(weekStart, i));
    var today = opts.ymd();
    var chips = opts.filterKeys.map(function (key) {
      var p = opts.personByKey(key);
      return '<button class="chip ' + p.cls + (state.filters[key] !== false ? " on" : " off") + '" data-filter="' + key + '"><span class="dot"></span>' + opts.esc(p.name) + "</button>";
    }).join("");

    var fail = (opts.feedStatus || []).filter(function (f) { return !f.ok; });
    var banner = "";
    if (opts.error) banner = '<div class="calert">' + opts.esc(opts.error) + "</div>";
    if (opts.hubError) banner += '<div class="calert">' + opts.esc(opts.hubError) + "</div>";
    else if (fail.length) {
      banner = '<div class="calert">Could not refresh ' + fail.map(function (f) { return opts.esc(f.label); }).join(", ") + ". The rest of the calendar is still shown.</div>";
    } else if (!opts.demo && !(opts.events || []).length && !(opts.feedStatus || []).length) {
      banner = '<div class="calert">No calendars yet. A parent can paste Google secret iCal addresses in Settings.</div>';
    }

    var headTitle = state.calView === "week"
      ? opts.longDate(days[0]).replace(/, \d{4}$/, "") + " – " + opts.longDate(days[6]).replace(/^[A-Za-z]+, /, "")
      : new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: opts.tz }).format(new Date(state.calMonth + "-01T12:00:00"));

    var wk = '<div class="week' + (state.calView === "week" ? "" : " off") + '">';
    wk += "<div></div>";
    days.forEach(function (iso) {
      wk += '<div class="dh' + (iso === today ? " today" : "") + '" data-daypanel="' + iso + '"><div class="dn">' + opts.weekdayShort(iso) + '</div><div class="dd">' + iso.slice(8) + "</div></div>";
    });
    wk += '<div class="corner">All day</div>';
    days.forEach(function (iso) {
      wk += '<div class="allday' + (iso === today ? " today" : "") + '" data-daypanel="' + iso + '">';
      events.filter(function (e) { return e.all_day && e.date === iso; }).forEach(function (e) {
        var p = opts.personByKey(e.person_key);
        wk += '<div class="adchip ' + p.cls + '"' + eventAttr(e, opts.canEdit) + ">" + opts.esc(e.title) + (e.sync_status === "error" || e.sync_status === "pending" ? " · not synced" : "") + "</div>";
      });
      wk += "</div>";
    });
    wk += '<div class="timecol">';
    for (var h = H0 + 1; h < H1; h++) wk += '<span style="top:' + ((h - H0) / (H1 - H0) * 100) + '%">' + fmtHour(h) + "</span>";
    wk += "</div>";
    days.forEach(function (iso) {
      var mapped = events.filter(function (e) { return !e.all_day && e.date === iso; }).map(function (e) {
        return { id: e.id, title: e.title, person_key: e.person_key, hub_id: e.hub_id, sync_status: e.sync_status, s: hoursOf(e.start, opts.tz), e: hoursOf(e.end, opts.tz) };
      });
      var longs = mapped.filter(function (e) { return e.e - e.s >= 6; });
      var shorts = mapped.filter(function (e) { return e.e - e.s < 6; });
      var split = longs.length > 0 && shorts.length > 0;
      wk += '<div class="col' + (iso === today ? " today" : "") + '" data-day="' + iso + '"' + (split ? ' data-split="1"' : "") + ">";
      for (var hh = H0 + 1; hh < H1; hh++) wk += '<div class="hl" data-day="' + iso + '" data-hour="' + hh + '" style="top:' + ((hh - H0) / (H1 - H0) * 100) + '%"></div>';
      var timed = layoutTimed(split ? shorts : mapped);
      function paintEvent(e, long) {
        var top = (Math.max(e.s, H0) - H0) / (H1 - H0) * 100;
        var ht = (Math.min(e.e, H1) - Math.max(e.s, H0)) / (H1 - H0) * 100;
        var p = opts.personByKey(e.person_key);
        var cols = e.cols || 1;
        var col = e.col || 0;
        var place = long && split
          ? "left:3px;width:52px;right:auto;"
          : cols === 1 && !split
            ? "left:4px;right:4px;"
            : "left:calc(" + (split ? 60 : 3) + "px + " + col + " * ((100% - " + (split ? 63 : 6) + "px) / " + cols + "));width:calc(((100% - " + (split ? 63 : 6) + "px) / " + cols + ") - 3px);right:auto;";
        wk += '<div class="ev ' + p.cls + (e.e - e.s < 0.8 ? " xs" : "") + (cols > 1 ? " split cols" + Math.min(cols, 4) : "") + '"' + eventAttr(e, opts.canEdit) + (long ? ' data-long="1"' : "") + ' data-eventid="' + opts.esc(e.id || "") + '" data-cluster="' + (e.cluster || 0) + '" data-col="' + col + '" data-cols="' + cols + '" data-span="' + (e.e - e.s).toFixed(2) + '" data-hour="' + Math.floor(e.s) + '" data-top="' + top.toFixed(2) + '" title="' + opts.esc(e.title) + '" style="top:calc(' + top + '% + 2px);height:calc(' + Math.max(ht, 4) + '% - 4px);' + place + '"><b>' + opts.esc(e.title) + (e.sync_status === "error" || e.sync_status === "pending" ? " · not synced" : "") + "</b>" + (e.e - e.s < 0.8 || cols > 2 ? "" : "<span>" + fmtT(e.s) + " – " + fmtT(e.e) + "</span>") + "</div>";
      }
      if (split) longs.forEach(function (e) { paintEvent(e, true); });
      timed.forEach(function (e) { paintEvent(e, false); });
      if (iso === today) {
        var nowH = hoursOf(new Date().toISOString(), opts.tz);
        if (nowH >= H0 && nowH <= H1) wk += '<div class="nowline" style="top:' + ((nowH - H0) / (H1 - H0) * 100) + '%"></div>';
      }
      wk += "</div>";
    });
    wk += "</div>";

    var monthStart = state.calMonth + "-01";
    var gridStart = opts.startOfWeek(monthStart);
    var mo = '<div class="month' + (state.calView === "month" ? " on" : "") + '">';
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(function (n) { mo += '<div class="mh">' + n + "</div>"; });
    for (var c = 0; c < 42; c++) {
      var iso = opts.addDays(gridStart, c);
      var out = iso.slice(0, 7) !== state.calMonth;
      mo += '<div class="mc' + (out ? " out" : "") + (iso === today ? " today" : "") + '" data-daypanel="' + iso + '"><div class="n">' + Number(iso.slice(8)) + "</div>";
      events.filter(function (e) { return e.date === iso; }).slice(0, 3).forEach(function (e) {
        mo += '<div class="mev ' + opts.personByKey(e.person_key).cls + '"' + eventAttr(e, opts.canEdit) + ">" + opts.esc(e.title) + "</div>";
      });
      mo += "</div>";
    }
    mo += "</div>";

    return (
      '<div class="pagehead"><div><h1>' + opts.esc(headTitle) + '</h1><div class="when">' + (state.calView === "week" ? "This week" : "Month view") + "</div></div>" +
      '<div class="tools"><button class="btn" data-calnav="-1">' + opts.icon("left") + '</button><button class="btn" data-calnav="0">Today</button><button class="btn" data-calnav="1">' + opts.icon("right") + "</button>" +
      '<div class="seg"><button class="' + (state.calView === "week" ? "on" : "") + '" data-calview="week">Week</button><button class="' + (state.calView === "month" ? "on" : "") + '" data-calview="month">Month</button></div>' +
      (opts.canEdit ? '<button class="btn primary" data-addevent="1">' + opts.icon("plus") + "Add</button>" : "") +
      '</div></div>' +
      banner +
      '<div class="card calwrap"><div class="calbar"><div class="chips">' + chips + "</div>" +
      '<div class="src">' + opts.icon("google") + "Google feeds are view only · hub events write to Google</div></div>" +
      wk + mo + "</div>"
    );
  }

  window.addEventListener("resize", function () {
    fitOverlapColumns(document.getElementById("calendar"));
  });

  global.FamilyCalendar = { render: render, demoEvents: demoEvents, fitOverlapColumns: fitOverlapColumns };
})(window);

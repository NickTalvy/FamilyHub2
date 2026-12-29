/* Family Hub v2 · Phase 2
 * Plain JS, no build step. GitHub Pages can serve these files as-is.
 * Calendar events come from Google secret iCal feeds through a Supabase Edge Function.
 */
(function () {
  "use strict";

  var TZ = "America/New_York";
  var LAT = 29.99;
  var LON = -81.68;
  var IDLE_MS = 3 * 60 * 1000;
  var CAL_REFRESH_MS = 12 * 60 * 1000;

  var P = {
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    chores: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    meals: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M2 21h20"/><path d="M9 7c0-1.5 1-1.5 1-3M13 7c0-1.5 1-1.5 1-3"/>',
    tasks: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12 5 13.5 7.5 11M3.5 18 5 19.5 7.5 17"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.6.9 1 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    pin: '<path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    left: '<path d="m15 6-6 6 6 6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    google: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'
  };

  function icon(n) {
    return '<svg class="ic" viewBox="0 0 24 24">' + (P[n] || "") + "</svg>";
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function uid() {
    return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
  function cfg() {
    return window.FAMILYHUB_CONFIG || {};
  }
  function hasBackend() {
    var c = cfg();
    return !!(c.supabaseUrl && c.supabaseAnonKey);
  }

  /* ---------- time helpers (always America/New_York) ---------- */
  function nyParts(d) {
    var fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    });
    var map = {};
    fmt.formatToParts(d || new Date()).forEach(function (p) {
      map[p.type] = p.value;
    });
    return map;
  }
  function ymd(d) {
    var p = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(d || new Date());
    return p;
  }
  function addDays(iso, n) {
    var dt = new Date(iso + "T12:00:00");
    dt.setDate(dt.getDate() + n);
    return ymd(dt);
  }
  function weekdayShort(iso) {
    return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: TZ }).format(
      new Date(iso + "T12:00:00")
    );
  }
  function longDate(iso) {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: TZ
    }).format(new Date((iso || ymd()) + "T12:00:00"));
  }
  function greeting() {
    var h = parseInt(
      new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()),
      10
    );
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }
  function fmtTime(d) {
    var p = nyParts(d);
    return p.hour + ":" + p.minute + " " + p.dayPeriod;
  }
  function startOfWeek(iso) {
    var dt = new Date(iso + "T12:00:00");
    var day = dt.getDay();
    var diff = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + diff);
    return ymd(dt);
  }
  /* Instant for a wall-clock time in America/New_York. */
  function nyWall(dateIso, hm) {
    var want = dateIso + "T" + hm;
    var t = Date.parse(dateIso + "T" + hm + ":00Z");
    for (var i = 0; i < 4; i++) {
      var p = new Intl.DateTimeFormat("en-CA", {
        timeZone: TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).formatToParts(new Date(t));
      var map = {};
      p.forEach(function (x) {
        map[x.type] = x.value;
      });
      var hour = map.hour === "24" ? "00" : map.hour;
      var got = map.year + "-" + map.month + "-" + map.day + "T" + hour + ":" + map.minute;
      var deltaMin =
        (Date.parse(want + ":00Z") - Date.parse(got + ":00Z")) / 60000;
      if (!deltaMin) break;
      t += deltaMin * 60000;
    }
    return new Date(t).toISOString();
  }

  /* ---------- weather ---------- */
  var weather = { temp: null, label: "Loading…", high: null, low: null, rain: null, code: 1 };
  var WMO = {
    0: "Clear",
    1: "Mostly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Fog",
    51: "Light drizzle",
    61: "Rain",
    63: "Rain",
    65: "Heavy rain",
    71: "Snow",
    80: "Showers",
    95: "Thunderstorm"
  };
  function loadWeather() {
    var url =
      "https://api.open-meteo.com/v1/forecast?latitude=" +
      LAT +
      "&longitude=" +
      LON +
      "&current=temperature_2m,weather_code,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&temperature_unit=fahrenheit&timezone=America%2FNew_York&forecast_days=2";
    fetch(url)
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        weather.temp = Math.round(j.current.temperature_2m);
        weather.code = j.current.weather_code;
        weather.label = WMO[j.current.weather_code] || "Weather";
        weather.high = Math.round(j.daily.temperature_2m_max[0]);
        weather.low = Math.round(j.daily.temperature_2m_min[0]);
        weather.rain = j.daily.precipitation_probability_max[0];
        if (state.screen === "today") renderToday();
        if (state.saver) renderSaver();
      })
      .catch(function () {
        weather.label = "Weather unavailable";
      });
  }

  /* ---------- demo data ---------- */
  function demoState() {
    var today = ymd();
    var mon = startOfWeek(today);
    var members = [
      { id: "nick", display_name: "Nick", role: "parent", color_key: "nick", initial: "N", is_kid: false, star_balance: 0, savings_prize_id: null, sort_order: 1 },
      { id: "sarah", display_name: "Sarah", role: "parent", color_key: "sarah", initial: "S", is_kid: false, star_balance: 0, savings_prize_id: null, sort_order: 2 },
      { id: "charlotte", display_name: "Charlotte", role: "child", color_key: "charlotte", initial: "C", is_kid: true, star_balance: 185, savings_prize_id: "pz-money", sort_order: 3 },
      { id: "collin", display_name: "Collin", role: "child", color_key: "collin", initial: "C", is_kid: true, star_balance: 90, savings_prize_id: "pz-late", sort_order: 4 }
    ];
    var chores = [
      ["ch1", "Make Bed", 5, "🛏️"],
      ["ch2", "Change Trash", 5, "🗑️"],
      ["ch3", "Pick up Living Room", 5, "🧸"],
      ["ch4", "Do the Dishes", 5, "🍽️"],
      ["ch5", "Homework", 10, "📚"],
      ["ch6", "Clean Room", 10, "🧹"],
      ["ch7", "Vacuum a Room", 10, "🧽"],
      ["ch8", "Clean Your Bathroom", 10, "🛁"],
      ["ch9", "Practice Karate 15m", 10, "🥋"],
      ["ch10", "Read 15m", 10, "📖"],
      ["ch11", "Clean Litterbox", 15, "🐱"]
    ].map(function (c, i) {
      return { id: c[0], name: c[1], points: c[2], emoji: c[3], sort_order: i + 1, active: true };
    });
    var prizes = [
      { id: "pz-tab", name: "30m Tablet", cost: 50, emoji: "📱", sort_order: 1, active: true },
      { id: "pz-des", name: "Dessert", cost: 50, emoji: "🍨", sort_order: 2, active: true },
      { id: "pz-late", name: "Stay up Late", cost: 150, emoji: "🌙", sort_order: 3, active: true },
      { id: "pz-money", name: "Money", cost: 250, emoji: "💵", sort_order: 4, active: true }
    ];
    var completions = [
      { id: "cc1", chore_id: "ch1", member_id: "charlotte", for_date: today, status: "approved", points: 5, requested_at: nyWall(today, "06:50"), reviewed_by: "sarah" },
      { id: "cc2", chore_id: "ch10", member_id: "charlotte", for_date: today, status: "approved", points: 10, requested_at: nyWall(today, "07:02"), reviewed_by: "sarah" },
      { id: "cc3", chore_id: "ch5", member_id: "charlotte", for_date: today, status: "waiting", points: 10, requested_at: nyWall(today, "07:18") },
      { id: "cc4", chore_id: "ch1", member_id: "collin", for_date: today, status: "approved", points: 5, requested_at: nyWall(today, "06:48"), reviewed_by: "sarah" },
      { id: "cc5", chore_id: "ch3", member_id: "collin", for_date: today, status: "waiting", points: 5, requested_at: nyWall(today, "07:26") }
    ];
    var redemptions = [
      { id: "rd1", prize_id: "pz-des", member_id: "collin", cost: 50, status: "waiting", requested_at: nyWall(addDays(today, -1), "18:40") }
    ];
    var events = [
      { id: "e1", member_id: "collin", kind: "chore", title: "Pick up Living Room", points: 5, status: "waiting", created_at: nyWall(today, "07:26") },
      { id: "e2", member_id: "charlotte", kind: "chore", title: "Homework", points: 10, status: "waiting", created_at: nyWall(today, "07:18") },
      { id: "e3", member_id: "charlotte", kind: "chore", title: "Read 15m", points: 10, status: "approved", approved_by_name: "Sarah", created_at: nyWall(today, "07:02") },
      { id: "e4", member_id: "charlotte", kind: "chore", title: "Make Bed", points: 5, status: "approved", approved_by_name: "Sarah", created_at: nyWall(today, "06:50") },
      { id: "e5", member_id: "collin", kind: "chore", title: "Make Bed", points: 5, status: "approved", approved_by_name: "Sarah", created_at: nyWall(today, "06:48") },
      { id: "e6", member_id: "collin", kind: "prize", title: "Redeem: Dessert", points: -50, status: "waiting", created_at: nyWall(addDays(today, -1), "18:40") },
      { id: "e7", member_id: "collin", kind: "chore", title: "Practice Karate 15m", points: 10, status: "approved", approved_by_name: "Nick", created_at: nyWall(addDays(today, -1), "16:10") },
      { id: "e8", member_id: "charlotte", kind: "chore", title: "Clean Litterbox", points: 15, status: "approved", approved_by_name: "Nick", created_at: nyWall(addDays(today, -1), "15:55") },
      { id: "e9", member_id: "collin", kind: "chore", title: "Clean Room", points: 10, status: "denied", approved_by_name: "Sarah", created_at: nyWall(addDays(today, -3), "10:20") },
      { id: "e10", member_id: "charlotte", kind: "prize", title: "Redeem: 30m Tablet", points: -50, status: "approved", approved_by_name: "Nick", created_at: nyWall(addDays(today, -4), "19:30") }
    ];
    var tasks = [
      { id: "t1", title: "Set up direct deposit at new job", assignee_id: "nick", due_at: nyWall(addDays(today, 3), "17:00"), tag: "Work", done: false },
      { id: "t2", title: "Renew aircraft insurance", assignee_id: "nick", due_at: nyWall(addDays(today, 10), "17:00"), tag: "", done: false },
      { id: "t3", title: "Fix the porch light", assignee_id: "nick", due_at: nyWall(addDays(today, -2), "17:00"), tag: "Home", done: false },
      { id: "t4", title: "Finish onboarding paperwork", assignee_id: "nick", due_at: nyWall(addDays(today, 1), "17:00"), tag: "Work", done: false },
      { id: "t5", title: "Order citrus fertilizer", assignee_id: "sarah", due_at: nyWall(addDays(today, 1), "17:00"), tag: "Garden", done: false },
      { id: "t6", title: "Sign Charlotte's field trip form", assignee_id: "sarah", due_at: nyWall(addDays(today, 2), "17:00"), tag: "School", done: false },
      { id: "t7", title: "Plan Collin's birthday party", assignee_id: "sarah", due_at: nyWall("2027-01-30", "12:00"), tag: "Birthday", done: false },
      { id: "t8", title: "Science fair project outline", assignee_id: "charlotte", due_at: nyWall(addDays(today, 3), "17:00"), tag: "School", done: false },
      { id: "t9", title: "Practice piano 20 min daily", assignee_id: "charlotte", due_at: nyWall(today, "17:30"), tag: "", done: false },
      { id: "t10", title: "Pack karate uniform for belt test", assignee_id: "collin", due_at: nyWall(addDays(today, 4), "17:00"), tag: "", done: false },
      { id: "t11", title: "Bring library books back", assignee_id: "collin", due_at: nyWall(addDays(today, 1), "08:00"), tag: "School", done: false },
      { id: "t16", title: "Update lesson plan", assignee_id: "nick", due_at: nyWall(addDays(today, -1), "12:00"), tag: "", done: true, done_at: nyWall(addDays(today, -1), "12:00") }
    ];
    var menus = [];
    var sampleB = [
      ["Pancakes", "Sausage link, fruit cup, milk"],
      ["Breakfast pizza", "Apple slices, milk"],
      ["Sausage biscuit", "Hash brown, orange wedges, milk"],
      ["Yogurt parfait", "Granola, banana, milk"],
      ["Cinnamon roll", "Turkey sausage, fruit cup, milk"]
    ];
    var sampleL = [
      ["Chicken tenders", "Mashed potatoes, green beans, roll"],
      ["Cheese pizza", "Side salad, baby carrots, peaches"],
      ["Beef tacos", "Corn, black beans, apple"],
      ["Spaghetti with meat sauce", "Garlic bread, steamed broccoli"],
      ["Fish sticks", "Mac & cheese, peas, dinner roll"]
    ];
    for (var i = 0; i < 5; i++) {
      menus.push({
        menu_date: addDays(mon, i),
        breakfast: sampleB[i][0] + " · " + sampleB[i][1],
        lunch: sampleL[i][0] + " · " + sampleL[i][1],
        note: ""
      });
    }
    menus.push({
      menu_date: addDays(mon, 7),
      breakfast: "",
      lunch: "",
      note: "No school"
    });
    for (var n = 1; n < 5; n++) {
      menus.push({
        menu_date: addDays(mon, 7 + n),
        breakfast: sampleB[n][0] + " · " + sampleB[n][1],
        lunch: sampleL[n][0] + " · " + sampleL[n][1],
        note: ""
      });
    }
    var dinners = [
      ["🌮", "Chicken fajitas", "sarah"],
      ["🍝", "Spaghetti & salad", "nick"],
      ["🍲", "Slow-cooker chili", "sarah"],
      ["🍗", "Sheet-pan chicken & veggies", "sarah"],
      ["🍕", "Homemade pizza night", "family"],
      ["🍔", "Burgers on the grill", "nick"],
      ["🥘", "Sunday roast chicken", "sarah"]
    ].map(function (d, i) {
      return { dinner_date: addDays(mon, i), emoji: d[0], title: d[1], cook_member_id: d[2] };
    });
    var grocery = [
      ["Bananas", "Produce", "sarah", false],
      ["Salad greens", "Produce", "sarah", false],
      ["Bell peppers (fajitas)", "Produce", "sarah", true],
      ["Avocados", "Produce", "collin", false],
      ["Milk", "Dairy & fridge", "nick", false],
      ["Shredded cheese", "Dairy & fridge", "sarah", false],
      ["Eggs", "Dairy & fridge", "sarah", true],
      ["Greek yogurt", "Dairy & fridge", "charlotte", false],
      ["Taco seasoning", "Pantry", "sarah", false],
      ["Spaghetti", "Pantry", "nick", true],
      ["Black beans", "Pantry", "sarah", false],
      ["Paper towels", "Household", "nick", false],
      ["Cat litter", "Household", "collin", false],
      ["Dish soap", "Household", "charlotte", false]
    ].map(function (g, i) {
      return { id: "g" + i, name: g[0], category: g[1], added_by: g[2], checked: g[3] };
    });
    return {
      household: {
        id: "demo",
        name: "Talvy family",
        photo_path: null,
        countdown_title: "Collin's 9th birthday",
        countdown_date: "2027-01-30",
        countdown_emoji: "🎂",
        pin: "1234"
      },
      members: members,
      chores: chores,
      prizes: prizes,
      completions: completions,
      redemptions: redemptions,
      events: events,
      tasks: tasks,
      menus: menus,
      dinners: dinners,
      grocery: grocery,
      photoUrl: null,
      me: members[1],
      calendarFeeds: [
        { id: "feed-nick", label: "Nick", person_key: "nick", ics_url: "", sort_order: 1 },
        { id: "feed-sarah", label: "Sarah", person_key: "sarah", ics_url: "", sort_order: 2 },
        { id: "feed-family", label: "Family", person_key: "family", ics_url: "", sort_order: 3 }
      ],
      hubEvents: [
        {
          id: "hub-demo-1",
          title: "Piano recital",
          notes: "",
          starts_at: nyWall(addDays(startOfWeek(ymd()), 1), "10:00"),
          ends_at: nyWall(addDays(startOfWeek(ymd()), 1), "11:00"),
          all_day: false,
          repeat_rule: null,
          assignee: "sarah",
          google_event_id: null,
          sync_status: "synced"
        }
      ],
      googleTombstones: [],
      countdowns: [
        { id: "cd-nye", title: "New Year's 2027", target_date: "2027-01-01", target_time: "00:00", emoji: "🎆" },
        { id: "cd-birthday", title: "Collin's 9th birthday", target_date: "2027-01-30", target_time: null, emoji: "🎂" }
      ],
      googleStatus: { connected: false, calendar_summary: "Family" }
    };
  }

  /* ---------- app state ---------- */
  var store = null;
  var sb = null;
  var demo = !hasBackend();
  var state = {
    screen: "today",
    night: localStorage.getItem("familyhub.night") === "1",
    choreView: "today",
    histKid: "charlotte",
    mealWeek: startOfWeek(ymd()),
    taskSort: "person",
    saver: false,
    kiosk: localStorage.getItem("familyhub.kiosk") !== "0",
    pinBuf: "",
    pinAction: null,
    redeem: { prizeId: null, kidId: "charlotte" },
    idleTimer: null,
    calView: "week",
    calWeek: startOfWeek(ymd()),
    calMonth: ymd().slice(0, 7),
    filters: { nick: true, sarah: true, charlotte: true, collin: true, family: true },
    calendarEvents: [],
    feedEvents: [],
    hiddenGoogleIds: {},
    calendarFeedsStatus: [],
    calendarError: null,
    hubEventsError: null,
    calendarLoadedAt: 0,
    editingHubId: "",
    hubManageOpen: false,
    dayPanel: null
  };

  function peopleMap() {
    var map = {
      family: { name: "Family", cls: "family", initial: "F" }
    };
    (store.members || []).forEach(function (m) {
      map[m.id] = { name: m.display_name, cls: m.color_key, initial: m.initial, raw: m };
    });
    return map;
  }
  function person(id) {
    return peopleMap()[id] || peopleMap().family;
  }
  function personByKey(key) {
    if (!key || key === "family") return { name: "Family", cls: "family", initial: "F" };
    var m = (store.members || []).filter(function (x) {
      return x.color_key === key || x.id === key;
    })[0];
    if (m) return { name: m.display_name, cls: m.color_key, initial: m.initial };
    return { name: "Family", cls: "family", initial: "F" };
  }
  function filterKeys() {
    var keys = ["nick", "sarah", "charlotte", "collin", "family"];
    (store.members || []).forEach(function (m) {
      if (keys.indexOf(m.color_key) < 0) keys.push(m.color_key);
    });
    return keys;
  }
  function avatar(id, size) {
    var o = person(id);
    return (
      '<span class="avatar ' +
      o.cls +
      '" style="' +
      (size ? "width:" + size + "px;height:" + size + "px;" : "") +
      '">' +
      esc(o.initial) +
      "</span>"
    );
  }
  function kids() {
    return (store.members || []).filter(function (m) {
      return m.is_kid;
    }).sort(function (a, b) {
      return (a.sort_order || 0) - (b.sort_order || 0);
    });
  }
  function memberById(id) {
    return (store.members || []).filter(function (m) {
      return m.id === id;
    })[0];
  }
  function prizeById(id) {
    return (store.prizes || []).filter(function (p) {
      return p.id === id;
    })[0];
  }
  function choreById(id) {
    return (store.chores || []).filter(function (c) {
      return c.id === id;
    })[0];
  }
  function todayCompletions() {
    var t = ymd();
    return (store.completions || []).filter(function (c) {
      return c.for_date === t;
    });
  }
  function pendingApprovals() {
    var chores = (store.completions || [])
      .filter(function (c) {
        return c.status === "waiting";
      })
      .map(function (c) {
        var ch = choreById(c.chore_id) || { name: "Chore", points: c.points };
        return {
          type: "chore",
          id: c.id,
          kid: c.member_id,
          what: ch.name,
          s: c.points,
          when: c.requested_at
        };
      });
    var prizes = (store.redemptions || [])
      .filter(function (r) {
        return r.status === "waiting";
      })
      .map(function (r) {
        var p = prizeById(r.prize_id) || { name: "Prize" };
        return {
          type: "prize",
          id: r.id,
          kid: r.member_id,
          what: "Redeem: " + p.name,
          s: -r.cost,
          when: r.requested_at
        };
      });
    return chores.concat(prizes);
  }
  function isParent() {
    return store && store.me && store.me.role === "parent";
  }
  function needsPin() {
    return state.kiosk || !isParent();
  }

  /* ---------- demo store API ---------- */
  var DemoStore = {
    load: function () {
      if (!store) store = demoState();
      return Promise.resolve();
    },
    requestChore: function (choreId, memberId) {
      var t = ymd();
      var existing = store.completions.filter(function (c) {
        return c.chore_id === choreId && c.member_id === memberId && c.for_date === t;
      })[0];
      var ch = choreById(choreId);
      if (existing && existing.status === "waiting") return Promise.resolve("wait");
      if (existing && existing.status === "approved") return Promise.resolve("done");
      if (existing && existing.status === "denied") {
        existing.status = "waiting";
        existing.requested_at = new Date().toISOString();
      } else {
        store.completions.push({
          id: uid(),
          chore_id: choreId,
          member_id: memberId,
          for_date: t,
          status: "waiting",
          points: ch.points,
          requested_at: new Date().toISOString()
        });
      }
      store.events.unshift({
        id: uid(),
        member_id: memberId,
        kind: "chore",
        title: ch.name,
        points: ch.points,
        status: "waiting",
        created_at: new Date().toISOString()
      });
      return Promise.resolve("ok");
    },
    reviewChore: function (id, approve) {
      var rec = store.completions.filter(function (c) {
        return c.id === id;
      })[0];
      if (!rec) return Promise.resolve();
      rec.status = approve ? "approved" : "denied";
      rec.reviewed_by = store.me.id;
      if (approve) memberById(rec.member_id).star_balance += rec.points;
      store.events.forEach(function (e) {
        if (e.member_id === rec.member_id && e.title === (choreById(rec.chore_id) || {}).name && e.status === "waiting") {
          e.status = rec.status;
          e.approved_by_name = store.me.display_name;
        }
      });
      return Promise.resolve();
    },
    requestPrize: function (prizeId, memberId) {
      var p = prizeById(prizeId);
      var kid = memberById(memberId);
      if (kid.star_balance < p.cost) return Promise.reject(new Error("Not enough stars"));
      var row = {
        id: uid(),
        prize_id: prizeId,
        member_id: memberId,
        cost: p.cost,
        status: "waiting",
        requested_at: new Date().toISOString()
      };
      store.redemptions.push(row);
      store.events.unshift({
        id: uid(),
        member_id: memberId,
        kind: "prize",
        title: "Redeem: " + p.name,
        points: -p.cost,
        status: "waiting",
        created_at: row.requested_at
      });
      return Promise.resolve();
    },
    reviewPrize: function (id, approve) {
      var rec = store.redemptions.filter(function (r) {
        return r.id === id;
      })[0];
      if (!rec) return Promise.resolve();
      rec.status = approve ? "approved" : "denied";
      if (approve) memberById(rec.member_id).star_balance -= rec.cost;
      store.events.forEach(function (e) {
        if (e.kind === "prize" && e.member_id === rec.member_id && e.status === "waiting") {
          e.status = rec.status;
          e.approved_by_name = store.me.display_name;
        }
      });
      return Promise.resolve();
    },
    saveTask: function (task) {
      var found = store.tasks.filter(function (t) {
        return t.id === task.id;
      })[0];
      if (found) Object.assign(found, task);
      else store.tasks.push(task);
      return Promise.resolve();
    },
    deleteTask: function (id) {
      store.tasks = store.tasks.filter(function (t) {
        return t.id !== id;
      });
      return Promise.resolve();
    },
    saveGrocery: function (item) {
      var found = store.grocery.filter(function (g) {
        return g.id === item.id;
      })[0];
      if (found) Object.assign(found, item);
      else store.grocery.push(item);
      return Promise.resolve();
    },
    saveDinner: function (row) {
      var found = store.dinners.filter(function (d) {
        return d.dinner_date === row.dinner_date;
      })[0];
      if (found) Object.assign(found, row);
      else store.dinners.push(row);
      return Promise.resolve();
    },
    saveMenus: function (rows) {
      rows.forEach(function (row) {
        var found = store.menus.filter(function (m) {
          return m.menu_date === row.menu_date;
        })[0];
        if (found) Object.assign(found, row);
        else store.menus.push(row);
      });
      return Promise.resolve();
    },
    saveSettings: function (patch) {
      Object.assign(store.household, patch.household || {});
      (patch.members || []).forEach(function (m) {
        Object.assign(memberById(m.id), m);
      });
      if (patch.chores) store.chores = patch.chores;
      if (patch.prizes) store.prizes = patch.prizes;
      if (patch.pin) store.household.pin = patch.pin;
      if (patch.countdown) {
        store.countdowns = store.countdowns || [];
        if (patch.countdown.id) {
          store.countdowns = store.countdowns.map(function (c) {
            return c.id === patch.countdown.id ? Object.assign({}, c, patch.countdown) : c;
          });
        } else {
          patch.countdown.id = uid();
          store.countdowns.push(patch.countdown);
        }
      }
      if (patch.deleteCountdown) {
        store.countdowns = (store.countdowns || []).filter(function (c) {
          return c.id !== patch.deleteCountdown;
        });
      }
      return Promise.resolve();
    },
    checkPin: function (pin) {
      return Promise.resolve(pin === store.household.pin);
    },
    setPhoto: function (dataUrl) {
      store.photoUrl = dataUrl;
      return Promise.resolve();
    },
    adjustStars: function (memberId, newBalance) {
      var kid = memberById(memberId);
      var next = Math.max(0, parseInt(newBalance, 10) || 0);
      var delta = next - kid.star_balance;
      if (!delta) return Promise.resolve();
      kid.star_balance = next;
      store.events.unshift({
        id: uid(),
        member_id: memberId,
        kind: "adjust",
        title: "Parent adjustment",
        points: delta,
        status: "approved",
        approved_by_name: store.me.display_name,
        created_at: new Date().toISOString()
      });
      return Promise.resolve();
    }
  };

  /* ---------- supabase store ---------- */
  function loadSupabaseScript() {
    return new Promise(function (resolve, reject) {
      if (window.supabase) return resolve();
      var s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.min.js";
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  var LiveStore = {
    load: function () {
      var hidWait = sb.auth.getSession().then(function (res) {
        if (!res.data.session) throw new Error("signin");
        return sb.from("members").select("*").eq("user_id", res.data.session.user.id).maybeSingle();
      });
      return hidWait.then(function (meRes) {
        if (meRes.error) throw meRes.error;
        if (!meRes.data) throw new Error("This login is not linked to the family yet. See SETUP.md.");
        var hid = meRes.data.household_id;
        return Promise.all([
          sb.from("households").select("id,name,photo_path,countdown_title,countdown_date,countdown_emoji").eq("id", hid).single(),
          sb.from("members").select("*").eq("household_id", hid).order("sort_order"),
          sb.from("chores").select("*").eq("household_id", hid).eq("active", true).order("sort_order"),
          sb.from("prizes").select("*").eq("household_id", hid).eq("active", true).order("sort_order"),
          sb.from("chore_completions").select("*").eq("household_id", hid),
          sb.from("prize_redemptions").select("*").eq("household_id", hid),
          sb.from("star_events").select("*").eq("household_id", hid).order("created_at", { ascending: false }).limit(200),
          sb.from("tasks").select("*").eq("household_id", hid),
          sb.from("school_menu").select("*").eq("household_id", hid).then(function (menuRes) {
            if (!menuRes.error) return menuRes;
            return sb.from("school_menus").select("*").eq("household_id", hid).then(function (oldRes) {
              return {
                error: oldRes.error,
                data: (oldRes.data || []).map(function (m) {
                  return {
                    menu_date: m.menu_date,
                    breakfast: [m.breakfast_main, m.breakfast_sides].filter(Boolean).join(" · "),
                    lunch: [m.lunch_main, m.lunch_sides].filter(Boolean).join(" · "),
                    note: ""
                  };
                })
              };
            });
          }),
          sb.from("dinners").select("*").eq("household_id", hid),
          sb.from("grocery_items").select("*").eq("household_id", hid).order("created_at")
        ]).then(function (parts) {
          parts.forEach(function (p) {
            if (p.error) throw p.error;
          });
          store = {
            household: parts[0].data,
            members: parts[1].data,
            chores: parts[2].data,
            prizes: parts[3].data,
            completions: parts[4].data,
            redemptions: parts[5].data,
            events: parts[6].data,
            tasks: parts[7].data,
            menus: parts[8].data,
            dinners: parts[9].data,
            grocery: parts[10].data,
            me: meRes.data,
            photoUrl: null,
            calendarFeeds: [],
            hubEvents: [],
            googleTombstones: [],
            countdowns: [],
            googleStatus: { connected: false }
          };
          var afterFeeds = sb.from("hub_events").select("*").eq("household_id", hid).then(function (hubRes) {
            if (hubRes.error) {
              state.hubEventsError = "Could not load hub events. " + (hubRes.error.message || "Refresh and try again.");
              store.hubEvents = store.hubEvents || [];
              return;
            }
            state.hubEventsError = null;
            store.hubEvents = hubRes.data || [];
          }).then(function () {
            var pendingDelete = (store.hubEvents || []).some(function (e) { return e.sync_status === "pending_delete"; });
            if (!pendingDelete || meRes.data.role !== "parent") return;
            return sb.functions.invoke("family-events-sync", { body: { action: "sync" } }).then(function () {
              return sb.from("hub_events").select("*").eq("household_id", hid).then(function (hubRes) {
                if (hubRes.error) {
                  state.hubEventsError = "Could not reload hub events after a delete retry.";
                  return;
                }
                store.hubEvents = hubRes.data || [];
              });
            }).catch(function () {});
          }).then(function () {
            return sb.from("hub_google_tombstones").select("google_event_id,hidden_until").eq("household_id", hid).then(function (tombRes) {
              if (!tombRes.error) store.googleTombstones = tombRes.data || [];
            });
          }).then(function () {
            return sb.from("countdowns").select("*").eq("household_id", hid).order("target_date").then(function (cdRes) {
              if (!cdRes.error) store.countdowns = cdRes.data || [];
              else if (store.household.countdown_date) {
                store.countdowns = [{
                  id: "legacy",
                  title: store.household.countdown_title || "Countdown",
                  target_date: store.household.countdown_date,
                  target_time: null,
                  emoji: store.household.countdown_emoji || "🎉"
                }];
              }
            });
          });
          if (meRes.data.role === "parent") {
            afterFeeds = afterFeeds.then(function () {
              return sb.from("calendar_feeds").select("id,label,person_key,ics_url,sort_order,active").eq("household_id", hid).order("sort_order").then(function (feedRes) {
                if (!feedRes.error) store.calendarFeeds = feedRes.data || [];
              });
            }).then(function () {
              return sb.rpc("google_connection_status").then(function (st) {
                if (!st.error && st.data && st.data[0]) store.googleStatus = st.data[0];
              });
            });
          }
          return afterFeeds.then(function () {
            if (!store.household.photo_path) return;
            return sb.storage
              .from("family-photos")
              .createSignedUrl(store.household.photo_path, 60 * 60)
              .then(function (sig) {
                if (sig.data) store.photoUrl = sig.data.signedUrl;
              });
          });
        });
      });
    },
    requestChore: function (choreId, memberId) {
      return sb.rpc("request_chore", { p_chore_id: choreId, p_member_id: memberId, p_for_date: ymd() }).then(function (r) {
        if (r.error) throw r.error;
        return "ok";
      });
    },
    reviewChore: function (id, approve, pin) {
      return sb.rpc("review_chore", { p_completion_id: id, p_approve: approve, p_pin: pin || null }).then(function (r) {
        if (r.error) throw r.error;
      });
    },
    requestPrize: function (prizeId, memberId) {
      return sb.rpc("request_prize", { p_prize_id: prizeId, p_member_id: memberId }).then(function (r) {
        if (r.error) throw r.error;
      });
    },
    reviewPrize: function (id, approve, pin) {
      return sb.rpc("review_prize", { p_redemption_id: id, p_approve: approve, p_pin: pin || null }).then(function (r) {
        if (r.error) throw r.error;
      });
    },
    saveTask: function (task) {
      var row = {
        household_id: store.household.id,
        title: task.title,
        notes: task.notes || "",
        assignee_id: task.assignee_id,
        due_at: task.due_at || null,
        tag: task.tag || null,
        done: !!task.done,
        done_at: task.done ? task.done_at || new Date().toISOString() : null
      };
      if (task.id && String(task.id).indexOf("id-") !== 0 && task.id.length > 20) {
        return sb.from("tasks").update(row).eq("id", task.id);
      }
      return sb.from("tasks").insert(row);
    },
    deleteTask: function (id) {
      return sb.from("tasks").delete().eq("id", id);
    },
    saveGrocery: function (item) {
      if (item.id && item.id.length > 20) {
        return sb.from("grocery_items").update({ name: item.name, category: item.category, checked: item.checked }).eq("id", item.id);
      }
      return sb.from("grocery_items").insert({
        household_id: store.household.id,
        name: item.name,
        category: item.category || "Other",
        checked: false,
        added_by: store.me.id
      });
    },
    saveDinner: function (row) {
      return sb.from("dinners").upsert(
        {
          household_id: store.household.id,
          dinner_date: row.dinner_date,
          title: row.title,
          emoji: row.emoji || "🍽️",
          cook_member_id: row.cook_member_id === "family" ? null : row.cook_member_id
        },
        { onConflict: "household_id,dinner_date" }
      );
    },
    saveMenus: function (rows) {
      return sb.from("school_menu").upsert(
        rows.map(function (r) {
          return {
            household_id: store.household.id,
            menu_date: r.menu_date,
            breakfast: r.breakfast || "",
            lunch: r.lunch || "",
            note: r.note || "",
            updated_at: new Date().toISOString()
          };
        }),
        { onConflict: "household_id,menu_date" }
      );
    },
    saveSettings: function (patch) {
      var jobs = [];
      if (patch.household) jobs.push(sb.from("households").update(patch.household).eq("id", store.household.id));
      (patch.members || []).forEach(function (m) {
        jobs.push(
          sb
            .from("members")
            .update({
              display_name: m.display_name,
              color_key: m.color_key,
              color_hex: m.color_hex,
              savings_prize_id: m.savings_prize_id
            })
            .eq("id", m.id)
        );
      });
      (patch.chores || []).forEach(function (c) {
        if (c.id && c.id.length > 20) jobs.push(sb.from("chores").update(c).eq("id", c.id));
        else jobs.push(sb.from("chores").insert({ household_id: store.household.id, name: c.name, points: c.points, emoji: c.emoji, sort_order: c.sort_order }));
      });
      (patch.prizes || []).forEach(function (p) {
        if (p.id && p.id.length > 20) jobs.push(sb.from("prizes").update(p).eq("id", p.id));
        else jobs.push(sb.from("prizes").insert({ household_id: store.household.id, name: p.name, cost: p.cost, emoji: p.emoji, sort_order: p.sort_order }));
      });
      if (patch.pin) jobs.push(sb.rpc("set_parent_pin", { p_pin: patch.pin }));
      if (patch.countdown) {
        var cd = {
          household_id: store.household.id,
          title: patch.countdown.title,
          target_date: patch.countdown.target_date,
          target_time: patch.countdown.target_time || null,
          emoji: patch.countdown.emoji || "🎉"
        };
        if (patch.countdown.id && String(patch.countdown.id).length > 20) {
          jobs.push(sb.from("countdowns").update(cd).eq("id", patch.countdown.id));
        } else {
          jobs.push(sb.from("countdowns").insert(cd));
        }
      }
      if (patch.deleteCountdown) jobs.push(sb.from("countdowns").delete().eq("id", patch.deleteCountdown));
      return Promise.all(jobs);
    },
    checkPin: function (pin) {
      return sb.rpc("pin_ok", { p_pin: pin }).then(function (r) {
        return !!r.data;
      });
    },
    adjustStars: function (memberId, newBalance) {
      return sb.rpc("adjust_stars", { p_member_id: memberId, p_new_balance: newBalance }).then(function (r) {
        if (r.error) throw r.error;
      });
    },
    setPhoto: function (file) {
      var path = store.household.id + "/family.jpg";
      return sb.storage
        .from("family-photos")
        .upload(path, file, { upsert: true, contentType: file.type || "image/jpeg" })
        .then(function (up) {
          if (up.error) throw up.error;
          return sb.from("households").update({ photo_path: path }).eq("id", store.household.id);
        });
    }
  };

  function api() {
    return demo ? DemoStore : LiveStore;
  }
  function refresh() {
    return api()
      .load()
      .then(function () {
        return loadCalendar(false);
      })
      .then(function () {
        if (modalOpen()) return;
        renderAll();
      });
  }

  function hiddenGoogleMap() {
    var hidden = {};
    Object.keys(state.hiddenGoogleIds || {}).forEach(function (id) {
      hidden[id] = true;
    });
    (store.googleTombstones || []).forEach(function (row) {
      if (!row.google_event_id) return;
      if (row.hidden_until && new Date(row.hidden_until).getTime() < Date.now()) return;
      hidden[row.google_event_id] = true;
    });
    (store.hubEvents || []).forEach(function (ev) {
      if (ev.google_event_id) hidden[ev.google_event_id] = true;
    });
    return hidden;
  }

  function rememberHiddenGoogleId(id) {
    if (!id) return;
    state.hiddenGoogleIds[id] = true;
    try {
      var saved = JSON.parse(sessionStorage.getItem("familyhub.hiddenGoogle") || "{}");
      saved[id] = Date.now() + 20 * 60 * 1000;
      sessionStorage.setItem("familyhub.hiddenGoogle", JSON.stringify(saved));
    } catch (e) {}
  }

  function restoreHiddenGoogleIds() {
    try {
      var saved = JSON.parse(sessionStorage.getItem("familyhub.hiddenGoogle") || "{}");
      Object.keys(saved).forEach(function (id) {
        if (saved[id] > Date.now()) state.hiddenGoogleIds[id] = true;
      });
    } catch (e) {}
  }

  function rebuildCalendar() {
    var feeds = demo
      ? window.FamilyCalendar.demoEvents({
          ymd: ymd,
          startOfWeek: startOfWeek,
          addDays: addDays,
          nyWall: nyWall
        })
      : state.feedEvents || [];
    state.calendarEvents = window.FamilyHubEvents.mergeCalendar(
      feeds,
      (store.hubEvents || []).filter(function (e) { return e.sync_status !== "pending_delete"; }),
      Date.now() - 7 * 86400000,
      Date.now() + 42 * 86400000,
      hiddenGoogleMap()
    );
  }

  function paintCalendarScreens() {
    if (modalOpen()) return;
    if (state.screen === "today" || state.screen === "calendar") renderScreen(state.screen);
    else {
      renderToday();
      renderCalendar();
    }
  }

  function loadCalendar(force) {
    if (demo) {
      rebuildCalendar();
      state.calendarFeedsStatus = [];
      state.calendarError = null;
      state.calendarLoadedAt = Date.now();
      return Promise.resolve();
    }
    if (!force && state.calendarLoadedAt && Date.now() - state.calendarLoadedAt < CAL_REFRESH_MS) {
      rebuildCalendar();
      return Promise.resolve();
    }
    return sb.functions
      .invoke("family-calendar", { body: {} })
      .then(function (res) {
        if (res.error) throw res.error;
        var data = res.data || {};
        if (data.error) throw new Error(data.error);
        state.feedEvents = data.events || [];
        rebuildCalendar();
        state.calendarFeedsStatus = data.feeds || [];
        state.calendarError = null;
        state.calendarLoadedAt = Date.now();
      })
      .catch(function () {
        rebuildCalendar();
        state.calendarError = state.calendarEvents.length
          ? "Could not refresh Google Calendar right now. Showing the last events that loaded."
          : "Could not refresh Google Calendar right now. The rest of Family Hub still works.";
      });
  }

  /* ---------- UI helpers ---------- */
  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      t.classList.remove("on");
    }, 2200);
  }
  function ring(pct, color) {
    var r = 26,
      c = 2 * Math.PI * r,
      off = c * (1 - Math.min(pct, 1));
    return (
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="' +
      r +
      '" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="7"/><circle cx="32" cy="32" r="' +
      r +
      '" fill="none" stroke="' +
      color +
      '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' +
      c.toFixed(1) +
      '" stroke-dashoffset="' +
      off.toFixed(1) +
      '"/></svg>'
    );
  }
  function openModal(html, wide) {
    document.getElementById("modal").className = "modal" + (wide ? " wide" : "");
    document.getElementById("modal").innerHTML = '<button class="x" data-close="1">' + icon("x") + "</button>" + html;
    document.getElementById("overlay").classList.add("on");
  }
  function closeModal() {
    document.getElementById("overlay").classList.remove("on");
    state.pinBuf = "";
    state.pinAction = null;
  }
  function focusedField() {
    var el = document.activeElement;
    if (!el) return false;
    var tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }
  function modalOpen() {
    return document.getElementById("overlay").classList.contains("on");
  }
  function captureView() {
    var grid = document.querySelector("#settings .settingsgrid");
    var active = document.activeElement;
    var focus = null;
    if (active && active !== document.body && document.getElementById("appRoot").contains(active)) {
      focus = {
        id: active.id || "",
        attr: "",
        value: ""
      };
      ["data-feedlabel", "data-feedurl", "data-feedperson", "data-memname", "data-chorename", "data-chorepts", "data-prizename", "data-prizecost", "data-starbal", "data-goal"].forEach(function (name) {
        if (active.getAttribute(name)) {
          focus.attr = name;
          focus.value = active.getAttribute(name);
        }
      });
    }
    return {
      settings: grid ? grid.scrollTop : 0,
      windowY: window.scrollY || 0,
      focus: focus
    };
  }
  function restoreView(view) {
    if (!view) return;
    var grid = document.querySelector("#settings .settingsgrid");
    if (grid) grid.scrollTop = view.settings;
    if (view.windowY) window.scrollTo(0, view.windowY);
    if (!view.focus || modalOpen()) return;
    var el = null;
    if (view.focus.id) el = document.getElementById(view.focus.id);
    else if (view.focus.attr) el = document.querySelector("[" + view.focus.attr + '="' + view.focus.value + '"]');
    if (el && el.focus) el.focus();
  }

  /* ---------- nav ---------- */
  function navItems() {
    var items = [
      ["today", "Today"],
      ["calendar", "Calendar"],
      ["chores", "Chores"],
      ["meals", "Meals"],
      ["tasks", "Tasks"]
    ];
    if (demo || isParent()) items.push(["settings", "Settings"]);
    return items;
  }
  function renderNav() {
    var pending = pendingApprovals().length;
    document.getElementById("nav").innerHTML = navItems()
      .map(function (n) {
        return (
          '<button class="navbtn' +
          (state.screen === n[0] ? " on" : "") +
          '" data-go="' +
          n[0] +
          '">' +
          icon(n[0]) +
          "<span>" +
          n[1] +
          "</span>" +
          (n[0] === "chores" && pending ? '<span class="badge">' + pending + "</span>" : "") +
          "</button>"
        );
      })
      .join("");
    document.getElementById("nightBtn").innerHTML = icon(state.night ? "sun" : "moon");
  }
  function go(s) {
    state.screen = s;
    ["today", "calendar", "chores", "meals", "tasks", "settings"].forEach(function (k) {
      var el = document.getElementById(k);
      if (el) el.classList.toggle("on", k === s);
    });
    renderNav();
    renderScreen(s);
  }

  /* ---------- TODAY ---------- */
  function dueClass(task) {
    if (!task.due_at || task.done) return "";
    var due = new Date(task.due_at);
    var now = new Date();
    if (due < now) return "late";
    if (due - now < 36 * 3600 * 1000) return "soon";
    return "";
  }
  function agendaTasks(dayIso) {
    return (store.tasks || [])
      .filter(function (t) {
        if (t.done || !t.due_at) return false;
        return ymd(new Date(t.due_at)) === dayIso;
      })
      .sort(function (a, b) {
        return new Date(a.due_at) - new Date(b.due_at);
      });
  }
  function agendaItems(dayIso) {
    var items = [];
    (state.calendarEvents || []).forEach(function (e) {
      if (e.date !== dayIso) return;
      var who = personByKey(e.person_key);
      items.push({
        id: e.id,
        title: e.title,
        due_at: e.all_day ? null : e.start,
        all_day: !!e.all_day,
        whoKey: e.person_key,
        whoName: who.name,
        sub: e.all_day ? "All day" : who.name,
        source: "calendar"
      });
    });
    agendaTasks(dayIso).forEach(function (t) {
      var whoId = t.assignee_id || "family";
      items.push({
        id: t.id,
        title: t.title,
        due_at: t.due_at,
        all_day: false,
        whoKey: (memberById(whoId) || {}).color_key || "family",
        whoId: whoId,
        whoName: person(whoId).name,
        sub: t.tag || person(whoId).name,
        source: "task"
      });
    });
    items.sort(function (a, b) {
      if (a.all_day && !b.all_day) return -1;
      if (!a.all_day && b.all_day) return 1;
      return new Date(a.due_at || 0) - new Date(b.due_at || 0);
    });
    return items;
  }
  function menuFor(iso) {
    return (store.menus || []).filter(function (m) {
      return m.menu_date === iso;
    })[0];
  }
  function menuHasFood(m) {
    return !!(m && (m.breakfast || m.lunch || m.note));
  }
  function schoolFocus() {
    var today = ymd();
    var hour = parseInt(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()), 10);
    var dow = new Date(today + "T12:00:00").getDay();
    var weekend = dow === 0 || dow === 6;
    var iso = today;
    var label = "Today";
    if (weekend || hour >= 14) {
      iso = addDays(today, 1);
      while ([0, 6].indexOf(new Date(iso + "T12:00:00").getDay()) >= 0) iso = addDays(iso, 1);
      label = iso === addDays(today, 1) ? "Tomorrow" : weekdayShort(iso);
    }
    return { iso: iso, label: label, menu: menuFor(iso) };
  }
  function schoolCardHtml() {
    var focus = schoolFocus();
    if (!menuHasFood(focus.menu)) return "";
    var m = focus.menu;
    var closed = /no school/i.test(m.note || "");
    return (
      '<div class="card school"><div class="chead" style="margin-bottom:10px"><h2>At school today</h2><span class="sub">' +
      esc(focus.label) +
      '</span></div><div class="ml">' +
      (closed
        ? '<div class="m"><div class="k">🏫 No school</div><b>' + esc(m.note) + "</b></div>"
        : '<div class="m"><div class="k">🥞 Breakfast</div><b>' +
          esc(m.breakfast || "—") +
          '</b></div><div class="m"><div class="k">🍗 Lunch</div><b>' +
          esc(m.lunch || "—") +
          "</b></div>" +
          (m.note ? '<div class="muted" style="margin-top:8px;font-weight:800">' + esc(m.note) + "</div>" : "")) +
      "</div></div>"
    );
  }
  function renderToday() {
    var now = new Date();
    var p = nyParts(now);
    var today = ymd();
    var tom = addDays(today, 1);
    var agenda = agendaItems(today);
    var tomorrow = agendaItems(tom);
    var pending = pendingApprovals();
    var next = agenda.filter(function (t) {
      return t.due_at && new Date(t.due_at) >= now;
    })[0];
    var cd = "";
    if (next) {
      var mins = Math.max(0, Math.round((new Date(next.due_at) - now) / 60000));
      cd = mins >= 60 ? "in " + Math.floor(mins / 60) + " hr " + (mins % 60) + " min" : "in " + mins + " min";
    }
    var upcoming = upcomingCountdowns();

    function kidMini(k) {
      var prize = prizeById(k.savings_prize_id);
      var cost = prize ? prize.cost : 0;
      var pct = cost ? k.star_balance / cost : 0;
      return (
        '<div class="kidmini ' +
        k.color_key +
        '">' +
        avatar(k.id) +
        '<div class="kn"><div class="nmrow"><b>' +
        esc(k.display_name) +
        '</b><span class="bal">' +
        k.star_balance +
        ' ★</span></div><div class="goal">' +
        (prize ? esc(prize.emoji + " " + prize.name) + " · " + Math.max(0, cost - k.star_balance) + " ★ to go" : "No savings goal yet") +
        '</div><div class="bar"><i style="width:' +
        Math.round(Math.min(pct, 1) * 100) +
        '%"></i></div></div><div class="ringwrap">' +
        ring(pct, "var(--c)") +
        '<div class="pct">' +
        Math.round(Math.min(pct, 1) * 100) +
        "%</div></div></div>"
      );
    }

    var agendaHtml = agenda.length
      ? agenda
          .map(function (a) {
            var cls = personByKey(a.whoKey).cls;
            var past = a.due_at && new Date(a.due_at) < now;
            var isNow = next && next.id === a.id;
            var whoId = a.whoId || ((store.members || []).filter(function (m) { return m.color_key === a.whoKey; })[0] || {}).id || "family";
            return (
              '<div class="aitem ' +
              cls +
              (past ? " past" : "") +
              (isNow ? " now" : "") +
              '"><div class="tm">' +
              (a.all_day ? "All day" : fmtTime(new Date(a.due_at))) +
              '</div><div class="tt"><b>' +
              esc(a.title) +
              "</b><span>" +
              esc(a.sub) +
              "</span></div>" +
              '<span class="who ' +
              cls +
              '">' +
              avatar(whoId) +
              esc(a.whoName) +
              "</span></div>"
            );
          })
          .join("")
      : '<div class="muted" style="font-weight:700;padding:12px">Nothing on the calendar or task list for today.</div>';

    document.getElementById("today").innerHTML =
      '<div class="card hero"><div><div class="greet">' +
      greeting() +
      ", " +
      esc(store.household.name) +
      ' ☀️</div><div class="clock" id="clockFace">' +
      p.hour +
      ":" +
      p.minute +
      "<small>" +
      p.dayPeriod +
      '</small></div><div class="date">' +
      p.weekday +
      ", " +
      p.month +
      " " +
      p.day +
      ", " +
      p.year +
      "</div></div>" +
      '<svg class="heroart" viewBox="0 0 300 196" preserveAspectRatio="xMaxYMid slice"><circle cx="232" cy="78" r="46" fill="#F8C35A" opacity=".85"/><circle cx="232" cy="78" r="62" fill="#F8C35A" opacity=".22"/><g fill="#fff" opacity=".8"><ellipse cx="120" cy="60" rx="40" ry="14"/><ellipse cx="140" cy="52" rx="26" ry="16"/><ellipse cx="262" cy="140" rx="44" ry="13"/></g><path d="M0 170 Q80 140 160 165 T300 158 V196 H0z" fill="#F3C9A3" opacity=".55"/><path d="M0 184 Q90 160 180 182 T300 176 V196 H0z" fill="#E9B48C" opacity=".5"/></svg></div>' +
      '<div class="card wx"><div class="loc">' +
      icon("pin") +
      'Green Cove Springs</div><div class="wxrow"><div><div class="t">' +
      (weather.temp == null ? "—" : weather.temp + "°") +
      '</div><div class="d">' +
      esc(weather.label) +
      '</div></div><div class="wxhl" style="margin-left:auto;text-align:right;font-size:16px;font-weight:800;color:var(--ink2);line-height:1.45"><div>High <b style="color:var(--ink)">' +
      (weather.high == null ? "—" : weather.high + "°") +
      '</b></div><div>Low <b style="color:var(--frost)">' +
      (weather.low == null ? "—" : weather.low + "°") +
      '</b></div><div>Rain <b style="color:var(--ink)">' +
      (weather.rain == null ? "—" : weather.rain + "%") +
      "</b></div></div></div></div>" +
      '<div class="card agenda"><div class="chead"><h2>Today’s agenda</h2><span class="sub">' +
      agenda.length +
      ' items</span></div><div class="alist">' +
      (state.hubEventsError ? '<div class="calert">' + esc(state.hubEventsError) + "</div>" : "") +
      (state.calendarError ? '<div class="calert">' + esc(state.calendarError) + "</div>" : "") +
      agendaHtml +
      '</div><div class="tmrw"><div class="th"><b>Tomorrow</b><span>' +
      longDate(tom) +
      "</span></div>" +
      (tomorrow.length
        ? tomorrow
            .map(function (t) {
              return (
                '<div class="trow ' +
                personByKey(t.whoKey).cls +
                '"><span class="tm">' +
                (t.all_day ? "All day" : fmtTime(new Date(t.due_at))) +
                '</span><span class="dot"></span><span class="nm">' +
                esc(t.title) +
                '</span><span class="wn">' +
                esc(t.whoName) +
                "</span></div>"
              );
            })
            .join("")
        : '<div class="muted" style="font-weight:700">Nothing timed for tomorrow yet.</div>') +
      "</div></div>" +
      '<div class="rightcol"><div class="card upnext"><div class="ring"></div><div class="k">Up next</div><div class="cd">' +
      (next ? cd : "All clear") +
      '</div><div class="uev">' +
      (next ? esc(next.title) : "Nothing else timed today") +
      '</div><div class="mt">' +
      (next ? fmtTime(new Date(next.due_at)) + " · " + esc(next.whoName) : "Enjoy the rest of the day") +
      "</div></div>" +
      schoolCardHtml() +
      '<div class="card grow photo-card">' +
      (store.photoUrl
        ? '<img src="' + esc(store.photoUrl) + '" alt="Family photo">'
        : '<div class="photo-ph">Family photo · add it in Settings</div>') +
      "</div></div>" +
      '<div class="rightcol"><div class="card grow"><div class="chead"><h2>Star Bank</h2><span class="sub">' +
      pending.length +
      " waiting for OK</span></div>" +
      kids()
        .map(kidMini)
        .join("") +
      '<div class="pend"><div class="th">Waiting for parent OK</div>' +
      pending
        .slice(0, 3)
        .map(function (a) {
          return (
            '<div class="pr ' +
            person(a.kid).cls +
            '">' +
            avatar(a.kid) +
            "<span>" +
            esc(person(a.kid).name) +
            " · " +
            esc(a.what) +
            '</span><span class="w">' +
            (a.s > 0 ? "+" : "−") +
            Math.abs(a.s) +
            " ★</span></div>"
          );
        })
        .join("") +
      (pending.length
        ? '<button class="more" data-go="chores">Review & approve</button>'
        : '<div class="muted" style="font-weight:700;margin-top:8px">Nothing to approve</div>') +
      "</div></div>" +
      countdownCardsHtml(upcoming) +
      "</div>";
  }

  function countdownInstant(c) {
    var time = c.target_time ? String(c.target_time).slice(0, 5) : "";
    if (time) return new Date(nyWall(c.target_date, time)).getTime();
    return new Date(nyWall(c.target_date, "23:59")).getTime();
  }

  function upcomingCountdowns() {
    var now = Date.now();
    var today = ymd();
    return (store.countdowns || [])
      .filter(function (c) {
        if (!c.target_date) return false;
        if (c.target_time) return countdownInstant(c) >= now;
        return c.target_date >= today;
      })
      .sort(function (a, b) {
        return countdownInstant(a) - countdownInstant(b);
      });
  }

  function countdownDays(c) {
    var today = ymd();
    if (c.target_time && c.target_date === today) {
      var mins = Math.max(0, Math.round((countdownInstant(c) - Date.now()) / 60000));
      if (mins < 60) return { n: mins, unit: "min" };
      return { n: Math.ceil(mins / 60), unit: "hr" };
    }
    var days = Math.round((Date.parse(c.target_date + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) / 86400000);
    return { n: Math.max(0, days), unit: days === 1 ? "day" : "days" };
  }

  function countdownCardsHtml(list) {
    var shown = (list || []).slice(0, 3);
    if (!shown.length) {
      return '<div class="card countdown"><div><b>No upcoming countdowns</b><span>A parent can add one in Settings</span></div></div>';
    }
    return shown
      .map(function (c) {
        var left = countdownDays(c);
        var when = longDate(c.target_date) + (c.target_time ? " · " + fmtTime(new Date(nyWall(c.target_date, String(c.target_time).slice(0, 5)))) : "");
        return (
          '<div class="card countdown"><div class="big">' +
          left.n +
          "<small>" +
          left.unit +
          "</small></div><div><b>" +
          esc(c.title) +
          "</b><span>" +
          esc(when) +
          '</span></div><div class="emo">' +
          esc(c.emoji || "🎉") +
          "</div></div>"
        );
      })
      .join("");
  }

  function hubManageHtml() {
    if (!(demo || isParent())) return "";
    var rows = (store.hubEvents || []).slice().sort(function (a, b) {
      return String(a.starts_at || a.start_date || "").localeCompare(String(b.starts_at || b.start_date || ""));
    });
    if (state.hubEventsError) {
      return '<div class="card hublst"><div class="calert">' + esc(state.hubEventsError) + "</div></div>";
    }
    var open = !!state.hubManageOpen;
    return (
      '<div class="card hublst' + (open ? " open" : "") + '"><button class="hubtoggle" data-hubmanage="1">Manage hub events (' + rows.length + ")</button>" +
      (open
        ? (rows.length
          ? rows.map(function (ev) {
            var when = "";
            try {
              when = ev.all_day ? longDate(ev.start_date) : longDate(ymd(new Date(ev.starts_at)));
            } catch (e) {
              when = "Date unavailable";
            }
            var note = ev.sync_status === "pending_delete" ? " · deleting" : (ev.sync_status === "error" || ev.sync_status === "pending" ? " · not synced" : "");
            return (
              '<button class="hubrow ' + personByKey(ev.assignee).cls + '" data-hubevent="' + ev.id + '">' +
              "<b>" + esc(ev.title) + "</b><span>" + esc(personByKey(ev.assignee).name) + " · " + esc(when) +
              note + "</span></button>"
            );
          }).join("")
          : '<p class="muted" style="font-weight:700;margin-top:8px">No hub events.</p>')
        : "") +
      "</div>"
    );
  }

  function renderCalendar() {
    document.getElementById("calendar").innerHTML = window.FamilyCalendar.render({
      state: state,
      events: state.calendarEvents,
      feedStatus: state.calendarFeedsStatus,
      error: state.calendarError,
      hubError: state.hubEventsError,
      demo: demo,
      tz: TZ,
      ymd: ymd,
      addDays: addDays,
      startOfWeek: startOfWeek,
      weekdayShort: weekdayShort,
      longDate: longDate,
      personByKey: personByKey,
      filterKeys: filterKeys(),
      esc: esc,
      icon: icon,
      canEdit: demo || isParent()
    });
    if (window.FamilyCalendar.fitOverlapColumns) window.FamilyCalendar.fitOverlapColumns(document.getElementById("calendar"));
    var wrap = document.querySelector("#calendar .calwrap");
    if (wrap && state.calView === "week") wrap.scrollTop = 0;
    if (dayPanelOpen()) renderDayPanel();
  }

  function eventHour(iso) {
    var parts = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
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

  function dayPanelOpen() {
    var back = document.getElementById("dayBack");
    return !!(back && back.classList.contains("on"));
  }

  function closeDayPanel() {
    var back = document.getElementById("dayBack");
    if (back) back.classList.remove("on");
    state.dayPanel = null;
  }

  function dayPanelTitle(iso, hour) {
    var dt = new Date(iso + "T12:00:00");
    var label =
      new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: TZ }).format(dt) +
      " " +
      new Intl.DateTimeFormat("en-US", { month: "short", timeZone: TZ }).format(dt) +
      " " +
      Number(iso.slice(8));
    if (hour == null || hour === "") return label;
    var h = Number(hour);
    var ap = h >= 12 ? "PM" : "AM";
    var hh = h % 12;
    if (!hh) hh = 12;
    return label + " · " + hh + " " + ap;
  }

  function dayPanelEvents(iso, hour) {
    return (state.calendarEvents || []).filter(function (e) {
      if (state.filters[e.person_key] === false) return false;
      if (e.date !== iso) return false;
      if (hour == null || hour === "") return true;
      if (e.all_day) return false;
      var startH = eventHour(e.start);
      var endH = eventHour(e.end);
      if (endH <= startH) endH = startH + 0.5;
      return startH < Number(hour) + 1 && endH > Number(hour);
    }).sort(function (a, b) {
      if (!!a.all_day !== !!b.all_day) return a.all_day ? -1 : 1;
      return String(a.start || "").localeCompare(String(b.start || ""));
    });
  }

  function hubEventDate(hub) {
    if (!hub) return ymd();
    if (hub.all_day && hub.start_date) return hub.start_date;
    if (hub.starts_at) return ymd(new Date(hub.starts_at));
    return hub.start_date || ymd();
  }

  function localInputValue(d) {
    var p = nyParts(d);
    var date = ymd(d);
    var hh = String(parseInt(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(d), 10)).padStart(2, "0");
    return date + "T" + hh + ":" + p.minute;
  }

  function hubEventFormHtml(ev) {
    ev = ev || {};
    var startLocal = ev.starts_at ? new Date(ev.starts_at) : new Date();
    var endLocal = ev.ends_at ? new Date(ev.ends_at) : new Date(startLocal.getTime() + 3600000);
    state.editingHubId = ev.id || "";
    return (
      '<div class="dayform">' +
        "<h3>" + (ev.id ? "Edit event" : "New event") + "</h3>" +
        '<input type="hidden" id="evId" value="' + esc(ev.id || "") + '">' +
        '<label class="field"><span>Title</span><input id="evTitle" value="' + esc(ev.title || "") + '"></label>' +
        '<label class="field"><span>Who</span><select id="evWho">' +
        filterKeys().map(function (k) {
          return '<option value="' + k + '"' + ((ev.assignee || "family") === k ? " selected" : "") + ">" + esc(personByKey(k).name) + "</option>";
        }).join("") +
        "</select></label>" +
        '<label class="field"><span>All day</span><select id="evAllDay"><option value="0"' + (!ev.all_day ? " selected" : "") + ">No</option><option value=\"1\"" + (ev.all_day ? " selected" : "") + ">Yes</option></select></label>" +
        '<label class="field"><span>Starts</span><input id="evStart" type="datetime-local" value="' + esc(localInputValue(startLocal)) + '"></label>' +
        '<label class="field"><span>Ends</span><input id="evEnd" type="datetime-local" value="' + esc(localInputValue(endLocal)) + '"></label>' +
        '<label class="field"><span>Repeat</span><select id="evRepeat"><option value="">Does not repeat</option><option value="weekly"' + (ev.repeat_rule === "weekly" ? " selected" : "") + ">Weekly</option><option value=\"monthly\"" + (ev.repeat_rule === "monthly" ? " selected" : "") + ">Monthly</option><option value=\"yearly\"" + (ev.repeat_rule === "yearly" ? " selected" : "") + ">Yearly</option></select></label>" +
        '<label class="field"><span>Notes</span><textarea id="evNotes">' + esc(ev.notes || "") + "</textarea></label>" +
        (ev.sync_status === "error" ? '<p class="muted">Not synced to Google yet.</p><button class="btn" data-retryevent="' + ev.id + '">Retry Google sync</button>' : "") +
        '<div class="mbtns"><button data-cancelform="1">Cancel</button>' +
        (ev.id ? '<button data-delevent="' + ev.id + '">Delete</button>' : "") +
        '<button class="go" data-saveevent="' + (ev.id || "") + '">Save</button></div>' +
      "</div>"
    );
  }

  function renderDayPanel(force) {
    var panel = state.dayPanel;
    var back = document.getElementById("dayBack");
    var box = document.getElementById("dayPanel");
    if (!panel || !back || !box) return;
    if (!force && (panel.mode === "edit" || panel.mode === "add") && document.getElementById("evTitle")) {
      back.classList.add("on");
      return;
    }
    if (panel.mode === "edit" || panel.mode === "add") {
      box.innerHTML =
        '<div class="dhead"><button class="btn" data-cancelform="1">Back</button><button class="btn" data-closeday="1" aria-label="Close">✕</button></div>' +
        hubEventFormHtml(panel.draft || {});
      box.classList.add("editing");
      back.classList.add("on");
      return;
    }
    box.classList.remove("editing");
    var rows = dayPanelEvents(panel.date, panel.hour);
    var canEdit = demo || isParent();
    var chips = filterKeys().map(function (key) {
      var p = personByKey(key);
      return '<button class="chip ' + p.cls + (state.filters[key] !== false ? " on" : " off") + '" data-filter="' + key + '"><span class="dot"></span>' + esc(p.name) + "</button>";
    }).join("");
    box.innerHTML =
      '<div class="dhead"><h3>' + esc(dayPanelTitle(panel.date, panel.hour)) + '</h3><button class="btn" data-closeday="1" aria-label="Close">✕</button></div>' +
      '<div class="chips daychips">' + chips + "</div>" +
      (panel.hour != null && panel.hour !== "" ? '<button class="btn" data-wholeday="' + esc(panel.date) + '">See whole day</button>' : "") +
      (rows.length
        ? rows.map(function (e) {
          var p = personByKey(e.person_key);
          var when = e.all_day ? "All day" : fmtTime(new Date(e.start)) + " – " + fmtTime(new Date(e.end));
          var hub = !!e.hub_id;
          var focused = !!(panel.focusId && (e.id === panel.focusId || e.hub_id === panel.focusId));
          var attr = hub ? ' data-hubevent="' + esc(e.hub_id) + '"' : ' data-feedevent="' + esc(e.id) + '"';
          return (
            '<div class="dayrow ' + p.cls + (focused ? " focus" : " compact") + '" data-focus="' + esc(e.id) + '"><span class="dot"></span><button class="tx"' + attr + ">" +
            "<b>" + esc(e.title) + "</b><span>" + esc(when) + " · " + esc(p.name) + "</span>" +
            (focused && e.location ? "<span>" + esc(e.location) + "</span>" : "") +
            (focused && (e.notes || e.description) ? "<span>" + esc(e.notes || e.description) + "</span>" : "") +
            (focused && !hub ? "<span>From Google</span>" : "") +
            "</button>" +
            (focused && hub && canEdit
              ? '<div class="acts"><button data-edithub="' + esc(e.hub_id) + '">Edit</button><button data-delevent="' + esc(e.hub_id) + '">Delete</button></div>'
              : "") +
            "</div>"
          );
        }).join("")
        : '<p class="muted" style="font-weight:700;margin-top:12px">No events in this view.</p>');
    back.classList.add("on");
    var focusRow = box.querySelector(".dayrow.focus");
    if (focusRow) focusRow.scrollIntoView({ block: "nearest" });
  }

  function openDayPanel(iso, hour, focusId) {
    state.dayPanel = {
      date: iso,
      hour: hour == null || hour === "" ? null : Number(hour),
      focusId: focusId || null,
      mode: "view",
      draft: null
    };
    renderDayPanel(true);
  }

  function openEventInPanel(calEv) {
    if (!calEv || !calEv.date) return;
    openDayPanel(calEv.date, null, calEv.id);
  }

  function calendarEventFromTap(t) {
    var dayHost = t.closest("[data-day], .mc");
    var day = dayHost ? (dayHost.getAttribute("data-day") || dayHost.getAttribute("data-daypanel")) : "";
    if (t.dataset.feedevent) {
      return (state.calendarEvents || []).filter(function (e) { return e.id === t.dataset.feedevent; })[0] || null;
    }
    if (t.dataset.hubevent) {
      var matches = (state.calendarEvents || []).filter(function (e) { return e.hub_id === t.dataset.hubevent; });
      if (day) {
        var sameDay = matches.filter(function (e) { return e.date === day; })[0];
        if (sameDay) return sameDay;
      }
      if (matches[0]) return matches[0];
      var hub = (store.hubEvents || []).filter(function (e) { return e.id === t.dataset.hubevent; })[0];
      if (!hub) return null;
      return { id: hub.id, hub_id: hub.id, date: hubEventDate(hub) };
    }
    return null;
  }

  function openHubForm(hub, mode) {
    var date = hubEventDate(hub);
    state.dayPanel = {
      date: date,
      hour: null,
      focusId: hub && hub.id ? hub.id : null,
      mode: mode || (hub && hub.id ? "edit" : "add"),
      draft: hub
    };
    renderDayPanel(true);
  }

  function hourFromPoint(col, clientY) {
    var rect = col.getBoundingClientRect();
    var hour = 7 + Math.floor(((clientY - rect.top) / Math.max(rect.height, 1)) * 14);
    if (hour < 7) hour = 7;
    if (hour > 20) hour = 20;
    return hour;
  }

  function openAddAt(iso, hour) {
    if (!demo && !isParent()) {
      openDayPanel(iso, hour);
      return;
    }
    var hh = String(hour).padStart(2, "0");
    var endHour = Math.min(Number(hour) + 1, 21);
    openHubForm({
      id: "",
      title: "",
      notes: "",
      assignee: "family",
      all_day: false,
      repeat_rule: "",
      start_date: iso,
      end_date: iso,
      starts_at: nyWall(iso, hh + ":00"),
      ends_at: nyWall(iso, String(endHour).padStart(2, "0") + ":00"),
      sync_status: "pending"
    }, "add");
  }

  function countdownModal(cd) {
    cd = cd || { id: "", title: "", target_date: ymd(), target_time: "", emoji: "🎉" };
    var emojis = ["🎆", "🥂", "🎉", "🎄", "🎂", "🎈", "🏖️", "✈️", "🎃", "🦃", "🐰", "❤️", "🏫", "⚽", "🎁", "⭐"];
    openModal(
      "<h3>" + (cd.id ? "Edit countdown" : "New countdown") + "</h3>" +
        '<label class="field"><span>Name</span><input id="cdTitle" value="' + esc(cd.title || "") + '"></label>' +
        '<label class="field"><span>Date</span><input id="cdDate" type="date" value="' + esc(cd.target_date || "") + '"></label>' +
        '<label class="field"><span>Time (optional)</span><input id="cdTime" type="time" value="' + esc(cd.target_time ? String(cd.target_time).slice(0, 5) : "") + '"></label>' +
        '<div class="field"><span>Emoji</span><div class="emojipick">' +
        emojis.map(function (e) {
          return '<button type="button" data-pickemoji="' + e + '">' + e + "</button>";
        }).join("") +
        '</div><input id="cdEmoji" value="' + esc(cd.emoji || "🎉") + '" placeholder="Or paste any emoji"></div>' +
        '<div class="mbtns"><button data-close="1">Cancel</button>' +
        '<button class="go" data-savecd="' + (cd.id || "") + '">Save</button></div>',
      true
    );
  }

  function eventDetailsModal(title, assignee, allDay, startsAt, endsAt, startDate, notes) {
    openModal(
      "<h3>" + esc(title) + "</h3>" +
        '<p class="muted">' + esc(personByKey(assignee).name) + " · " +
        (allDay ? "All day · " + esc(longDate(startDate)) : esc(fmtTime(new Date(startsAt)) + " – " + fmtTime(new Date(endsAt)))) +
        "</p>" +
        (notes ? '<p class="muted">' + esc(notes) + "</p>" : "") +
        '<div class="mbtns"><button data-close="1">Close</button></div>'
    );
  }

  function hubEventModal(ev) {
    ev = ev || {
      id: "",
      title: "",
      notes: "",
      assignee: "family",
      all_day: false,
      repeat_rule: "",
      start_date: ymd(),
      end_date: ymd(),
      starts_at: nyWall(ymd(), "16:00"),
      ends_at: nyWall(ymd(), "17:00"),
      sync_status: "pending"
    };
    var startLocal = ev.starts_at ? new Date(ev.starts_at) : new Date();
    var endLocal = ev.ends_at ? new Date(ev.ends_at) : new Date(startLocal.getTime() + 3600000);
    function localValue(d) {
      var p = nyParts(d);
      var date = ymd(d);
      var hh = String(parseInt(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(d), 10)).padStart(2, "0");
      return date + "T" + hh + ":" + p.minute;
    }
    state.editingHubId = ev.id || "";
    openModal(
      "<h3>" + (ev.id ? "Edit event" : "New event") + "</h3>" +
        '<input type="hidden" id="evId" value="' + esc(ev.id || "") + '">' +
        '<label class="field"><span>Title</span><input id="evTitle" value="' + esc(ev.title) + '"></label>' +
        '<label class="field"><span>Who</span><select id="evWho">' +
        filterKeys().map(function (k) {
          return '<option value="' + k + '"' + ((ev.assignee || "family") === k ? " selected" : "") + ">" + esc(personByKey(k).name) + "</option>";
        }).join("") +
        "</select></label>" +
        '<label class="field"><span>All day</span><select id="evAllDay"><option value="0"' + (!ev.all_day ? " selected" : "") + ">No</option><option value=\"1\"" + (ev.all_day ? " selected" : "") + ">Yes</option></select></label>" +
        '<label class="field"><span>Starts</span><input id="evStart" type="datetime-local" value="' + esc(localValue(startLocal)) + '"></label>' +
        '<label class="field"><span>Ends</span><input id="evEnd" type="datetime-local" value="' + esc(localValue(endLocal)) + '"></label>' +
        '<label class="field"><span>Repeat</span><select id="evRepeat"><option value="">Does not repeat</option><option value="weekly"' + (ev.repeat_rule === "weekly" ? " selected" : "") + ">Weekly</option><option value=\"monthly\"" + (ev.repeat_rule === "monthly" ? " selected" : "") + ">Monthly</option><option value=\"yearly\"" + (ev.repeat_rule === "yearly" ? " selected" : "") + ">Yearly</option></select></label>" +
        '<label class="field"><span>Notes</span><textarea id="evNotes">' + esc(ev.notes || "") + "</textarea></label>" +
        (ev.sync_status === "error" ? '<p class="muted">Not synced to Google yet.</p><button class="btn" data-retryevent="' + ev.id + '">Retry Google sync</button>' : "") +
        '<div class="mbtns"><button data-close="1">Cancel</button>' +
        (ev.id ? '<button data-delevent="' + ev.id + '">Delete</button>' : "") +
        '<button class="go" data-saveevent="' + (ev.id || "") + '">Save</button></div>',
      true
    );
  }

  function readHubForm(id) {
    var startVal = document.getElementById("evStart").value;
    var endVal = document.getElementById("evEnd").value;
    var allDay = document.getElementById("evAllDay").value === "1";
    var formId = (document.getElementById("evId") || {}).value || "";
    return {
      id: formId || state.editingHubId || id || "",
      title: document.getElementById("evTitle").value.trim(),
      notes: document.getElementById("evNotes").value.trim(),
      assignee: document.getElementById("evWho").value,
      all_day: allDay,
      repeat_rule: document.getElementById("evRepeat").value || null,
      start_date: startVal.slice(0, 10),
      end_date: endVal.slice(0, 10),
      starts_at: allDay ? null : nyWall(startVal.slice(0, 10), startVal.slice(11, 16)),
      ends_at: allDay ? null : nyWall(endVal.slice(0, 10), endVal.slice(11, 16)),
      sync_status: "pending"
    };
  }

  function syncHubEvent(id, deleting, updating, googleEventId, googleCalendarId) {
    if (demo) return Promise.resolve();
    var body = deleting
      ? { action: "delete", event_id: id, delete_id: id, google_event_id: googleEventId || null, google_calendar_id: googleCalendarId || null }
      : { action: "sync", event_id: id, update: !!updating };
    return sb.functions.invoke("family-events-sync", { body: body }).then(function (res) {
      var data = res.data;
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch (e) { data = null; }
      }
      if (res.error) throw new Error((data && data.error) || res.error.message || "Google sync failed");
      if (data && data.error) throw new Error(data.error);
      var failed = ((data && data.results) || []).filter(function (r) { return r && r.ok === false; })[0];
      if (failed) throw new Error(failed.error || "Google sync failed");
      if (!deleting && id && !(data && data.results && data.results.length)) throw new Error("Google sync did not find the hub event");
      if (deleting && !(data && data.deleted)) throw new Error("Google delete did not finish");
    });
  }

  function applyHubLocal(payload) {
    store.hubEvents = store.hubEvents || [];
    if (payload.id) {
      var found = false;
      store.hubEvents = store.hubEvents.map(function (e) {
        if (e.id !== payload.id) return e;
        found = true;
        return Object.assign({}, e, payload);
      });
      if (!found) store.hubEvents.push(payload);
    } else {
      payload.id = payload.id || uid();
      store.hubEvents.push(payload);
    }
    rebuildCalendar();
    paintCalendarScreens();
    return payload.id;
  }

  function removeHubLocal(id) {
    var existing = (store.hubEvents || []).filter(function (e) { return e.id === id; })[0];
    if (existing && existing.google_event_id) rememberHiddenGoogleId(existing.google_event_id);
    store.hubEvents = (store.hubEvents || []).filter(function (e) { return e.id !== id; });
    rebuildCalendar();
    paintCalendarScreens();
  }

  /* ---------- CHORES ---------- */
  function completionFor(kidId, choreId) {
    return todayCompletions().filter(function (c) {
      return c.member_id === kidId && c.chore_id === choreId;
    })[0];
  }
  function kidCard(k) {
    var prize = prizeById(k.savings_prize_id);
    var cost = prize ? prize.cost : 0;
    var pct = cost ? k.star_balance / cost : 0;
    var doneN = todayCompletions().filter(function (c) {
      return c.member_id === k.id && c.status === "approved";
    }).length;
    var tiles = store.chores
      .map(function (c) {
        var rec = completionFor(k.id, c.id);
        var st = rec ? (rec.status === "approved" ? "done" : rec.status === "waiting" ? "wait" : "") : "";
        return (
          '<button class="tile ' +
          st +
          '" data-chore="' +
          k.id +
          "|" +
          c.id +
          '"><span class="te">' +
          (st === "done" ? "✅" : c.emoji) +
          '</span><span class="tn">' +
          esc(c.name) +
          (st === "wait" ? '<span class="st">⏳ Waiting for parent OK</span>' : "") +
          '</span><span class="tp">' +
          (st === "done" ? "+" : "") +
          c.points +
          " ★</span></button>"
        );
      })
      .join("");
    return (
      '<div class="card kidcard ' +
      k.color_key +
      '"><div class="kidtop">' +
      avatar(k.id) +
      '<div class="nm"><b>' +
      esc(k.display_name) +
      "</b><span>" +
      doneN +
      " of " +
      store.chores.length +
      ' chores approved today</span></div><div class="bal"><b>' +
      k.star_balance +
      ' ★</b><span>star balance</span></div></div><div class="goalrow"><div class="ringwrap">' +
      ring(pct, "var(--c)") +
      '<div class="pct">' +
      Math.round(Math.min(pct, 1) * 100) +
      '%</div></div><div class="g"><span>Saving for</span><b>' +
      (prize ? esc(prize.emoji + " " + prize.name) + " · " + prize.cost + " ★" : "Pick a goal in Settings") +
      "</b><small>" +
      (prize ? Math.max(0, prize.cost - k.star_balance) + " more stars to go" : "") +
      '</small></div><button class="histbtn" data-hist="' +
      k.id +
      '">' +
      icon("history") +
      "History</button></div><div class=\"tiles\">" +
      tiles +
      "</div></div>"
    );
  }
  function renderHistory() {
    var k = memberById(state.histKid) || kids()[0];
    if (!k) return "";
    state.histKid = k.id;
    var events = (store.events || []).filter(function (e) {
      return e.member_id === k.id;
    });
    var weeks = [4, 3, 2, 1, 0].map(function (ago) {
      var start = addDays(startOfWeek(ymd()), -7 * ago);
      var end = addDays(start, 7);
      var sum = events
        .filter(function (e) {
          var d = ymd(new Date(e.created_at));
          return e.status === "approved" && e.kind !== "adjust" && e.points > 0 && d >= start && d < end;
        })
        .reduce(function (a, e) {
          return a + e.points;
        }, 0);
      return { start: start, sum: sum };
    });
    var max = Math.max.apply(
      null,
      weeks.map(function (w) {
        return w.sum;
      }).concat([1])
    );
    var bars = weeks
      .map(function (w, i) {
        return (
          '<div class="w' +
          (i === 4 ? " cur" : "") +
          '"><div class="v">' +
          w.sum +
          ' ★</div><div class="b" style="height:' +
          (w.sum / max) * 110 +
          'px"></div><div class="l">' +
          (i === 4 ? "This wk" : weekdayShort(w.start) + " " + w.start.slice(8)) +
          "</div></div>"
        );
      })
      .join("");
    var streak = 0;
    for (var i = 0; i < 30; i++) {
      var day = addDays(ymd(), -i);
      var any = (store.completions || []).some(function (c) {
        return c.member_id === k.id && c.for_date === day && c.status === "approved";
      });
      if (any) streak++;
      else if (i > 0) break;
    }
    var monthCount = (store.completions || []).filter(function (c) {
      return c.member_id === k.id && c.status === "approved" && c.for_date.slice(0, 7) === ymd().slice(0, 7);
    }).length;
    var sentBack = events.filter(function (e) {
      return e.status === "denied";
    }).length;
    var rows = events
      .slice(0, 40)
      .map(function (e) {
        var d = new Date(e.created_at);
        var st = e.kind === "adjust" ? "prize" : e.status === "approved" ? (e.kind === "prize" ? "prize" : "ok") : e.status === "waiting" ? "wait" : "no";
        var label =
          e.kind === "adjust"
            ? "Adjusted by " + (e.approved_by_name || "parent")
            : e.status === "waiting"
            ? "Waiting for OK"
            : e.status === "denied"
            ? "Sent back by " + (e.approved_by_name || "parent")
            : "Approved by " + (e.approved_by_name || "parent");
        return (
          '<div class="lrow"><div>' +
          longDate(ymd(d)).replace(/, \d{4}$/, "") +
          '</div><div class="muted">' +
          fmtTime(d) +
          "</div><div>" +
          esc(e.title) +
          '</div><div class="' +
          (e.points >= 0 ? "pts-pos" : "pts-neg") +
          '">' +
          (e.points >= 0 ? "+" : "−") +
          Math.abs(e.points) +
          ' ★</div><div><span class="st2 ' +
          st +
          '">' +
          esc(label) +
          "</span></div></div>"
        );
      })
      .join("");
    return (
      '<div class="hist ' +
      k.color_key +
      '"><div style="display:flex;flex-direction:column;gap:16px;min-height:0"><div class="card"><div class="chead"><h2>Weekly stars earned</h2></div><div class="seg" style="margin-bottom:6px">' +
      kids()
        .map(function (kid) {
          return (
            '<button class="' +
            (kid.id === k.id ? "on" : "") +
            '" data-histkid="' +
            kid.id +
            '">' +
            esc(kid.display_name) +
            "</button>"
          );
        })
        .join("") +
      '</div><div class="weeks">' +
      bars +
      '</div><div class="stat3"><div><b>' +
      streak +
      '</b><span>day streak</span></div><div><b>' +
      monthCount +
      '</b><span>chores this month</span></div><div><b>' +
      sentBack +
      '</b><span>sent back</span></div></div></div><div class="card" style="flex:1"><div class="chead"><h2>How approval works</h2></div><div style="display:flex;flex-direction:column;gap:12px;font-size:16px;font-weight:700;color:var(--ink2)"><div>1. A kid taps a chore when it’s done. It turns <b style="color:var(--warn)">“Waiting for parent OK”</b> and no stars are added yet.</div><div>2. A parent approves from their phone, or on the iPad with the parent PIN.</div><div>3. Stars are added, and every tap, approval and prize is saved here with the date and who approved it.</div></div></div></div><div class="card log"><div class="chead"><h2>' +
      esc(k.display_name) +
      '’s activity</h2><span class="sub">Balance ' +
      k.star_balance +
      ' ★</span></div><div class="logtbl"><div class="lrow hd"><div>Date</div><div>Time</div><div>Activity</div><div>Stars</div><div>Status</div></div>' +
      rows +
      "</div></div></div>"
    );
  }
  function renderChores() {
    var head =
      '<div class="pagehead"><div><h1>Chores & Stars</h1><div class="when">' +
      longDate(ymd()) +
      ' · chores reset each morning</div></div><div class="tools"><div class="seg"><button class="' +
      (state.choreView === "today" ? "on" : "") +
      '" data-choreview="today">Today</button><button class="' +
      (state.choreView === "history" ? "on" : "") +
      '" data-choreview="history">History</button></div></div></div>';
    if (state.choreView === "history") {
      document.getElementById("chores").innerHTML = head + renderHistory();
      return;
    }
    var pending = pendingApprovals();
    var appr = pending
      .map(function (a) {
        return (
          '<div class="appr ' +
          person(a.kid).cls +
          '">' +
          avatar(a.kid) +
          '<div class="tx"><b>' +
          esc(person(a.kid).name) +
          " · " +
          esc(a.what) +
          "</b><span>" +
          (a.s > 0 ? "+" : "−") +
          Math.abs(a.s) +
          " ★</span></div>" +
          '<button class="no" data-deny="' +
          a.type +
          ":" +
          a.id +
          '" aria-label="Not yet">' +
          icon("x") +
          "</button>" +
          '<button class="ok" data-approve="' +
          a.type +
          ":" +
          a.id +
          '" aria-label="Approve">' +
          icon("check") +
          "</button></div>"
        );
      })
      .join("");
    var prizes = store.prizes
      .map(function (p) {
        var whoCan = kids()
          .filter(function (k) {
            return k.star_balance >= p.cost;
          })
          .map(function (k) {
            return k.display_name;
          });
        return (
          '<button class="prize" data-prize="' +
          p.id +
          '"><span class="pe">' +
          p.emoji +
          '</span><span class="pn"><b>' +
          esc(p.name) +
          "</b><span>" +
          (whoCan.length ? whoCan.join(" & ") + " can afford it" : "Keep saving") +
          '</span></span><span class="pc">' +
          p.cost +
          " ★</span></button>"
        );
      })
      .join("");
    document.getElementById("chores").innerHTML =
      head +
      '<div class="choresgrid">' +
      kids()
        .map(kidCard)
        .join("") +
      '<div class="side"><div class="card approvals"><div class="chead" style="margin-bottom:4px"><h2>Waiting for parent OK</h2><span class="pill" style="background:var(--warn-soft);color:var(--warn)">' +
      pending.length +
      "</span></div>" +
      (appr || '<div class="muted" style="font-weight:700;margin-top:8px">Nothing to approve</div>') +
      '<div class="apprnote">' +
      icon("phone") +
      "<span>Approve here with the parent PIN, or from your phone. Stars are only added after a parent says OK.</span></div></div>" +
      '<div class="card prizes"><div class="chead" style="margin-bottom:4px"><h2>Prize Shop</h2><span class="sub">Tap to redeem</span></div>' +
      prizes +
      "</div></div></div>";
  }

  /* ---------- MEALS ---------- */
  function renderMeals() {
    var mon = state.mealWeek;
    var days = [0, 1, 2, 3, 4].map(function (i) {
      return addDays(mon, i);
    });
    var today = ymd();
    var t = '<div class="menutbl"><div></div>';
    days.forEach(function (iso) {
      t +=
        '<div class="dh' +
        (iso === today ? " today" : "") +
        '"><b>' +
        weekdayShort(iso) +
        "</b><span>" +
        iso.slice(5).replace("-", "/") +
        "</span></div>";
    });
    t += '<div class="rl"><span class="e">🥞</span>Breakfast</div>';
    days.forEach(function (iso) {
      var m = menuFor(iso) || {};
      t +=
        '<div class="mcell' +
        (iso === today ? " today" : "") +
        '"' +
        (demo || isParent() ? ' data-editmenu="' + iso + '"' : "") +
        "><b>" +
        esc(m.note && /no school/i.test(m.note) ? "No school" : m.breakfast || "—") +
        "</b><span>" +
        esc(m.note && !/no school/i.test(m.note) ? m.note : "") +
        "</span></div>";
    });
    t += '<div class="rl"><span class="e">🍽️</span>Lunch</div>';
    days.forEach(function (iso) {
      var m = menuFor(iso) || {};
      t +=
        '<div class="mcell' +
        (iso === today ? " today" : "") +
        '"' +
        (demo || isParent() ? ' data-editmenu="' + iso + '"' : "") +
        "><b>" +
        esc(m.note && /no school/i.test(m.note) ? "No school" : m.lunch || "—") +
        "</b><span>" +
        esc("") +
        "</span></div>";
    });
    t += "</div>";
    var dn = [0, 1, 2, 3, 4, 5, 6]
      .map(function (i) {
        var iso = addDays(mon, i);
        var d = (store.dinners || []).filter(function (x) {
          return x.dinner_date === iso;
        })[0] || { title: "Tap to plan", emoji: "🍽️", cook_member_id: "family" };
        var cook = d.cook_member_id || "family";
        return (
          '<button class="dcell' +
          (iso === today ? " today" : "") +
          '" data-dinner="' +
          iso +
          '"><div class="d">' +
          weekdayShort(iso) +
          " " +
          iso.slice(8) +
          '</div><div class="e">' +
          esc(d.emoji) +
          "</div><b>" +
          esc(d.title) +
          '</b><div class="ck">' +
          avatar(cook) +
          esc(person(cook).name) +
          (cook === "family" ? "" : " cooks") +
          "</div></button>"
        );
      })
      .join("");
    var cats = {};
    (store.grocery || []).forEach(function (g) {
      cats[g.category] = cats[g.category] || [];
      cats[g.category].push(g);
    });
    var left = (store.grocery || []).filter(function (g) {
      return !g.checked;
    }).length;
    var ghtml = Object.keys(cats)
      .map(function (cat) {
        return (
          '<div class="gcat">' +
          esc(cat) +
          "</div>" +
          cats[cat]
            .map(function (it) {
              return (
                '<div class="gi' +
                (it.checked ? " done" : "") +
                '" data-groc="' +
                it.id +
                '"><span class="cb">' +
                (it.checked ? icon("check") : "") +
                "</span>" +
                esc(it.name) +
                '<span class="by">' +
                avatar(it.added_by || "family") +
                "</span></div>"
              );
            })
            .join("")
        );
      })
      .join("");
    document.getElementById("meals").innerHTML =
      '<div class="pagehead"><div><h1>Meals & Lists</h1><div class="when">Week of ' +
      longDate(mon) +
      '</div></div><div class="tools"><button class="btn" data-week="-1">' +
      icon("left") +
      '</button><button class="btn" data-week="0">This week</button><button class="btn" data-week="1">' +
      icon("right") +
      '</button>' +
      (demo || isParent()
        ? '<button class="btn" data-editmenu="' + today + '">Edit day</button><button class="btn primary" data-addmenu="1">' + icon("plus") + "Paste month</button>"
        : "") +
      '</div></div>' +
      '<div class="mealsgrid" style="grid-template-rows:1.25fr 1fr"><div class="card menu"><div class="chead"><h2>🏫 Rideout Elementary menu</h2><span class="sub">Breakfast & lunch · Charlotte and Collin</span></div>' +
      t +
      schoolMonthHtml(mon) +
      '</div><div class="card dinner"><div class="chead"><h2>Family dinners</h2><span class="sub">Tap a day to change</span></div><div class="dgrid">' +
      dn +
      '</div></div><div class="card groc"><div class="chead"><h2>Grocery list</h2><span class="pill">' +
      left +
      ' to buy</span></div><div class="glist">' +
      ghtml +
      '</div><div class="addrow"><input class="fake" id="grocInput" placeholder="Add an item…" style="border:0;flex:1;height:50px;border-radius:15px;background:var(--inset);padding:0 16px;font-weight:700"><button class="add" data-grocadd="1">' +
      icon("plus") +
      "</button></div></div></div>";
  }

  /* ---------- TASKS ---------- */
  function taskMeta(t) {
    var cls = dueClass(t);
    var label = "No due date";
    if (t.due_at) {
      var d = new Date(t.due_at);
      label = (cls === "late" ? "Overdue · " : "Due ") + longDate(ymd(d)).replace(/^[A-Za-z]+, /, "");
    }
    return (
      '<div class="meta"><span class="' +
      cls +
      '">' +
      esc(label) +
      "</span>" +
      (t.tag ? '<span class="proj">' + esc(t.tag) + "</span>" : "") +
      "</div>"
    );
  }
  function renderTasks() {
    if (focusedField() && document.getElementById("tasks").contains(document.activeElement)) return;
    var people = store.members.slice().sort(function (a, b) {
      return a.sort_order - b.sort_order;
    });
    var open = store.tasks.filter(function (t) {
      return !t.done;
    });
    var late = open.filter(function (t) {
      return dueClass(t) === "late";
    }).length;
    var body;
    if (state.taskSort === "due") {
      var sorted = open.slice().sort(function (a, b) {
        return new Date(a.due_at || "2999-01-01") - new Date(b.due_at || "2999-01-01");
      });
      body =
        '<div class="card" style="flex:1;overflow:auto"><div class="tlist">' +
        sorted
          .map(function (t) {
            var p = t.assignee_id;
            return (
              '<div class="task ' +
              person(p).cls +
              '" data-edit="' +
              t.id +
              '"><button class="cb" data-done="' +
              t.id +
              '"></button><div class="tx"><b>' +
              esc(t.title) +
              "</b>" +
              taskMeta(t) +
              "</div>" +
              avatar(p) +
              "</div>"
            );
          })
          .join("") +
        "</div></div>";
    } else {
      body =
        '<div class="taskgrid">' +
        people
          .map(function (p) {
            var list = store.tasks.filter(function (t) {
              return t.assignee_id === p.id;
            });
            var openL = list.filter(function (t) {
              return !t.done;
            });
            var doneL = list.filter(function (t) {
              return t.done;
            });
            function item(t) {
              return (
                '<div class="task ' +
                p.color_key +
                (t.done ? " done" : "") +
                '" data-edit="' +
                t.id +
                '"><button class="cb" data-done="' +
                t.id +
                '">' +
                (t.done ? icon("check") : "") +
                '</button><div class="tx"><b>' +
                esc(t.title) +
                "</b>" +
                taskMeta(t) +
                "</div></div>"
              );
            }
            return (
              '<div class="card tcol ' +
              p.color_key +
              '"><div class="th">' +
              avatar(p.id) +
              "<div><b>" +
              esc(p.display_name) +
              "</b><span>" +
              openL.length +
              ' open</span></div><button class="add" data-newtask="' +
              p.id +
              '">' +
              icon("plus") +
              '</button></div><div class="tlist">' +
              openL.map(item).join("") +
              (doneL.length ? '<div class="donehead">Done recently</div>' + doneL.map(item).join("") : "") +
              "</div></div>"
            );
          })
          .join("") +
        "</div>";
    }
    document.getElementById("tasks").innerHTML =
      '<div class="pagehead"><div><h1>Family Tasks</h1><div class="when">' +
      open.length +
      " open · " +
      late +
      ' overdue</div></div><div class="tools"><div class="seg"><button class="' +
      (state.taskSort === "person" ? "on" : "") +
      '" data-tasksort="person">By person</button><button class="' +
      (state.taskSort === "due" ? "on" : "") +
      '" data-tasksort="due">By due date</button></div><button class="btn primary" data-newtask="">' +
      icon("plus") +
      "New task</button></div></div>" +
      body;
  }

  /* ---------- SETTINGS ---------- */
  function renderSettings() {
    var view = captureView();
    if (!demo && !isParent()) {
      document.getElementById("settings").innerHTML =
        '<div class="card"><h2>Settings</h2><p class="muted">Only a parent can change settings.</p></div>';
      return;
    }
    document.getElementById("settings").innerHTML =
      '<div class="pagehead"><div><h1>Settings</h1><div class="when">Parents only · chores, prizes, PIN, photo</div></div>' +
      (demo ? "" : '<button class="btn" data-signout="1">Sign out</button>') +
      '</div><div class="settingsgrid">' +
      '<div class="card"><div class="chead"><h2>Family</h2></div><div class="setlist">' +
      store.members
        .map(function (m) {
          return (
            '<div class="setrow"><span class="avatar ' +
            m.color_key +
            '">' +
            esc(m.initial) +
            '</span><input class="grow" data-memname="' +
            m.id +
            '" type="text" value="' +
            esc(m.display_name) +
            '"><input data-memcolor="' +
            m.id +
            '" type="color" value="' +
            esc(m.color_hex || "#3B7FC4") +
            '"><span class="muted">' +
            esc(m.role) +
            (m.is_kid && !m.user_id ? " · no login" : "") +
            "</span></div>"
          );
        })
        .join("") +
      '</div><label class="field"><span>Family iPad mode (PIN required to approve)</span><select id="kioskSel"><option value="1"' +
      (state.kiosk ? " selected" : "") +
      '>On — this is the kitchen iPad</option><option value="0"' +
      (!state.kiosk ? " selected" : "") +
      ">Off — this is a parent phone</option></select></label></div>" +
      '<div class="card"><div class="chead"><h2>Parent PIN</h2></div><p class="muted" style="font-weight:700">4 digits. Stored hashed. Used on the iPad to approve chores and prizes.</p><div class="field"><span>New PIN</span><input id="pinNew" type="password" inputmode="numeric" maxlength="4" placeholder="••••"></div><button class="btn primary" data-savepin="1">Save PIN</button></div>' +
      '<div class="card"><div class="chead"><h2>Chores</h2><button class="btn" data-addchore="1">Add</button></div><div class="setlist">' +
      store.chores
        .map(function (c) {
          return (
            '<div class="setrow"><span>' +
            c.emoji +
            '</span><input class="grow" data-chorename="' +
            c.id +
            '" value="' +
            esc(c.name) +
            '"><input data-chorepts="' +
            c.id +
            '" type="number" value="' +
            c.points +
            '" style="width:72px"></div>'
          );
        })
        .join("") +
      '</div><button class="btn primary" data-savechores="1" style="margin-top:12px">Save chores</button></div>' +
      '<div class="card"><div class="chead"><h2>Star balances</h2></div><p class="muted" style="font-weight:700">Set each kid’s current total, including stars carried over from v1. This is saved in history as a parent adjustment.</p><div class="setlist">' +
      kids()
        .map(function (k) {
          return (
            '<div class="setrow"><span class="avatar ' +
            k.color_key +
            '">' +
            esc(k.initial) +
            "</span><b class=\"grow\">" +
            esc(k.display_name) +
            '</b><input data-starbal="' +
            k.id +
            '" type="number" min="0" value="' +
            k.star_balance +
            '" style="width:88px"><button class="btn" data-savestars="' +
            k.id +
            '">Save</button></div>'
          );
        })
        .join("") +
      '</div></div>' +
      '<div class="card"><div class="chead"><h2>Prizes</h2></div><div class="setlist">' +
      store.prizes
        .map(function (p) {
          return (
            '<div class="setrow"><span>' +
            p.emoji +
            '</span><input class="grow" data-prizename="' +
            p.id +
            '" value="' +
            esc(p.name) +
            '"><input data-prizecost="' +
            p.id +
            '" type="number" value="' +
            p.cost +
            '" style="width:72px"></div>'
          );
        })
        .join("") +
      '</div><div class="chead" style="margin-top:16px"><h2>Savings goals</h2></div>' +
      kids()
        .map(function (k) {
          return (
            '<label class="field"><span>' +
            esc(k.display_name) +
            '</span><select data-goal="' +
            k.id +
            '">' +
            store.prizes
              .map(function (p) {
                return (
                  '<option value="' +
                  p.id +
                  '"' +
                  (k.savings_prize_id === p.id ? " selected" : "") +
                  ">" +
                  esc(p.name) +
                  "</option>"
                );
              })
              .join("") +
            "</select></label>"
          );
        })
        .join("") +
      '<button class="btn primary" data-saveprizes="1">Save prizes & goals</button></div>' +
      '<div class="card"><div class="chead"><h2>Google calendars</h2></div><p class="muted" style="font-weight:700">Paste each secret iCal address. Only parents can see these links. The hub reads them; it cannot change Google Calendar.</p><div class="setlist" id="feedList">' +
      (store.calendarFeeds || [])
        .map(function (f) {
          return (
            '<div class="feedrow"><input data-feedlabel="' +
            f.id +
            '" value="' +
            esc(f.label) +
            '" placeholder="Label"><select data-feedperson="' +
            f.id +
            '">' +
            filterKeys()
              .map(function (k) {
                return '<option value="' + k + '"' + (f.person_key === k ? " selected" : "") + ">" + esc(personByKey(k).name) + "</option>";
              })
              .join("") +
            '</select><input class="grow" data-feedurl="' +
            f.id +
            '" value="' +
            esc(f.ics_url || "") +
            '" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"><button class="btn" data-delfeed="' +
            f.id +
            '">Remove</button></div>'
          );
        })
        .join("") +
      '</div><div class="tools" style="margin-top:10px"><button class="btn" data-addfeed="1">Add calendar</button><button class="btn primary" data-savefeeds="1">Save calendars</button></div></div>' +
      '<div class="card"><div class="chead"><h2>Write hub events to Google</h2></div><p class="muted" style="font-weight:700">' +
      (store.googleStatus && store.googleStatus.connected
        ? "Connected. Hub events write to " + esc(store.googleStatus.calendar_summary || "the chosen calendar") + "."
        : "Not connected. A parent connects Google once.") +
      '</p><div class="tools" style="margin-top:10px"><button class="btn primary" data-googleconnect="1">Connect Google</button><button class="btn" data-googlecals="1">Choose calendar</button><button class="btn" data-googleretry="1">Retry unsynced</button></div></div>' +
      '<div class="card"><div class="chead"><h2>Family photo</h2></div><p class="muted" style="font-weight:700">Stored in the family backend, not in this browser.</p><input id="photoFile" type="file" accept="image/*"><div class="photo-card" style="margin-top:12px;height:160px">' +
      (store.photoUrl ? '<img src="' + esc(store.photoUrl) + '" alt="">' : '<div class="photo-ph">No photo yet</div>') +
      "</div></div>" +
      '<div class="card"><div class="chead"><h2>Countdowns</h2><span class="sub">Soonest shows first on Today</span></div><div class="setlist">' +
      ((store.countdowns || []).length
        ? (store.countdowns || [])
            .slice()
            .sort(function (a, b) { return countdownInstant(a) - countdownInstant(b); })
            .map(function (c) {
              return (
                '<div class="cdrow"><span class="cdemo">' +
                esc(c.emoji || "🎉") +
                "</span><div><b>" +
                esc(c.title) +
                "</b><span>" +
                esc(longDate(c.target_date) + (c.target_time ? " · " + String(c.target_time).slice(0, 5) : "")) +
                '</span></div><button class="btn" data-editcd="' +
                c.id +
                '">Edit</button><button class="btn" data-delcd="' +
                c.id +
                '">Delete</button></div>'
              );
            })
            .join("")
        : '<div class="muted" style="font-weight:700">No countdowns yet.</div>') +
      '</div><div class="tools" style="margin-top:10px"><button class="btn primary" data-addcd="1">Add countdown</button></div></div>' +
      hubManageHtml() +
      "</div>";
    restoreView(view);
  }

  /* ---------- screensaver ---------- */
  function renderSaver() {
    var p = nyParts(new Date());
    var tom = menuFor(addDays(ymd(), 1));
    document.getElementById("saver").innerHTML =
      '<div class="slide on"><svg viewBox="0 0 1366 1024" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4E5E9C"/><stop offset=".45" stop-color="#C97B8E"/><stop offset=".75" stop-color="#F4A46A"/><stop offset="1" stop-color="#F8C98A"/></linearGradient></defs><rect width="1366" height="1024" fill="url(#sky1)"/><circle cx="860" cy="600" r="92" fill="#FFE3A1"/><rect y="640" width="1366" height="384" fill="#6E5A86"/></svg></div>' +
      '<div class="shade"></div>' +
      '<div class="tr">' +
      (weather.temp == null ? "" : weather.temp + "° · ") +
      esc(weather.label) +
      "</div>" +
      '<div class="ov"><div class="c" id="saverClock">' +
      p.hour +
      ":" +
      p.minute +
      "<small>" +
      p.dayPeriod +
      '</small></div><div class="d">' +
      p.weekday +
      ", " +
      p.month +
      " " +
      p.day +
      "</div>" +
      (tom ? '<div class="n">🥞 Tomorrow breakfast: ' + esc(tom.breakfast || tom.note || "") + "</div>" : "") +
      '</div><div class="hint">Tap anywhere to wake</div>';
  }
  function showSaver(on) {
    state.saver = on;
    document.getElementById("saver").classList.toggle("on", on);
    if (on) renderSaver();
  }
  function bumpIdle() {
    clearTimeout(state.idleTimer);
    if (state.saver) return;
    state.idleTimer = setTimeout(function () {
      showSaver(true);
    }, IDLE_MS);
  }

  /* ---------- clock on the minute ---------- */
  function tickClock() {
    var p = nyParts(new Date());
    var face = document.getElementById("clockFace");
    if (face) face.innerHTML = p.hour + ":" + p.minute + "<small>" + p.dayPeriod + "</small>";
    var sc = document.getElementById("saverClock");
    if (sc) sc.innerHTML = p.hour + ":" + p.minute + "<small>" + p.dayPeriod + "</small>";
    if (state.screen === "today" && !focusedField() && !modalOpen()) renderToday();
  }
  function scheduleClock() {
    tickClock();
    var now = new Date();
    var ms = (60 - now.getSeconds()) * 1000 - now.getMilliseconds();
    setTimeout(scheduleClock, Math.max(250, ms));
  }

  function renderScreen(s) {
    if (s === "today") renderToday();
    if (s === "calendar") renderCalendar();
    if (s === "chores") renderChores();
    if (s === "meals") renderMeals();
    if (s === "tasks") renderTasks();
    if (s === "settings") renderSettings();
  }
  function renderAll() {
    if (modalOpen()) return;
    var view = captureView();
    renderNav();
    renderToday();
    renderCalendar();
    renderChores();
    renderMeals();
    renderTasks();
    renderSettings();
    if (state.saver) renderSaver();
    restoreView(view);
  }

  /* ---------- PIN / approvals ---------- */
  function pinModal(title, sub, action) {
    state.pinBuf = "";
    state.pinAction = action;
    openModal(
      "<h3>" +
        esc(title) +
        "</h3><p>" +
        esc(sub) +
        '</p><div class="pin"><i></i><i></i><i></i><i></i></div><div class="pad">' +
        [1, 2, 3, 4, 5, 6, 7, 8, 9]
          .map(function (n) {
            return '<button data-pin="' + n + '">' + n + "</button>";
          })
          .join("") +
        '<button data-pin="bk" style="font-size:18px">⌫</button><button data-pin="0">0</button><button data-pinok="1" style="font-size:18px;background:var(--good);color:#fff">OK</button></div>'
    );
  }
  function paintPin() {
    var dots = document.querySelectorAll(".pin i");
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle("f", i < state.pinBuf.length);
  }
  function runReview(action, pin) {
    var parts = action.split(":");
    var kind = parts[0];
    var id = parts[1];
    var approve = parts[2] === "1";
    var job;
    if (kind === "chore") job = api().reviewChore(id, approve, pin);
    else job = api().reviewPrize(id, approve, pin);
    return Promise.resolve(job).then(function () {
      toast(approve ? "Approved ✓" : "Sent back");
      closeModal();
      return refresh();
    });
  }
  function askApprove(action) {
    if (!needsPin() && isParent()) {
      runReview(action, null).catch(function (e) {
        toast(e.message || "Could not approve");
      });
      return;
    }
    pinModal("Parent approval", "Enter the 4-digit parent PIN", action);
  }

  function redeemModal() {
    var p = prizeById(state.redeem.prizeId);
    if (!p) return;
    openModal(
      '<div class="pe">' +
        p.emoji +
        "</div><h3>Redeem " +
        esc(p.name) +
        "?</h3><p>Costs " +
        p.cost +
        ' ★ · Who is redeeming?</p><div class="pick">' +
        kids()
          .map(function (k) {
            var can = k.star_balance >= p.cost;
            return (
              '<button class="' +
              k.color_key +
              (state.redeem.kidId === k.id ? " sel" : "") +
              '" data-redeemkid="' +
              k.id +
              '" ' +
              (can ? "" : 'disabled style="opacity:.45"') +
              ">" +
              avatar(k.id) +
              "<span><b>" +
              esc(k.display_name) +
              "</b>" +
              k.star_balance +
              " ★ " +
              (can ? "· " + (k.star_balance - p.cost) + " ★ left" : "· not enough yet") +
              "</span></button>"
            );
          })
          .join("") +
        '</div><div class="mbtns"><button data-close="1">Cancel</button><button class="go" data-redeemnext="1">Ask a parent</button></div>'
    );
  }

  function taskModal(task, assignee) {
    task = task || { id: "", title: "", assignee_id: assignee || (store.members[0] && store.members[0].id), due_at: "", tag: "", notes: "" };
    var dueVal = task.due_at ? task.due_at.slice(0, 16) : "";
    openModal(
      "<h3>" +
        (task.id ? "Edit task" : "New task") +
        '</h3><label class="field"><span>Task</span><textarea id="taskTitle">' +
        esc(task.title) +
        '</textarea></label><label class="field"><span>Who</span><select id="taskWho">' +
        store.members
          .map(function (m) {
            return (
              '<option value="' +
              m.id +
              '"' +
              (task.assignee_id === m.id ? " selected" : "") +
              ">" +
              esc(m.display_name) +
              "</option>"
            );
          })
          .join("") +
        '</select></label><label class="field"><span>Due</span><input id="taskDue" type="datetime-local" value="' +
        esc(dueVal) +
        '"></label><label class="field"><span>Tag</span><input id="taskTag" value="' +
        esc(task.tag || "") +
        '"></label><div class="mbtns"><button data-close="1">Cancel</button>' +
        (task.id ? '<button data-deltask="' + task.id + '">Delete</button>' : "") +
        '<button class="go" data-savetask="' +
        (task.id || "") +
        '">Save</button></div>',
      true
    );
    setTimeout(function () {
      var el = document.getElementById("taskTitle");
      if (el) el.focus();
    }, 50);
  }

  function dinnerModal(iso) {
    var d = (store.dinners || []).filter(function (x) {
      return x.dinner_date === iso;
    })[0] || { title: "", emoji: "🍽️", cook_member_id: "sarah" };
    openModal(
      "<h3>Dinner · " +
        longDate(iso) +
        '</h3><label class="field"><span>Meal</span><input id="dinTitle" value="' +
        esc(d.title) +
        '"></label><label class="field"><span>Emoji</span><input id="dinEmoji" value="' +
        esc(d.emoji) +
        '"></label><label class="field"><span>Cook</span><select id="dinCook">' +
        store.members
          .concat([{ id: "family", display_name: "Family" }])
          .map(function (m) {
            return (
              '<option value="' +
              m.id +
              '"' +
              ((d.cook_member_id || "family") === m.id ? " selected" : "") +
              ">" +
              esc(m.display_name) +
              "</option>"
            );
          })
          .join("") +
        '</select></label><div class="mbtns"><button data-close="1">Cancel</button><button class="go" data-savedinner="' +
        iso +
        '">Save</button></div>'
    );
  }

  function schoolMonthHtml(mon) {
    var start = mon.slice(0, 7) + "-01";
    var rows = (store.menus || []).filter(function (m) {
      return String(m.menu_date || "").slice(0, 7) === start.slice(0, 7);
    }).sort(function (a, b) {
      return String(a.menu_date).localeCompare(String(b.menu_date));
    });
    if (!rows.length) return '<div class="monthmenu muted">No school menu saved for this month yet.</div>';
    return (
      '<div class="monthmenu"><div class="chead"><h2>This month</h2></div>' +
      rows.map(function (m) {
        return (
          '<button class="menuline" data-editmenu="' + esc(m.menu_date) + '"><b>' +
          esc(weekdayShort(m.menu_date) + " " + m.menu_date.slice(5).replace("-", "/")) +
          "</b><span>" +
          esc(m.note && /no school/i.test(m.note) ? m.note : (m.breakfast || "—") + " · " + (m.lunch || "—")) +
          "</span></button>"
        );
      }).join("") +
      "</div>"
    );
  }

  function parseMenuDate(text, yearHint) {
    var raw = String(text || "").trim();
    var iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return iso[1] + "-" + iso[2] + "-" + iso[3];
    var slash = raw.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
    if (slash) {
      var year = slash[3] ? (slash[3].length === 2 ? "20" + slash[3] : slash[3]) : String(yearHint);
      return year + "-" + String(slash[1]).padStart(2, "0") + "-" + String(slash[2]).padStart(2, "0");
    }
    var months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    var named = raw.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:,?\s*(\d{4}))?$/);
    if (named && months[named[1].slice(0, 3).toLowerCase()]) {
      var y = named[3] || String(yearHint);
      return y + "-" + String(months[named[1].slice(0, 3).toLowerCase()]).padStart(2, "0") + "-" + String(named[2]).padStart(2, "0");
    }
    return "";
  }

  function parseMenuPaste(text) {
    var yearHint = Number((state.mealWeek || ymd()).slice(0, 4));
    var rows = [];
    String(text || "").split(/\n+/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var dateText = "";
      var rest = line;
      var split = line.match(/^(.+?)\s*[:\-–]\s*(.+)$/);
      if (split) {
        dateText = split[1];
        rest = split[2];
      }
      var date = parseMenuDate(dateText, yearHint);
      if (!date) return;
      if (!/\d{4}/.test(dateText) && date < addDays(state.mealWeek || ymd(), -60)) {
        date = String(Number(date.slice(0, 4)) + 1) + date.slice(4);
      }
      if (/no school/i.test(rest)) {
        rows.push({ menu_date: date, breakfast: "", lunch: "", note: "No school" });
        return;
      }
      var breakfast = "";
      var lunch = "";
      var bl = rest.match(/B:\s*(.+?)\s+L:\s*(.+)$/i);
      if (bl) {
        breakfast = bl[1].trim();
        lunch = bl[2].trim();
      } else if (rest.indexOf("|") >= 0) {
        var bits = rest.split("|");
        breakfast = (bits[0] || "").replace(/^breakfast\s*/i, "").trim();
        lunch = (bits[1] || "").replace(/^lunch\s*/i, "").trim();
      } else {
        breakfast = rest;
      }
      rows.push({ menu_date: date, breakfast: breakfast, lunch: lunch, note: "" });
    });
    return rows;
  }

  function menuPreviewHtml(rows) {
    if (!rows.length) return '<p class="muted">No days recognized yet.</p>';
    return (
      '<table class="menupreview"><tr><th>Date</th><th>Breakfast</th><th>Lunch</th><th>Note</th></tr>' +
      rows.map(function (r) {
        return "<tr><td>" + esc(r.menu_date) + "</td><td>" + esc(r.breakfast) + "</td><td>" + esc(r.lunch) + "</td><td>" + esc(r.note) + "</td></tr>";
      }).join("") +
      "</table>"
    );
  }

  function menuModal() {
    state.menuPreview = [];
    openModal(
      "<h3>Paste school menu</h3><p>One day per line, like <b>Jan 5: Pancakes | Chicken tenders</b> or <b>1/5 - B: Pancakes L: Pizza</b>.</p>" +
        '<textarea class="pastebox" id="menuPaste" placeholder="Jan 5: Pancakes | Chicken tenders"></textarea>' +
        '<div id="menuPreview"></div>' +
        '<div class="mbtns"><button data-close="1">Cancel</button><button data-previewmenu="1">Preview</button><button class="go" data-savemenu="1">Save menu</button></div>',
      true
    );
  }

  function editMenuModal(iso) {
    var m = menuFor(iso) || { menu_date: iso, breakfast: "", lunch: "", note: "" };
    var closed = /no school/i.test(m.note || "");
    openModal(
      "<h3>Edit " + esc(longDate(iso)) + "</h3>" +
        '<label class="field"><span>Breakfast</span><input id="menuBreakfast" value="' + esc(m.breakfast || "") + '"></label>' +
        '<label class="field"><span>Lunch</span><input id="menuLunch" value="' + esc(m.lunch || "") + '"></label>' +
        '<label class="field"><span>Note</span><input id="menuNote" value="' + esc(closed ? "" : m.note || "") + '"></label>' +
        '<label class="field"><span>No school</span><select id="menuClosed"><option value="0"' + (!closed ? " selected" : "") + ">School day</option><option value=\"1\"" + (closed ? " selected" : "") + ">No school</option></select></label>" +
        '<div class="mbtns"><button data-close="1">Cancel</button><button class="go" data-savemenuday="' + esc(iso) + '">Save day</button></div>',
      true
    );
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (ev) {
    bumpIdle();
    if (ev.target.id === "overlay") {
      closeModal();
      return;
    }
    if (ev.target.id === "dayBack") {
      closeDayPanel();
      return;
    }
    var t = ev.target.closest("button, .gi, .task, .saver, .dcell, .more, .mcell, [data-editmenu], [data-hubevent], [data-feedevent], [data-daypanel], [data-hourpanel], .col, .hl, .allday");
    if (!t) return;
    if (t.tagName === "BUTTON") ev.preventDefault();
    if (t.classList.contains("saver") || t.id === "saver") {
      showSaver(false);
      bumpIdle();
      return;
    }
    if (t.dataset.go) {
      go(t.dataset.go);
      return;
    }
    if (t.id === "nightBtn") {
      state.night = !state.night;
      document.body.classList.toggle("night", state.night);
      localStorage.setItem("familyhub.night", state.night ? "1" : "0");
      renderNav();
      return;
    }
    if (t.id === "saverBtn") {
      showSaver(true);
      return;
    }
    if (t.dataset.close) {
      closeModal();
      return;
    }
    if (t.dataset.choreview) {
      state.choreView = t.dataset.choreview;
      renderChores();
      return;
    }
    if (t.dataset.hist) {
      state.choreView = "history";
      state.histKid = t.dataset.hist;
      renderChores();
      return;
    }
    if (t.dataset.histkid) {
      state.histKid = t.dataset.histkid;
      renderChores();
      return;
    }
    if (t.dataset.chore) {
      var parts = t.dataset.chore.split("|");
      api()
        .requestChore(parts[1], parts[0])
        .then(function (res) {
          if (res === "wait") toast("Already waiting for a parent OK");
          else if (res === "done") toast("Already approved today");
          else toast(person(parts[0]).name + ": sent to a parent for OK");
          return refresh();
        })
        .catch(function (e) {
          toast(e.message || "Could not save chore");
        });
      return;
    }
    if (t.dataset.approve) {
      askApprove(t.dataset.approve + ":1");
      return;
    }
    if (t.dataset.deny) {
      askApprove(t.dataset.deny + ":0");
      return;
    }
    if (t.dataset.pin) {
      if (t.dataset.pin === "bk") state.pinBuf = state.pinBuf.slice(0, -1);
      else if (state.pinBuf.length < 4) state.pinBuf += t.dataset.pin;
      paintPin();
      return;
    }
    if (t.dataset.pinok) {
      var pin = state.pinBuf;
      api()
        .checkPin(pin)
        .then(function (ok) {
          if (!ok) {
            toast("Wrong PIN");
            state.pinBuf = "";
            paintPin();
            return;
          }
          return runReview(state.pinAction, pin);
        })
        .catch(function (e) {
          toast(e.message || "Could not approve");
        });
      return;
    }
    if (t.dataset.prize) {
      state.redeem.prizeId = t.dataset.prize;
      state.redeem.kidId = kids()[0] && kids()[0].id;
      redeemModal();
      return;
    }
    if (t.dataset.redeemkid) {
      state.redeem.kidId = t.dataset.redeemkid;
      redeemModal();
      return;
    }
    if (t.dataset.redeemnext) {
      api()
        .requestPrize(state.redeem.prizeId, state.redeem.kidId)
        .then(function () {
          toast("Prize request sent for parent OK");
          closeModal();
          return refresh();
        })
        .catch(function (e) {
          toast(e.message || "Could not redeem");
        });
      return;
    }
    if (t.dataset.week) {
      if (t.dataset.week === "0") state.mealWeek = startOfWeek(ymd());
      else state.mealWeek = addDays(state.mealWeek, 7 * parseInt(t.dataset.week, 10));
      renderMeals();
      return;
    }
    if (t.dataset.addmenu) {
      if (!demo && !isParent()) {
        toast("A parent enters the school menu");
        return;
      }
      menuModal();
      return;
    }
    if (t.dataset.editmenu) {
      if (!demo && !isParent()) return;
      editMenuModal(t.dataset.editmenu);
      return;
    }
    if (t.dataset.previewmenu) {
      state.menuPreview = parseMenuPaste(document.getElementById("menuPaste").value || "");
      var preview = document.getElementById("menuPreview");
      if (preview) preview.innerHTML = menuPreviewHtml(state.menuPreview);
      return;
    }
    if (t.dataset.savemenuday) {
      var closed = document.getElementById("menuClosed").value === "1";
      var dayRow = {
        menu_date: t.dataset.savemenuday,
        breakfast: closed ? "" : document.getElementById("menuBreakfast").value.trim(),
        lunch: closed ? "" : document.getElementById("menuLunch").value.trim(),
        note: closed ? "No school" : document.getElementById("menuNote").value.trim()
      };
      api().saveMenus([dayRow]).then(function () {
        toast("School day saved");
        closeModal();
        return refresh();
      }).catch(function (e) {
        toast(e.message || "Could not save the school day. Run 011_school_menu.sql first.");
      });
      return;
    }
    if (t.dataset.savemenu) {
      var rows = state.menuPreview && state.menuPreview.length
        ? state.menuPreview
        : parseMenuPaste(document.getElementById("menuPaste").value || "");
      if (!rows.length) { toast("No school days recognized"); return; }
      api()
        .saveMenus(rows)
        .then(function () {
          toast("Saved " + rows.length + " school days");
          closeModal();
          return refresh();
        })
        .catch(function (e) {
          toast(e.message || "Could not save the menu. Run 011_school_menu.sql first.");
        });
      return;
    }
    if (t.dataset.dinner) {
      dinnerModal(t.dataset.dinner);
      return;
    }
    if (t.dataset.savedinner) {
      api()
        .saveDinner({
          dinner_date: t.dataset.savedinner,
          title: document.getElementById("dinTitle").value,
          emoji: document.getElementById("dinEmoji").value,
          cook_member_id: document.getElementById("dinCook").value
        })
        .then(function () {
          closeModal();
          return refresh();
        });
      return;
    }
    if (t.dataset.groc) {
      var item = store.grocery.filter(function (g) {
        return g.id === t.dataset.groc;
      })[0];
      if (!item) return;
      item.checked = !item.checked;
      api()
        .saveGrocery(item)
        .then(refresh);
      return;
    }
    if (t.dataset.grocadd) {
      var inp = document.getElementById("grocInput");
      var name = (inp && inp.value.trim()) || "";
      if (!name) return;
      api()
        .saveGrocery({ id: uid(), name: name, category: "Other", checked: false, added_by: store.me.id })
        .then(refresh);
      return;
    }
    if (t.dataset.tasksort) {
      state.taskSort = t.dataset.tasksort;
      renderTasks();
      return;
    }
    if (t.dataset.newtask !== undefined) {
      taskModal(null, t.dataset.newtask);
      return;
    }
    if (t.dataset.done) {
      ev.stopPropagation();
      var task = store.tasks.filter(function (x) {
        return x.id === t.dataset.done;
      })[0];
      if (!task) return;
      task.done = !task.done;
      task.done_at = task.done ? new Date().toISOString() : null;
      api()
        .saveTask(task)
        .then(refresh);
      return;
    }
    if (t.dataset.edit) {
      var et = store.tasks.filter(function (x) {
        return x.id === t.dataset.edit;
      })[0];
      if (et) taskModal(et);
      return;
    }
    if (t.dataset.savetask !== undefined) {
      var id = t.dataset.savetask;
      var payload = {
        id: id || uid(),
        title: document.getElementById("taskTitle").value.trim(),
        assignee_id: document.getElementById("taskWho").value,
        due_at: document.getElementById("taskDue").value
          ? nyWall(document.getElementById("taskDue").value.slice(0, 10), document.getElementById("taskDue").value.slice(11, 16))
          : null,
        tag: document.getElementById("taskTag").value.trim(),
        done: false
      };
      if (id) {
        var old = store.tasks.filter(function (x) {
          return x.id === id;
        })[0];
        if (old) payload.done = old.done;
      }
      api()
        .saveTask(payload)
        .then(function () {
          closeModal();
          return refresh();
        });
      return;
    }
    if (t.dataset.deltask) {
      api()
        .deleteTask(t.dataset.deltask)
        .then(function () {
          closeModal();
          return refresh();
        });
      return;
    }
    if (t.dataset.savestars) {
      var kidId = t.dataset.savestars;
      var balEl = document.querySelector('[data-starbal="' + kidId + '"]');
      var nextBal = balEl ? parseInt(balEl.value, 10) : NaN;
      if (isNaN(nextBal) || nextBal < 0) {
        toast("Enter a star total of 0 or more");
        return;
      }
      api()
        .adjustStars(kidId, nextBal)
        .then(function () {
          toast("Star balance saved");
          return refresh();
        })
        .catch(function (e) {
          toast(e.message || "Could not save stars. Run 004_star_adjust.sql if this is the live backend.");
        });
      return;
    }
    if (t.dataset.addevent) {
      if (!demo && !isParent()) { toast("Only a parent can add events"); return; }
      openHubForm({
        id: "",
        title: "",
        notes: "",
        assignee: "family",
        all_day: false,
        repeat_rule: "",
        start_date: ymd(),
        end_date: ymd(),
        starts_at: nyWall(ymd(), "16:00"),
        ends_at: nyWall(ymd(), "17:00"),
        sync_status: "pending"
      }, "add");
      return;
    }
    if (t.dataset.daypanel && !t.dataset.hubevent && !t.dataset.feedevent) {
      openDayPanel(t.dataset.daypanel, t.dataset.hourpanel || null);
      return;
    }
    if (t.classList.contains("hl") || t.classList.contains("col")) {
      var col = t.classList.contains("col") ? t : t.closest(".col");
      if (!col) return;
      var day = col.getAttribute("data-day");
      var hour = t.classList.contains("hl") ? Number(t.getAttribute("data-hour")) : hourFromPoint(col, ev.clientY);
      if (dayPanelEvents(day, hour).length) openDayPanel(day, hour);
      else openAddAt(day, hour);
      return;
    }
    if (t.dataset.hubevent || t.dataset.feedevent) {
      var tapped = calendarEventFromTap(t);
      if (!tapped) return;
      if (state.dayPanel && dayPanelOpen() && t.closest("#dayPanel")) {
        state.dayPanel.focusId = tapped.id;
        state.dayPanel.mode = "view";
        renderDayPanel(true);
        return;
      }
      openEventInPanel(tapped);
      return;
    }
    if (t.dataset.saveevent !== undefined) {
      var payload = readHubForm(t.dataset.saveevent);
      if (!payload.title) { toast("Add a title"); return; }
      var editing = !!payload.id;
      var saveJob;
      closeModal();
      if (state.dayPanel) {
        state.dayPanel.mode = "view";
        state.dayPanel.draft = null;
      }
      if (demo) {
        payload.sync_status = "synced";
        applyHubLocal(payload);
        saveJob = Promise.resolve();
      } else {
        var row = {
          household_id: store.household.id,
          title: payload.title,
          notes: payload.notes,
          assignee: payload.assignee,
          all_day: payload.all_day,
          repeat_rule: payload.repeat_rule,
          start_date: payload.start_date,
          end_date: payload.end_date,
          starts_at: payload.starts_at,
          ends_at: payload.ends_at,
          sync_status: "pending",
          updated_at: new Date().toISOString()
        };
        if (!editing) payload.id = (crypto.randomUUID && crypto.randomUUID()) || uid();
        applyHubLocal(Object.assign({}, payload, { sync_status: "pending" }));
        saveJob = (editing
          ? sb.from("hub_events").update(row).eq("id", payload.id).select("id").single()
          : sb.from("hub_events").insert(Object.assign({ id: payload.id }, row)).select("id").single()
        ).then(function (saved) {
          if (saved.error) throw saved.error;
          if (saved.data.id !== payload.id) throw new Error("Save did not keep the same event");
          return syncHubEvent(saved.data.id, false, editing);
        });
      }
      saveJob.then(function () {
        toast("Event saved");
        if (state.dayPanel) {
          var savedDate = payload.all_day ? payload.start_date : ymd(new Date(payload.starts_at));
          state.dayPanel.date = savedDate;
          state.dayPanel.hour = null;
          state.dayPanel.mode = "view";
          state.dayPanel.focusId = payload.id ? "hub:" + payload.id + ":" + savedDate : state.dayPanel.focusId;
        }
        return refresh().then(function () {
          return loadCalendar(true);
        }).then(function () {
          paintCalendarScreens();
        });
      }).catch(function (e) {
        toast(e.message || "Could not save event");
        return refresh();
      });
      return;
    }
    if (t.dataset.delevent) {
      var delId = t.dataset.delevent;
      var delEv = (store.hubEvents || []).filter(function (e) { return e.id === delId; })[0] || {};
      closeModal();
      if (state.dayPanel) {
        state.dayPanel.mode = "view";
        state.dayPanel.focusId = null;
        state.dayPanel.draft = null;
      }
      removeHubLocal(delId);
      var delJob = demo ? Promise.resolve() : syncHubEvent(delId, true, false, delEv.google_event_id, delEv.google_calendar_id);
      delJob.then(function () {
        return refresh().then(function () { return loadCalendar(true); }).then(function () { paintCalendarScreens(); });
      }).catch(function (e) {
        toast(e.message || "Could not delete the Google event. The hub event was kept.");
        return refresh();
      });
      return;
    }
    if (t.dataset.retryevent || t.dataset.googleretry) {
      var retryId = t.dataset.retryevent || null;
      (demo ? Promise.resolve() : sb.functions.invoke("family-events-sync", { body: { action: "sync", event_id: retryId } }).then(function (res) {
        if (res.error) throw res.error;
        if (res.data && res.data.error) throw new Error(res.data.error);
        var failed = ((res.data && res.data.results) || []).filter(function (r) { return r && r.ok === false; })[0];
        if (failed) throw new Error(failed.error || "Retry failed");
      }))
        .then(function () { toast("Sync retried"); closeModal(); return refresh(); })
        .catch(function (e) { toast(e.message || "Retry failed"); });
      return;
    }
    if (t.dataset.googleconnect) {
      if (demo) { toast("Demo mode does not connect to Google"); return; }
      sb.functions.invoke("family-events-sync", { body: { action: "oauth-start", return_to: location.origin + location.pathname } })
        .then(function (res) {
          if (res.error || !res.data || !res.data.url) throw new Error((res.data && res.data.error) || "Could not start Google connect");
          location.href = res.data.url;
        })
        .catch(function (e) { toast(e.message || "Could not connect Google"); });
      return;
    }
    if (t.dataset.googlecals) {
      if (demo) { toast("Demo mode uses the Family calendar"); return; }
      sb.functions.invoke("family-events-sync", { body: { action: "list-calendars" } }).then(function (res) {
        if (res.error || !res.data || res.data.error) throw new Error((res.data && res.data.error) || "Could not list calendars");
        openModal(
          "<h3>Write hub events to</h3><label class=\"field\"><span>Google calendar</span><select id=\"googleCalPick\">" +
            (res.data.calendars || []).map(function (c) {
              return '<option value="' + esc(c.id) + '"' + (c.id === res.data.calendar_id ? " selected" : "") + ">" + esc(c.summary) + "</option>";
            }).join("") +
            '</select></label><div class="mbtns"><button data-close="1">Cancel</button><button class="go" data-savecal="1">Save</button></div>'
        );
      }).catch(function (e) { toast(e.message || "Connect Google first"); });
      return;
    }
    if (t.dataset.savecal) {
      var sel = document.getElementById("googleCalPick");
      sb.functions.invoke("family-events-sync", { body: { action: "set-calendar", calendar_id: sel.value, calendar_summary: sel.options[sel.selectedIndex].text } })
        .then(function () { closeModal(); toast("Calendar saved"); return refresh(); });
      return;
    }
    if (t.dataset.calview) {
      state.calView = t.dataset.calview;
      renderCalendar();
      return;
    }
    if (t.dataset.calnav) {
      var nav = parseInt(t.dataset.calnav, 10);
      if (nav === 0) {
        state.calWeek = startOfWeek(ymd());
        state.calMonth = ymd().slice(0, 7);
      } else if (state.calView === "week") {
        state.calWeek = addDays(state.calWeek, 7 * nav);
      } else {
        var parts = state.calMonth.split("-");
        var dt = new Date(Date.UTC(+parts[0], +parts[1] - 1 + nav, 1));
        state.calMonth = dt.toISOString().slice(0, 7);
      }
      renderCalendar();
      return;
    }
    if (t.dataset.filter) {
      var fk = t.dataset.filter;
      state.filters[fk] = state.filters[fk] === false;
      renderCalendar();
      return;
    }
    if (t.dataset.closeday) {
      closeDayPanel();
      return;
    }
    if (t.dataset.hubmanage) {
      state.hubManageOpen = !state.hubManageOpen;
      renderSettings();
      return;
    }
    if (t.dataset.wholeday) {
      openDayPanel(t.dataset.wholeday, null, state.dayPanel && state.dayPanel.focusId);
      return;
    }
    if (t.dataset.cancelform) {
      if (state.dayPanel) {
        state.dayPanel.mode = "view";
        state.dayPanel.draft = null;
        renderDayPanel(true);
      }
      return;
    }
    if (t.dataset.edithub) {
      var editHub = (store.hubEvents || []).filter(function (e) { return e.id === t.dataset.edithub; })[0];
      if (editHub && (demo || isParent())) openHubForm(editHub, "edit");
      return;
    }
    if (t.dataset.addfeed) {
      store.calendarFeeds = store.calendarFeeds || [];
      store.calendarFeeds.push({ id: uid(), label: "New calendar", person_key: "family", ics_url: "", sort_order: store.calendarFeeds.length + 1 });
      renderSettings();
      return;
    }
    if (t.dataset.delfeed) {
      store.calendarFeeds = (store.calendarFeeds || []).filter(function (f) { return f.id !== t.dataset.delfeed; });
      if (!demo && t.dataset.delfeed.length > 20) {
        sb.from("calendar_feeds").delete().eq("id", t.dataset.delfeed).then(function () { return refresh(); });
      } else renderSettings();
      return;
    }
    if (t.dataset.savefeeds) {
      var feeds = (store.calendarFeeds || []).map(function (f, i) {
        var label = document.querySelector('[data-feedlabel="' + f.id + '"]');
        var person = document.querySelector('[data-feedperson="' + f.id + '"]');
        var url = document.querySelector('[data-feedurl="' + f.id + '"]');
        return {
          id: f.id,
          label: label ? label.value.trim() : f.label,
          person_key: person ? person.value : f.person_key,
          ics_url: url ? url.value.trim() : f.ics_url,
          sort_order: i + 1,
          active: true
        };
      });
      var saveJob;
      if (demo) {
        store.calendarFeeds = feeds;
        saveJob = Promise.resolve();
      } else {
        saveJob = Promise.all(feeds.map(function (f) {
          var row = { household_id: store.household.id, label: f.label, person_key: f.person_key, ics_url: f.ics_url, sort_order: f.sort_order, active: true };
          if (f.id && f.id.length > 20 && String(f.id).indexOf("id-") !== 0) return sb.from("calendar_feeds").update(row).eq("id", f.id);
          return sb.from("calendar_feeds").insert(row);
        }));
      }
      saveJob
        .then(function () {
          state.calendarLoadedAt = 0;
          toast("Calendars saved");
          return refresh();
        })
        .catch(function (e) {
          toast(e.message || "Could not save calendars. Run 005_calendar_feeds.sql first.");
        });
      return;
    }
    if (t.dataset.savepin) {
      var pin = document.getElementById("pinNew").value;
      if (!/^\d{4}$/.test(pin)) {
        toast("PIN must be 4 digits");
        return;
      }
      api()
        .saveSettings({ pin: pin })
        .then(function () {
          toast("PIN saved");
        });
      return;
    }
    if (t.dataset.savechores) {
      store.chores.forEach(function (c) {
        var n = document.querySelector('[data-chorename="' + c.id + '"]');
        var p = document.querySelector('[data-chorepts="' + c.id + '"]');
        if (n) c.name = n.value;
        if (p) c.points = parseInt(p.value, 10) || 0;
      });
      api()
        .saveSettings({ chores: store.chores })
        .then(function () {
          toast("Chores saved");
          return refresh();
        });
      return;
    }
    if (t.dataset.saveprizes) {
      store.prizes.forEach(function (p) {
        var n = document.querySelector('[data-prizename="' + p.id + '"]');
        var c = document.querySelector('[data-prizecost="' + p.id + '"]');
        if (n) p.name = n.value;
        if (c) p.cost = parseInt(c.value, 10) || 0;
      });
      var mems = kids().map(function (k) {
        var sel = document.querySelector('[data-goal="' + k.id + '"]');
        return { id: k.id, savings_prize_id: sel ? sel.value : k.savings_prize_id, display_name: k.display_name, color_key: k.color_key, color_hex: k.color_hex };
      });
      api()
        .saveSettings({ prizes: store.prizes, members: mems })
        .then(function () {
          toast("Prizes saved");
          return refresh();
        });
      return;
    }
    if (t.dataset.addcd) {
      countdownModal(null);
      return;
    }
    if (t.dataset.editcd) {
      var editingCd = (store.countdowns || []).filter(function (c) { return c.id === t.dataset.editcd; })[0];
      if (editingCd) countdownModal(editingCd);
      return;
    }
    if (t.dataset.pickemoji) {
      var emojiField = document.getElementById("cdEmoji");
      if (emojiField) emojiField.value = t.dataset.pickemoji;
      return;
    }
    if (t.dataset.savecd !== undefined) {
      var cdTitle = document.getElementById("cdTitle").value.trim();
      var cdDate = document.getElementById("cdDate").value;
      var cdTime = document.getElementById("cdTime").value;
      var cdEmoji = document.getElementById("cdEmoji").value.trim() || "🎉";
      if (!cdTitle || !cdDate) { toast("Add a name and a date"); return; }
      api()
        .saveSettings({
          countdown: {
            id: t.dataset.savecd || "",
            title: cdTitle,
            target_date: cdDate,
            target_time: cdTime || null,
            emoji: cdEmoji
          }
        })
        .then(function () {
          closeModal();
          toast("Countdown saved");
          return refresh();
        })
        .catch(function (e) { toast(e.message || "Could not save countdown"); });
      return;
    }
    if (t.dataset.delcd) {
      api()
        .saveSettings({ deleteCountdown: t.dataset.delcd })
        .then(function () {
          toast("Countdown deleted");
          return refresh();
        })
        .catch(function (e) { toast(e.message || "Could not delete countdown"); });
      return;
    }
    if (t.dataset.signout) {
      sb.auth.signOut().then(function () {
        location.reload();
      });
    }
  });

  document.addEventListener("change", function (ev) {
    if (ev.target.id === "kioskSel") {
      state.kiosk = ev.target.value === "1";
      localStorage.setItem("familyhub.kiosk", state.kiosk ? "1" : "0");
    }
    if (ev.target.id === "photoFile" && ev.target.files[0]) {
      var file = ev.target.files[0];
      if (demo) {
        var reader = new FileReader();
        reader.onload = function () {
          DemoStore.setPhoto(reader.result).then(refresh);
        };
        reader.readAsDataURL(file);
      } else {
        LiveStore.setPhoto(file)
          .then(refresh)
          .catch(function (e) {
            toast(e.message || "Photo upload failed");
          });
      }
    }
    if (ev.target.dataset && ev.target.dataset.memname) {
      var m = memberById(ev.target.dataset.memname);
      m.display_name = ev.target.value;
      api().saveSettings({ members: [m] });
    }
    if (ev.target.dataset && ev.target.dataset.memcolor) {
      var m2 = memberById(ev.target.dataset.memcolor);
      m2.color_hex = ev.target.value;
      api().saveSettings({ members: [m2] });
    }
  });

  document.getElementById("loginForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var email = document.getElementById("loginEmail").value;
    var password = document.getElementById("loginPassword").value;
    sb.auth.signInWithPassword({ email: email, password: password }).then(function (res) {
      if (res.error) {
        document.getElementById("loginError").textContent = res.error.message;
        document.getElementById("loginError").classList.remove("hidden");
        return;
      }
      document.getElementById("loginScreen").classList.add("hidden");
      startApp();
    });
  });

  ["click", "touchstart", "keydown"].forEach(function (evt) {
    document.addEventListener(evt, bumpIdle, { passive: true });
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      if (modalOpen()) closeModal();
      else if (dayPanelOpen()) closeDayPanel();
    }
  });

  function applyHash() {
    var h = (location.hash || "").replace("#", "");
    var parts = h.split("-");
    if (parts.indexOf("night") >= 0) {
      state.night = true;
      document.body.classList.add("night");
    }
    if (parts.indexOf("history") >= 0) state.choreView = "history";
    if (parts.indexOf("month") >= 0) state.calView = "month";
    var s = parts[0] || "today";
    if (s === "screensaver") {
      go("today");
      showSaver(true);
    } else if (["today", "calendar", "chores", "meals", "tasks", "settings"].indexOf(s) >= 0) {
      go(s);
    }
  }

  function startApp() {
    restoreHiddenGoogleIds();
    document.body.classList.toggle("night", state.night);
    document.getElementById("demoBadge").classList.toggle("hidden", !demo);
    document.getElementById("syncPill").classList.toggle("hidden", demo);
    return refresh().then(function () {
      applyHash();
      loadWeather();
      scheduleClock();
      bumpIdle();
      setInterval(function () {
        loadCalendar(true).then(function () {
          if (modalOpen()) return;
          if (state.screen === "today" || state.screen === "calendar") renderScreen(state.screen);
        });
      }, CAL_REFRESH_MS);
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) {
          loadCalendar(true).then(function () {
            if (modalOpen()) return;
            if (state.screen === "today" || state.screen === "calendar") renderScreen(state.screen);
          });
        }
      });
      if (!demo) {
        var channel = sb.channel("family-hub");
        ["households", "members", "chores", "prizes", "chore_completions", "prize_redemptions", "star_events", "tasks", "school_menu", "dinners", "grocery_items", "countdowns"].forEach(function (table) {
          channel = channel.on("postgres_changes", { event: "*", schema: "public", table: table }, function () {
            if (!focusedField()) refresh();
          });
        });
        channel = channel.on("postgres_changes", { event: "*", schema: "public", table: "hub_events" }, function () {
          if (modalOpen() || focusedField()) return;
          refresh().then(function () {
            return loadCalendar(true);
          }).then(function () {
            paintCalendarScreens();
          });
        });
        channel.subscribe();
      }
    });
  }

  function boot() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    }
    if (demo) {
      startApp();
      return;
    }
    loadSupabaseScript()
      .then(function () {
        sb = window.supabase.createClient(cfg().supabaseUrl, cfg().supabaseAnonKey);
        return sb.auth.getSession();
      })
      .then(function (res) {
        if (!res.data.session) {
          document.getElementById("loginScreen").classList.remove("hidden");
          return;
        }
        return startApp();
      })
      .catch(function () {
        document.getElementById("loginScreen").classList.remove("hidden");
      });
  }

  boot();
})();

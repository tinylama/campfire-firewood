/* Day-night clock, haptics, offline, fire journal — after rest modes */
var CF_CLOCK_KEY = "campfire-firewood-clock-v1",
  CF_JOURNAL_KEY = "campfire-firewood-journal-v1",
  CF_clock = {
    hour: null,
    advancing: !1,
    rate: 0, // game hours per real second
    lastTs: 0,
  },
  CF_journal = [],
  CF_journalOpen = null,
  CF_offline = !navigator.onLine;

function CF_haptic(pattern) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch (e) {}
}

function CF_loadJournal() {
  try {
    let raw = localStorage.getItem(CF_JOURNAL_KEY);
    CF_journal = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(CF_journal)) CF_journal = [];
  } catch (e) {
    CF_journal = [];
  }
}
function CF_saveJournal() {
  try {
    localStorage.setItem(
      CF_JOURNAL_KEY,
      JSON.stringify(CF_journal.slice(0, 40))
    );
  } catch (e) {}
}
function CF_weatherSnapshot() {
  let w = typeof CF_rest !== "undefined" ? CF_rest.weather : null;
  let wx = typeof CF_rest !== "undefined" ? CF_rest.wx : null;
  if (!w && !wx) return { label: "Unknown", kind: "clear", offline: !!CF_offline };
  let kind = (wx && wx.kind) || "clear";
  return {
    label: kind,
    kind,
    cover: w && w.cloud_cover != null ? w.cloud_cover : null,
    precip: w && w.precipitation != null ? w.precipitation : null,
    windMs: w && w.wind_speed_10m != null ? w.wind_speed_10m : null,
    code: w && w.weather_code != null ? w.weather_code : null,
    offline: !!CF_offline || !w,
  };
}
function CF_journalStart(buildId) {
  CF_loadJournal();
  CF_journalOpen = {
    id: Date.now(),
    startedAt: Date.now(),
    endedAt: null,
    build: buildId || CF_progress.fireBuild || "teepee",
    wood: CF_progress.woodQty || 4,
    weather: CF_weatherSnapshot(),
    endedHow: null,
    zonePeak: "fire",
  };
}
function CF_journalNoteZone(zone) {
  if (!CF_journalOpen) return;
  if (zone === "sky" || zone === "sleep" || zone === "fire")
    CF_journalOpen.zonePeak = zone;
}
function CF_journalEnd(how) {
  if (!CF_journalOpen) return;
  CF_journalOpen.endedAt = Date.now();
  CF_journalOpen.endedHow = how || "unknown";
  CF_journalOpen.weatherEnd = CF_weatherSnapshot();
  CF_journalOpen.durationSec = Math.round(
    (CF_journalOpen.endedAt - CF_journalOpen.startedAt) / 1000
  );
  CF_loadJournal();
  CF_journal.unshift(CF_journalOpen);
  CF_journal = CF_journal.slice(0, 40);
  CF_journalOpen = null;
  CF_saveJournal();
  CF_renderJournal();
}
function CF_endedHowLabel(how) {
  return (
    {
      burned_out: "Burned out",
      rain_killed: "Rain smothered",
      failed_light: "Failed to light",
      reset: "Reset",
      stood: "Left the fire",
      unknown: "Ended",
    }[how] || how
  );
}
function CF_renderJournal() {
  let list = document.getElementById("cf-journal-list");
  if (!list) return;
  CF_loadJournal();
  if (!CF_journal.length) {
    list.innerHTML =
      '<div class="cf-journal-empty">No fires logged yet. Light a campfire to begin.</div>';
    return;
  }
  list.innerHTML = CF_journal
    .map((e) => {
      let build = (CF_BUILDS[e.build] && CF_BUILDS[e.build].label) || e.build;
      let when = new Date(e.startedAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
      let wx =
        (e.weather && e.weather.label) ||
        (e.weatherEnd && e.weatherEnd.label) ||
        "—";
      let dur = e.durationSec != null ? e.durationSec + "s" : "—";
      return (
        '<article class="cf-journal-item">' +
        '<div class="cf-journal-item-title">' +
        build +
        " · " +
        (e.wood || "?") +
        " logs</div>" +
        '<div class="cf-journal-item-meta">' +
        when +
        " · " +
        wx +
        " · " +
        CF_endedHowLabel(e.endedHow) +
        " · " +
        dur +
        "</div></article>"
      );
    })
    .join("");
}
function CF_openJournal() {
  let p = document.getElementById("cf-journal");
  if (!p) return;
  CF_renderJournal();
  p.classList.add("is-visible");
  p.setAttribute("aria-hidden", "false");
  CF_collapseMenu(!0);
}
function CF_closeJournal() {
  let p = document.getElementById("cf-journal");
  if (!p) return;
  p.classList.remove("is-visible");
  p.setAttribute("aria-hidden", "true");
}

function CF_loadClock() {
  try {
    let raw = localStorage.getItem(CF_CLOCK_KEY);
    if (!raw) return;
    let t = JSON.parse(raw);
    if (t && typeof t.hour === "number") CF_clock.hour = t.hour;
  } catch (e) {}
}
function CF_saveClock() {
  try {
    if (CF_clock.hour != null)
      localStorage.setItem(
        CF_CLOCK_KEY,
        JSON.stringify({ hour: CF_clock.hour, at: Date.now() })
      );
  } catch (e) {}
}
function CF_wallHour() {
  let d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}
function CF_ensureClockHour() {
  if (CF_clock.hour == null) CF_clock.hour = CF_wallHour();
  return CF_clock.hour;
}
function CF_setClockRate(rate) {
  CF_clock.rate = rate;
  CF_clock.advancing = rate > 0;
  CF_clock.lastTs = performance.now();
}
function CF_updateClock(dt) {
  // Autonomous advance: always creep in auto mode; accelerate in sky/sleep
  let forced = CF_progress.timeMode;
  let zone =
    typeof CF_rest !== "undefined" && CF_rest.zone ? CF_rest.zone : "explore";
  let rate = 0;
  if (!forced) {
    // gentle: ~1 game hour / 8 real minutes while exploring
    rate = 1 / 480;
  }
  if (zone === "sky") {
    // live dusk→night: ~1 game hour / 40s until deep night, then slow
    let h = CF_ensureClockHour();
    if (h < 17.5) CF_clock.hour = 17.6;
    h = CF_clock.hour;
    rate = h < 22.5 ? 1 / 40 : 1 / 180;
  } else if (zone === "sleep") {
    rate = 1 / 55;
  } else if (zone === "fire") {
    rate = forced ? 0 : 1 / 360;
  }
  if (forced === "day") {
    CF_clock.hourTarget = 12;
    rate = 0;
  } else if (forced === "dusk") {
    CF_clock.hourTarget = 18.5;
    rate = 0;
  } else if (forced === "night") {
    CF_clock.hourTarget = 22;
    rate = 0;
  } else {
    CF_clock.hourTarget = null;
  }
  if (rate > 0) {
    CF_ensureClockHour();
    CF_clock.hour = (CF_clock.hour + rate * dt) % 24;
    CF_clock.advancing = !0;
  } else if (forced && CF_clock.hourTarget != null) {
    // Soft hour ease instead of snapping day↔dusk↔night
    CF_ensureClockHour();
    let target = CF_clock.hourTarget;
    let h = CF_clock.hour;
    let d = target - h;
    if (d > 12) d -= 24;
    if (d < -12) d += 24;
    CF_clock.hour = (h + d * Math.min(1, dt * 0.65) + 24) % 24;
    CF_clock.advancing = Math.abs(d) > 0.05;
  } else {
    CF_clock.advancing = !1;
  }
  // Refresh accurate sky occasionally while stargazing as clock moves
  if (
    zone === "sky" &&
    CF_rest &&
    CF_rest.geo &&
    !CF_offline &&
    Math.floor(CF_clock.hour * 10) !== CF_clock._skyStamp
  ) {
    CF_clock._skyStamp = Math.floor(CF_clock.hour * 10);
    try {
      // Temporarily bias Date for star math via hour injection
      CF_rest._skyHour = CF_clock.hour;
      CF_installStarfield(
        CF_buildAccurateStars(CF_rest.geo.lat, CF_rest.geo.lon)
      );
      CF_applyWeatherToSky();
    } catch (e) {}
  }
}

function CF_clockDate() {
  // Synthetic Date matching CF_clock.hour for astronomy
  let d = new Date();
  let h = CF_clock.hour != null ? CF_clock.hour : CF_wallHour();
  d.setHours(Math.floor(h), Math.floor((h % 1) * 60), 0, 0);
  return d;
}

function CF_stateFromHour(h) {
  let r = CF_dayAmount(h),
    i = 0;
  if (h >= 5 && h < 7) i = 1 - Math.abs(h - 6) / 1;
  else if (h >= 17.5 && h < 20) i = 1 - Math.abs(h - 18.75) / 1.25;
  i = Math.max(0, Math.min(1, i));
  return {
    day: r,
    night: 1 - r,
    twilight: i,
    needsHeadlamp: 1 - r > 0.35,
  };
}

function CF_isOffline() {
  return CF_offline || !navigator.onLine;
}

function CF_setOffline(v) {
  CF_offline = !!v;
  let el = document.getElementById("cf-offline-chip");
  if (el) {
    el.classList.toggle("is-visible", CF_offline);
    el.textContent = CF_offline ? "Offline · cached sky" : "";
  }
  if (CF_offline && typeof CF_rest !== "undefined") {
    // graceful: keep last weather or clear-kind fallback
    if (!CF_rest.weather) {
      CF_rest.wx.kind = "clear";
      CF_rest.wx._wantRain = 0;
      CF_rest.wx._wantSnow = 0;
      CF_rest.wx._wantFog = 0.05;
      CF_rest.wx._wantWet = 0;
    }
  }
}

function CF_registerOffline() {
  window.addEventListener("offline", () => CF_setOffline(!0));
  window.addEventListener("online", () => {
    CF_setOffline(!1);
    if (typeof CF_bootWeather === "function") CF_bootWeather();
  });
  CF_setOffline(!navigator.onLine);
  if ("serviceWorker" in navigator) {
    try {
      navigator.serviceWorker
        .register("./sw.js", { scope: "./" })
        .catch(() => {});
    } catch (e) {}
  }
}

function CF_bindExtrasUI() {
  CF_loadJournal();
  CF_loadClock();
  if (CF_clock.hour == null) CF_clock.hour = CF_wallHour();
  try {
    let raw = localStorage.getItem("campfire-firewood-geo-v1");
    if (raw && typeof CF_rest !== "undefined" && !CF_rest.geo)
      CF_rest.geo = JSON.parse(raw);
  } catch (e) {}
  CF_registerOffline();
  CF_tap(document.getElementById("cf-journal-open"), () => CF_openJournal());
  CF_tap(document.getElementById("cf-journal-close"), () => CF_closeJournal());
  // Journal button also lives in expandable menu
  let menu = document.getElementById("cf-menu");
  let jbtn = document.getElementById("cf-journal-open");
  if (menu && jbtn) {
    jbtn.addEventListener("click", () => {
      setTimeout(() => {
        menu.classList.remove("is-open");
        let toggle = document.getElementById("cf-menu-toggle");
        toggle && toggle.setAttribute("aria-expanded", "false");
      }, 180);
    });
  }
  CF_renderJournal();
}

// Astronomy already honors CF_rest._skyDate / CF_clockDate inside CF_buildAccurateStars.

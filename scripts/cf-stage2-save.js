/* Campfire stage-2 + persistence — spliced into public/assets/index.js by apply-stage2.mjs */
function CF_smooth(e, t, n) {
  let r = Math.min(1, Math.max(0, (n - e) / (t - e)));
  return r * r * (3 - 2 * r);
}
function CF_dayAmount(e) {
  return e >= 7 && e < 17.5
    ? 1
    : e >= 20 || e < 5
      ? 0
      : e >= 5 && e < 7
        ? CF_smooth(5, 7, e)
        : 1 - CF_smooth(17.5, 20, e);
}

/* Build physics profiles — relative real-fire traits */
var CF_BUILDS = {
  teepee: {
    label: "Teepee",
    blurb: "Chimney draft · tall flare",
    oxygen: 1.35,
    burn: 1.28,
    flameH: 1.45,
    flameW: 0.72,
    spark: 1.45,
    smoke: 0.65,
    windCatch: 0.55,
    roar: 0.45,
    crackle: 1.25,
    settle: 0.7,
    color: 0xff7a28,
  },
  cabin: {
    label: "Log cabin",
    blurb: "Steady bed · long burn",
    oxygen: 0.82,
    burn: 0.68,
    flameH: 0.82,
    flameW: 1.28,
    spark: 0.5,
    smoke: 1.05,
    windCatch: 0.22,
    roar: 0.7,
    crackle: 0.75,
    settle: 1.15,
    color: 0xff6218,
  },
  star: {
    label: "Star",
    blurb: "Open arms · wind-lean",
    oxygen: 1.08,
    burn: 0.98,
    flameH: 1.05,
    flameW: 1.18,
    spark: 1.05,
    smoke: 0.95,
    windCatch: 1.05,
    roar: 0.55,
    crackle: 1.05,
    settle: 0.9,
    color: 0xff8a30,
  },
  torch: {
    label: "Swedish torch",
    blurb: "Core chimney · column",
    oxygen: 1.55,
    burn: 0.52,
    flameH: 1.75,
    flameW: 0.42,
    spark: 0.75,
    smoke: 0.4,
    windCatch: 0.18,
    roar: 0.35,
    crackle: 1.4,
    settle: 0.55,
    color: 0xffb040,
  },
};

var CF_SAVE_KEY = "campfire-firewood-v1",
  CF_progress = {
    cuts: 0,
    stacks: 0,
    stackPieces: 0,
    fireReady: !1,
    fireLit: !1,
    fireBuild: null,
    woodQty: 4,
    windBlow: 0,
    timeMode: null,
    headlampOn: !1,
    updatedAt: 0,
  },
  CF_fire = null,
  CF_game = null,
  CF_pile = null,
  CF_mats = null,
  CF_audio = null,
  CF_restoring = !1,
  CF_wind = { ambient: 0.35, gust: 0, blow: 0, dir: 0.4, x: 0.35, z: 0.1 },
  CF_sfx = null;

function CF_load() {
  try {
    let e = localStorage.getItem(CF_SAVE_KEY);
    if (!e) return;
    let t = JSON.parse(e);
    if (!t || typeof t != "object") return;
    CF_progress = {
      cuts: t.cuts | 0,
      stacks: t.stacks | 0,
      stackPieces: t.stackPieces | 0,
      fireReady: !!t.fireReady,
      fireLit: !!t.fireLit,
      fireBuild: t.fireBuild && CF_BUILDS[t.fireBuild] ? t.fireBuild : null,
      woodQty: Math.max(1, Math.min(8, t.woodQty | 0 || 4)),
      windBlow: 0,
      timeMode: t.timeMode || null,
      headlampOn: !!t.headlampOn,
      updatedAt: t.updatedAt | 0,
    };
  } catch (e) {
    console.warn("CF save load failed", e);
  }
}
function CF_save() {
  try {
    CF_progress.updatedAt = Date.now();
    CF_progress.headlampOn = !!CF_state().needsHeadlamp;
    localStorage.setItem(
      CF_SAVE_KEY,
      JSON.stringify({
        cuts: CF_progress.cuts,
        stacks: CF_progress.stacks,
        stackPieces: CF_progress.stackPieces,
        fireReady: CF_progress.fireReady,
        fireLit: CF_progress.fireLit,
        fireBuild: CF_progress.fireBuild,
        woodQty: CF_progress.woodQty,
        timeMode: CF_progress.timeMode,
        headlampOn: CF_progress.headlampOn,
        updatedAt: CF_progress.updatedAt,
      })
    );
  } catch (e) {
    console.warn("CF save failed", e);
  }
  CF_syncHUD();
}
function CF_resetSave() {
  if (CF_progress.fireLit && typeof CF_journalEnd === "function")
    CF_journalEnd("reset");
  try {
    localStorage.removeItem(CF_SAVE_KEY);
  } catch (e) {}
  location.reload();
}
function CF_setFireCta(show) {
  let e = document.getElementById("fire-action");
  let p = document.getElementById("fire-panel");
  if (e) {
    if (show) {
      e.classList.add("is-visible");
      e.setAttribute("aria-hidden", "false");
      e.tabIndex = 0;
    } else {
      e.classList.remove("is-visible");
      e.setAttribute("aria-hidden", "true");
      e.tabIndex = -1;
    }
  }
  if (p && !show) {
    p.classList.remove("is-visible");
    p.setAttribute("aria-hidden", "true");
  }
}
function CF_openFirePanel() {
  if (CF_progress.fireLit) return;
  let e = document.getElementById("fire-action");
  let p = document.getElementById("fire-panel");
  e && e.classList.remove("is-visible");
  if (p) {
    p.classList.add("is-visible");
    p.setAttribute("aria-hidden", "false");
    let w = document.getElementById("cf-wood");
    if (w) w.value = String(CF_progress.woodQty || 4);
    CF_syncWoodLabel();
    let hint = document.getElementById("cf-light-diff");
    if (hint && typeof CF_lightingDifficulty === "function") {
      let d = CF_lightingDifficulty();
      hint.textContent =
        d < 0.2
          ? "Conditions: dry — quick light"
          : d < 0.4
            ? "Conditions: fair — steady light"
            : d < 0.6
              ? "Conditions: damp/windy — may sputter"
              : "Conditions: wet — blow to help kindling";
    }
  }
}
function CF_closeFirePanel() {
  let p = document.getElementById("fire-panel");
  p &&
    (p.classList.remove("is-visible"), p.setAttribute("aria-hidden", "true"));
  if (CF_progress.fireReady && !CF_progress.fireLit) CF_setFireCta(!0);
}
function CF_syncWoodLabel() {
  let e = document.getElementById("cf-wood-label");
  let n = CF_progress.woodQty || 4;
  e && (e.textContent = n + (n === 1 ? " log" : " logs"));
}
function CF_syncTimeButtons() {
  let e = CF_progress.timeMode || "auto";
  document.querySelectorAll(".cf-time-btn").forEach((t) => {
    let n = t.getAttribute("data-time") || "auto";
    t.setAttribute("aria-pressed", n === e ? "true" : "false");
  });
}
function CF_syncHUD() {
  // Top status label removed — exploration HUD stays minimal.
  CF_syncTimeButtons();
  CF_setFireCta(!!(CF_progress.fireReady && !CF_progress.fireLit));
  let fuelEl = document.getElementById("cf-fuel-bar");
  if (fuelEl && CF_fire && CF_fire.lit)
    fuelEl.style.width = Math.max(0, Math.min(100, CF_fire.fuel * 100)) + "%";
  if (typeof CF_setRestCta === "function") CF_setRestCta();
}
function CF_tap(el, fn) {
  if (!el) return;
  if (el.dataset.cfTapBound === "1") return;
  el.dataset.cfTapBound = "1";
  let last = 0;
  let run = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.button != null && ev.button !== 0) return;
    let now = Date.now();
    if (now - last < 400) return;
    last = now;
    fn(ev);
  };
  // Shared debounce absorbs pointerup+click pairs; keep click for keyboard.
  el.addEventListener("pointerup", run, { passive: !1 });
  el.addEventListener("click", run);
}
function CF_bindUI() {
  CF_tap(document.getElementById("fire-action"), () => CF_openFirePanel());
  CF_tap(document.getElementById("cf-reset"), () => {
    if (window.confirm("Reset firewood progress?")) CF_resetSave();
  });
  CF_tap(document.getElementById("fire-panel-close"), () =>
    CF_closeFirePanel()
  );
  document.querySelectorAll(".cf-time-btn").forEach((btn) => {
    CF_tap(btn, () => {
      let mode = btn.getAttribute("data-time") || "auto";
      CF_progress.timeMode = mode === "auto" ? null : mode;
      CF_syncTimeButtons();
      CF_save();
    });
  });
  document.querySelectorAll(".cf-build-btn").forEach((btn) => {
    CF_tap(btn, () => {
      let id = btn.getAttribute("data-build");
      if (!CF_BUILDS[id]) return;
      CF_lightFire(id);
    });
  });
  let wood = document.getElementById("cf-wood");
  if (wood) {
    wood.addEventListener("input", () => {
      CF_progress.woodQty = Math.max(1, Math.min(8, wood.value | 0 || 4));
      CF_syncWoodLabel();
      if (CF_fire && CF_fire.lit) CF_applyFuelFromWood(!1);
      CF_save();
    });
  }
  let add = document.getElementById("cf-wood-add");
  let sub = document.getElementById("cf-wood-sub");
  CF_tap(add, () => {
    CF_progress.woodQty = Math.min(8, (CF_progress.woodQty || 4) + 1);
    if (wood) wood.value = String(CF_progress.woodQty);
    CF_syncWoodLabel();
    if (CF_fire && CF_fire.lit) CF_applyFuelFromWood(!0);
    CF_save();
  });
  CF_tap(sub, () => {
    CF_progress.woodQty = Math.max(1, (CF_progress.woodQty || 4) - 1);
    if (wood) wood.value = String(CF_progress.woodQty);
    CF_syncWoodLabel();
    if (CF_fire && CF_fire.lit) CF_applyFuelFromWood(!1);
    CF_save();
  });
  let blow = document.getElementById("cf-blow");
  if (blow) {
    let setBlow = (v) => {
      CF_wind.blow = v;
      CF_progress.windBlow = v;
      blow.setAttribute("aria-pressed", v > 0.05 ? "true" : "false");
    };
    let endBlow = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
        try {
          if (blow.hasPointerCapture && e.pointerId != null)
            blow.releasePointerCapture(e.pointerId);
        } catch (err) {}
      }
      setBlow(0);
    };
    blow.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        blow.setPointerCapture(e.pointerId);
      } catch (err) {}
      setBlow(1);
      if (typeof CF_haptic === "function") CF_haptic([8, 40, 10, 40, 14]);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) =>
      blow.addEventListener(ev, endBlow)
    );
    blow.addEventListener("selectstart", (e) => e.preventDefault());
    blow.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  CF_syncTimeButtons();
  CF_syncWoodLabel();
  if (typeof CF_bindRestUI === "function") CF_bindRestUI();
}
var CF_skySmooth = null;
function CF_stateRaw() {
  let e =
    CF_progress.timeMode ||
    new URLSearchParams(location.search).get("time");
  let force =
    typeof CF_rest !== "undefined" && CF_rest.nightForce
      ? CF_rest.nightForce
      : 0;
  let base;
  if (e === "night")
    base = { day: 0, night: 1, twilight: 0, needsHeadlamp: !0 };
  else if (e === "dusk")
    base = { day: 0.35, night: 0.65, twilight: 0.9, needsHeadlamp: !0 };
  else if (e === "day")
    base = { day: 1, night: 0, twilight: 0, needsHeadlamp: !1 };
  else if (
    typeof CF_stateFromHour === "function" &&
    CF_clock &&
    CF_clock.hour != null
  )
    base = CF_stateFromHour(CF_clock.hour);
  else {
    let t = new Date(),
      n = t.getHours() + t.getMinutes() / 60 + t.getSeconds() / 3600,
      r = CF_dayAmount(n),
      i = 0;
    n >= 5 && n < 7
      ? (i = 1 - Math.abs(n - 6) / 1)
      : n >= 17.5 && n < 20 && (i = 1 - Math.abs(n - 18.75) / 1.25),
      (i = Math.max(0, Math.min(1, i)));
    base = { day: r, night: 1 - r, twilight: i, needsHeadlamp: 1 - r > 0.35 };
  }
  if (force > 0.01) {
    base.day *= 1 - force;
    base.night = Math.max(base.night, force);
    base.twilight = Math.max(base.twilight, force * 0.4);
    base.needsHeadlamp = base.needsHeadlamp || force > 0.45;
  }
  return base;
}
function CF_updateSkySmooth(dt) {
  let raw = CF_stateRaw();
  if (!CF_skySmooth) {
    CF_skySmooth = {
      day: raw.day,
      night: raw.night,
      twilight: raw.twilight,
    };
    return;
  }
  // ~1.6s settle on time-button flips; a bit faster during zone moves
  let speed =
    typeof CF_rest !== "undefined" && CF_rest.transitioning ? 1.4 : 0.95;
  let k = Math.min(1, (dt || 0.016) * speed);
  CF_skySmooth.day += (raw.day - CF_skySmooth.day) * k;
  CF_skySmooth.night += (raw.night - CF_skySmooth.night) * k;
  CF_skySmooth.twilight += (raw.twilight - CF_skySmooth.twilight) * k;
}
/** Smoothed sky factors — day/dusk/night and zone nightForce ramp continuously. */
function CF_state() {
  let raw = CF_stateRaw();
  if (!CF_skySmooth) {
    return raw;
  }
  return {
    day: CF_skySmooth.day,
    night: CF_skySmooth.night,
    twilight: CF_skySmooth.twilight,
    needsHeadlamp:
      raw.needsHeadlamp ||
      CF_skySmooth.night > 0.35 ||
      CF_skySmooth.twilight > 0.55,
  };
}
function CF_mix(e, t, n) {
  return {
    r: e.r + (t.r - e.r) * n,
    g: e.g + (t.g - e.g) * n,
    b: e.b + (t.b - e.b) * n,
  };
}
function CF_onSplit() {
  if (CF_restoring) return;
  CF_progress.cuts++;
  if (typeof CF_haptic === "function") CF_haptic([12, 30, 18]);
  CF_save();
}
function CF_onStackComplete(e) {
  if (CF_restoring) return;
  if (CF_progress._stackGate) return;
  CF_progress._stackGate = !0;
  CF_game = e || CF_game;
  let t =
    (CF_game &&
      CF_game.pile &&
      CF_game.pile.settledPieces &&
      CF_game.pile.settledPieces.length) ||
    0;
  CF_progress.stacks++;
  CF_progress.stackPieces = Math.max(CF_progress.stackPieces, t);
  CF_progress.fireReady = !0;
  CF_save();
  CF_showFirePrompt();
  setTimeout(() => {
    CF_progress._stackGate = !1;
  }, 800);
}
function CF_fireActuallyLit() {
  return !!(CF_fire && CF_fire.lit && CF_fire.root && CF_fire.root.visible);
}
function CF_showFirePrompt() {
  // Stale save: progress says lit but no living fire → allow re-light CTA
  if (CF_progress.fireLit && !CF_fireActuallyLit()) {
    CF_progress.fireLit = !1;
  }
  if (CF_progress.fireLit) return;
  CF_progress.fireReady = !0;
  CF_setFireCta(!0);
  let t = document.getElementById("hint-overlay");
  if (t && !t.classList.contains("fade-out")) {
    let n = t.querySelector(".hint-action");
    n && (n.textContent = "Light the campfire");
  }
}
function CF_firePos() {
  let e = (255 * Math.PI) / 180,
    t = 72 * ld;
  return new z(Math.cos(e) * t, cd + 0.02, Math.sin(e) * t);
}
function CF_makeFlameMat(tint) {
  let e = document.createElement("canvas");
  e.width = 128;
  e.height = 256;
  let t = e.getContext("2d");
  // Crisp bright core → saturated mid → soft edge (additive-friendly)
  let n = t.createRadialGradient(64, 220, 4, 64, 90, 78);
  n.addColorStop(0, "rgba(255,255,245,1)");
  n.addColorStop(0.08, "rgba(255,248,200,1)");
  n.addColorStop(0.22, "rgba(255,210,70,1)");
  n.addColorStop(0.4, "rgba(255,140,28,0.95)");
  n.addColorStop(0.62, "rgba(255,70,8,0.7)");
  n.addColorStop(0.82, "rgba(160,20,0,0.28)");
  n.addColorStop(1, "rgba(0,0,0,0)");
  t.fillStyle = n;
  t.fillRect(0, 0, 128, 256);
  // Vertical lick streaks for crisp silhouette
  t.globalCompositeOperation = "lighter";
  for (let i = 0; i < 7; i++) {
    let x = 28 + i * 12 + (i % 2) * 3;
    let g = t.createLinearGradient(x, 240, x, 40);
    g.addColorStop(0, "rgba(255,255,220,0.55)");
    g.addColorStop(0.35, "rgba(255,170,40,0.35)");
    g.addColorStop(1, "rgba(255,40,0,0)");
    t.fillStyle = g;
    t.beginPath();
    t.moveTo(x, 240);
    t.quadraticCurveTo(x + 8, 140, x + (i % 2 ? -6 : 6), 50);
    t.quadraticCurveTo(x - 4, 140, x - 5, 240);
    t.fill();
  }
  t.globalCompositeOperation = "source-over";
  if (tint) {
    t.globalCompositeOperation = "source-atop";
    t.fillStyle = tint;
    t.fillRect(0, 0, 128, 256);
  }
  let r = new rn(e);
  r.needsUpdate = !0;
  r.colorSpace = typeof qe !== "undefined" ? qe : r.colorSpace;
  return new ti({
    map: r,
    transparent: !0,
    depthWrite: !1,
    depthTest: !0,
    blending: 2,
    side: 2,
    opacity: 1,
  });
}
function CF_makeEmberBedMat() {
  let e = document.createElement("canvas");
  e.width = 128;
  e.height = 128;
  let t = e.getContext("2d");
  let g = t.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, "rgba(255,230,140,1)");
  g.addColorStop(0.25, "rgba(255,110,20,0.95)");
  g.addColorStop(0.55, "rgba(180,30,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  t.fillStyle = g;
  t.fillRect(0, 0, 128, 128);
  t.globalCompositeOperation = "lighter";
  for (let i = 0; i < 28; i++) {
    let x = 20 + Math.random() * 88;
    let y = 20 + Math.random() * 88;
    let r = 1 + Math.random() * 3;
    t.fillStyle =
      Math.random() > 0.4 ? "rgba(255,240,180,0.9)" : "rgba(255,120,30,0.7)";
    t.beginPath();
    t.arc(x, y, r, 0, Math.PI * 2);
    t.fill();
  }
  let tex = new rn(e);
  tex.needsUpdate = !0;
  return new ti({
    map: tex,
    transparent: !0,
    depthWrite: !1,
    blending: 2,
    opacity: 0.95,
    side: 2,
  });
}
function CF_makeSmokeMat() {
  let e = document.createElement("canvas");
  e.width = 64;
  e.height = 64;
  let t = e.getContext("2d"),
    n = t.createRadialGradient(32, 32, 2, 32, 32, 30);
  n.addColorStop(0, "rgba(220,220,220,0.55)");
  n.addColorStop(0.5, "rgba(140,140,140,0.22)");
  n.addColorStop(1, "rgba(40,40,40,0)");
  t.fillStyle = n;
  t.fillRect(0, 0, 64, 64);
  let r = new rn(e);
  r.needsUpdate = !0;
  return new ti({
    map: r,
    transparent: !0,
    depthWrite: !1,
    blending: 2,
    side: 2,
    opacity: 0.45,
  });
}
function CF_woodMat() {
  // Prefer scanned firewood materials from the stage-1 pipeline
  try {
    if (CF_mats && CF_mats.side) {
      let m = CF_mats.side.clone ? CF_mats.side.clone() : CF_mats.side;
      if (m.color) m.color.multiplyScalar(0.92);
      if ("roughness" in m) m.roughness = Math.min(1, (m.roughness || 0.85) + 0.05);
      return m;
    }
  } catch (e) {}
  // Procedural bark fallback — high-frequency grain
  let c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  let ctx = c.getContext("2d");
  ctx.fillStyle = "#2a1810";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    let x = Math.random() * 256;
    ctx.strokeStyle =
      "rgba(" +
      (40 + Math.random() * 50) +
      "," +
      (22 + Math.random() * 30) +
      "," +
      (10 + Math.random() * 16) +
      "," +
      (0.15 + Math.random() * 0.35) +
      ")";
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + (Math.random() - 0.5) * 18,
      80,
      x + (Math.random() - 0.5) * 18,
      180,
      x + (Math.random() - 0.5) * 10,
      256
    );
    ctx.lineWidth = 0.6 + Math.random() * 2.2;
    ctx.stroke();
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = "rgba(15,8,4,0.35)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 8, 1);
  }
  let tex = new rn(c);
  tex.needsUpdate = !0;
  tex.wrapS = tex.wrapT = 1000; // RepeatWrapping common enum ~1000 in three
  try {
    if (typeof Yn !== "undefined") tex.wrapS = tex.wrapT = Yn;
  } catch (e) {}
  return new Fa({
    map: tex,
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0,
  });
}
function CF_endGrainMat() {
  try {
    if (CF_mats && (CF_mats.top || CF_mats.inner)) {
      let src = CF_mats.top || CF_mats.inner;
      return src.clone ? src.clone() : src;
    }
  } catch (e) {}
  let c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  let ctx = c.getContext("2d");
  ctx.fillStyle = "#c4a574";
  ctx.fillRect(0, 0, 128, 128);
  for (let r = 4; r < 60; r += 3 + (r % 4)) {
    ctx.strokeStyle = "rgba(90,55,28," + (0.25 + (r % 5) * 0.05) + ")";
    ctx.beginPath();
    ctx.arc(64, 64, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  let tex = new rn(c);
  tex.needsUpdate = !0;
  return new Fa({ map: tex, roughness: 0.9, metalness: 0 });
}
function CF_clearFireMeshes() {
  if (!CF_fire || !CF_fire.root) return;
  let root = CF_fire.root;
  while (root.children.length) {
    let c = root.children[0];
    root.remove(c);
    if (c.geometry && c.geometry.dispose) c.geometry.dispose();
  }
}
/** 2D circle footprints so logs never stack into each other. */
function CF_footOverlaps(a, b) {
  let dx = a.x - b.x,
    dz = a.z - b.z;
  let min = (a.r || 0) + (b.r || 0);
  return dx * dx + dz * dz < min * min;
}
function CF_placeFoot(occupied, x, z, r, tries) {
  tries = tries || 28;
  let best = { x, z, r },
    ok = !1;
  for (let t = 0; t < tries; t++) {
    let ang = Math.random() * Math.PI * 2;
    let push = t * 0.012;
    let cx = x + Math.cos(ang) * push;
    let cz = z + Math.sin(ang) * push;
    let cand = { x: cx, z: cz, r };
    let hit = !1;
    for (let o of occupied) {
      if (CF_footOverlaps(cand, o)) {
        hit = !0;
        break;
      }
    }
    if (!hit) {
      best = cand;
      ok = !0;
      break;
    }
  }
  // last resort: push radially out from origin until clear
  if (!ok) {
    let dist = Math.sqrt(x * x + z * z) || 0.01;
    for (let s = 1; s <= 20; s++) {
      let scale = 1 + s * 0.08;
      let cand = { x: (x / dist) * dist * scale, z: (z / dist) * dist * scale, r };
      let hit = !1;
      for (let o of occupied) {
        if (CF_footOverlaps(cand, o)) {
          hit = !0;
          break;
        }
      }
      if (!hit) {
        best = cand;
        ok = !0;
        break;
      }
    }
  }
  occupied.push(best);
  return best;
}
/**
 * Layout logs with non-overlapping footprints and a clear fire pocket.
 * Fire may sit close only when the pocket is empty of log mass.
 * Returns { meshes, fireOffset:{x,y,z}, fireClearR }.
 */
function CF_layoutLogs(buildId, woodQty) {
  let meshes = [];
  let occupied = [];
  let mat = CF_woodMat();
  let endMat = CF_endGrainMat();
  let n = Math.max(3, Math.min(10, 3 + (woodQty | 0)));
  let fireOffset = { x: 0, y: 0.12, z: 0 };
  let fireClearR = 0.1;

  if (buildId === "teepee") {
    // Ring radius grows with wood so poles don't collide; leave center for fire.
    let logR = 0.045;
    let len = 0.55 + (woodQty - 4) * 0.03;
    let ring = Math.max(0.2, 0.14 + n * 0.028 + logR);
    fireClearR = Math.max(0.08, ring - logR * 1.6);
    // Tips meet ~y0.62 — keep the fire pocket high so flames clear the poles
    fireOffset = { x: 0, y: 0.34, z: 0 };
    for (let i = 0; i < n; i++) {
      let a = (i / n) * Math.PI * 2 + 0.04;
      let foot = CF_placeFoot(
        occupied,
        Math.cos(a) * ring,
        Math.sin(a) * ring,
        logR + 0.01
      );
      let geo = new wa(0.032, 0.05, len, 7);
      geo.translate(0, len * 0.48, 0);
      let m = new pi(geo, [mat, endMat, endMat]);
      m.position.set(foot.x, 0, foot.z);
      m.lookAt(0, 0.62 + woodQty * 0.01, 0);
      m.castShadow = !0;
      m.userData.cfFoot = foot;
      meshes.push(m);
    }
  } else if (buildId === "cabin") {
    // Parallel walls with gap; fire only in the open center if walls clear it.
    let rad = 0.042;
    let len = 0.4 + woodQty * 0.012;
    let layers = Math.min(4, 2 + Math.floor(woodQty / 3));
    let halfGap = 0.17 + rad; // wall-to-center clearance
    fireClearR = halfGap - rad * 0.5;
    fireOffset = { x: 0, y: 0.08, z: 0 };
    for (let y = 0; y < layers; y++) {
      let odd = y % 2;
      for (let k = 0; k < 2; k++) {
        let geo = new wa(rad * 0.95, rad, len, 6);
        geo.rotateZ(Math.PI / 2);
        let m = new pi(geo, [mat, endMat, endMat]);
        let px, pz;
        if (odd === 0) {
          px = k === 0 ? -halfGap : halfGap;
          pz = 0;
        } else {
          m.rotation.y = Math.PI / 2;
          px = 0;
          pz = k === 0 ? -halfGap : halfGap;
        }
        // Only enforce footprint on ground layer — upper layers sit on lower ones
        if (y === 0) {
          let foot = CF_placeFoot(occupied, px, pz, rad + 0.015);
          px = foot.x;
          pz = foot.z;
        }
        m.position.set(px, 0.045 + y * (rad * 2 + 0.012), pz);
        m.castShadow = !0;
        meshes.push(m);
      }
    }
  } else if (buildId === "star") {
    // Arms radiate out; tips stay outside a center fire pocket.
    let arms = Math.min(8, Math.max(5, woodQty + 1));
    let logR = 0.04;
    let tipGap = 0.11 + logR; // fire pocket radius
    fireClearR = tipGap * 0.85;
    fireOffset = { x: 0, y: 0.1, z: 0 };
    let armLen = 0.48 + woodQty * 0.01;
    for (let i = 0; i < arms; i++) {
      let a = (i / arms) * Math.PI * 2;
      // Foot of each arm sits beyond the tip gap so bodies don't meet
      let dist = tipGap + armLen * 0.35;
      let foot = CF_placeFoot(
        occupied,
        Math.cos(a) * dist,
        Math.sin(a) * dist,
        logR + 0.012
      );
      let geo = new wa(0.03, 0.045, armLen, 6);
      geo.translate(0, armLen * 0.45, 0);
      let m = new pi(geo, [mat, endMat, endMat]);
      m.position.set(foot.x, 0.02, foot.z);
      // lean inward toward pocket without crossing it
      m.lookAt(Math.cos(a) * tipGap * 0.2, 0.18, Math.sin(a) * tipGap * 0.2);
      m.castShadow = !0;
      meshes.push(m);
    }
  } else {
    // Swedish torch — single trunk owns the center; fire sits on top, not beside.
    let h = 0.55 + woodQty * 0.02;
    let trunkR = 0.115;
    occupied.push({ x: 0, z: 0, r: trunkR + 0.02 });
    let trunk = new pi(new wa(trunkR * 0.95, trunkR, h, 10), [mat, endMat, endMat]);
    trunk.position.y = h / 2;
    trunk.castShadow = !0;
    meshes.push(trunk);
    // Side wedges around the bark — spaced so they don't overlap each other
    let wedgeR = 0.022;
    let wedgeOrbit = trunkR + wedgeR + 0.01;
    for (let i = 0; i < 4; i++) {
      let a = (i / 4) * Math.PI * 2 + 0.18;
      let foot = CF_placeFoot(
        occupied,
        Math.cos(a) * wedgeOrbit,
        Math.sin(a) * wedgeOrbit,
        wedgeR + 0.008
      );
      let geo = new wa(wedgeR * 0.9, wedgeR, h * 0.88, 5);
      let m = new pi(geo, mat);
      m.position.set(foot.x, h * 0.44, foot.z);
      m.castShadow = !0;
      meshes.push(m);
    }
    fireOffset = { x: 0, y: h * 0.92, z: 0 };
    fireClearR = trunkR * 0.55; // fire sits atop trunk; logs block lateral closeness
  }

  return { meshes, fireOffset, fireClearR, occupied };
}
function CF_applyFuelFromWood(boost) {
  if (!CF_fire) return;
  let qty = CF_progress.woodQty || 4;
  let target = Math.min(1.35, 0.35 + qty * 0.12);
  if (boost) CF_fire.fuel = Math.min(1.35, CF_fire.fuel + 0.18);
  else CF_fire.fuel = Math.min(CF_fire.fuel, target);
  CF_fire.woodScale = 0.65 + qty * 0.09;
  CF_syncHUD();
}
function CF_buildFire(buildId) {
  buildId = buildId || CF_progress.fireBuild || "teepee";
  let profile = CF_BUILDS[buildId] || CF_BUILDS.teepee;
  if (typeof CF_invalidateSitPose === "function") CF_invalidateSitPose();
  if (CF_fire && CF_fire.root) {
    CF_clearFireMeshes();
  } else {
    let root = new Rn();
    root.position.copy(CF_firePos());
    QT.add(root);
    CF_fire = { root, lit: !1 };
  }
  let root = CF_fire.root;
  let qty = CF_progress.woodQty || 4;
  let layout = CF_layoutLogs(buildId, qty);
  let logs = layout.meshes || layout;
  let fireOff = layout.fireOffset || { x: 0, y: 0.12, z: 0 };
  // Fire stays close only inside the clear pocket — clamp to clearance radius
  let clearR = Math.max(0.04, layout.fireClearR || 0.1);
  let fox = fireOff.x,
    foz = fireOff.z;
  let fDist = Math.sqrt(fox * fox + foz * foz);
  if (fDist > clearR * 0.35) {
    let s = (clearR * 0.35) / fDist;
    fox *= s;
    foz *= s;
  }
  for (let m of logs) root.add(m);

  // Bright key + ember + warm fill + rim — crisp campfire punch, pocket-centered
  let main = new No(0xffb24a, 0, 7.5, 2);
  main.position.set(fox, fireOff.y + 0.28 * profile.flameH, foz);
  root.add(main);
  let ember = new No(0xff4a12, 0, 3.6, 2);
  ember.position.set(fox + 0.02, fireOff.y * 0.6, foz + 0.015);
  root.add(ember);
  let fill = new No(0xffa060, 0, 5.5, 2);
  fill.position.set(fox - 0.06, fireOff.y + 0.4 * profile.flameH, foz + 0.05);
  root.add(fill);
  let rim = new No(0xffd090, 0, 4.2, 2);
  rim.position.set(fox + 0.08, fireOff.y + 0.5 * profile.flameH, foz - 0.1);
  root.add(rim);

  // Ember bed disc — bright ground glow, sized to the clear pocket
  let bedR = Math.min(0.55 * profile.flameW + 0.2, clearR * 1.6 + 0.08);
  let emberBed = new pi(new Ta(bedR, bedR), CF_makeEmberBedMat());
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.set(fox, Math.max(0.025, fireOff.y * 0.15), foz);
  emberBed.frustumCulled = !1;
  root.add(emberBed);

  // Soft ash / scorched earth ring under the build — grounds the fire visually
  let ashR = Math.max(bedR * 1.55, clearR * 2.1 + 0.12);
  let ash = new pi(
    new Ta(ashR, ashR),
    new ti({
      color: 0x1a120c,
      transparent: !0,
      opacity: 0.55,
      depthWrite: !1,
    })
  );
  ash.rotation.x = -Math.PI / 2;
  ash.position.set(fox, 0.012, foz);
  ash.frustumCulled = !1;
  root.add(ash);
  // Warm ground bounce disc (subtle atmosphere)
  let bounce = new pi(
    new Ta(ashR * 1.8, ashR * 1.8),
    new ti({
      color: 0xff6a28,
      transparent: !0,
      opacity: 0.08,
      depthWrite: !1,
      blending: 2,
    })
  );
  bounce.rotation.x = -Math.PI / 2;
  bounce.position.set(fox, 0.008, foz);
  bounce.frustumCulled = !1;
  root.add(bounce);

  let flameMat = CF_makeFlameMat();
  let coreMat = CF_makeFlameMat("rgba(255,255,240,0.35)");
  let flames = [];
  let count = buildId === "torch" ? 6 : buildId === "cabin" ? 9 : 8;
  // Spread flames only within clearance so they don't clip through logs
  let maxSpread = Math.min(
    clearR * 0.7,
    buildId === "torch" ? 0.03 : buildId === "cabin" ? 0.1 : 0.08
  );
  for (let i = 0; i < count; i++) {
    let w = (0.2 + i * 0.035) * profile.flameW * (0.9 + qty * 0.03);
    let h = (0.52 + i * 0.11) * profile.flameH * (0.92 + qty * 0.035);
    let mat = i < 2 ? coreMat.clone() : flameMat.clone();
    let mesh = new pi(new Ta(w, h), mat);
    let ang = Math.random() * Math.PI * 2;
    let rad = Math.random() * maxSpread;
    mesh.position.set(
      fox + Math.cos(ang) * rad,
      fireOff.y + 0.06 + i * 0.028 * profile.flameH,
      foz + Math.sin(ang) * rad
    );
    mesh.frustumCulled = !1;
    mesh.renderOrder = 5;
    root.add(mesh);
    flames.push({
      mesh,
      phase: Math.random() * Math.PI * 2,
      baseY: mesh.position.y + 0.04,
      baseSX: mesh.scale.x,
      baseSY: mesh.scale.y,
      baseX: mesh.position.x,
      baseZ: mesh.position.z,
      core: i < 2,
    });
  }

  let smokeMat = CF_makeSmokeMat();
  let smokes = [];
  let smokeN = Math.round(3 + profile.smoke * 3);
  for (let i = 0; i < smokeN; i++) {
    let mesh = new pi(new Ta(0.35, 0.35), smokeMat.clone());
    mesh.position.set(
      fox + (Math.random() - 0.5) * maxSpread,
      fireOff.y + 0.45 + Math.random() * 0.3,
      foz + (Math.random() - 0.5) * maxSpread
    );
    mesh.frustumCulled = !1;
    root.add(mesh);
    smokes.push({
      mesh,
      phase: Math.random() * 10,
      speed: 0.12 + Math.random() * 0.1,
    });
  }

  let sparkGeo = new Vr();
  // Sparse sparks — dense Points still read as glittery blocks up close
  let sparkArr = new Float32Array(48);
  sparkGeo.setAttribute("position", new Er(sparkArr, 3));
  // Soft disc map — bare Points render as blocky squares on WebGL
  let sparkDisc = document.createElement("canvas");
  sparkDisc.width = 64;
  sparkDisc.height = 64;
  {
    let sx = sparkDisc.getContext("2d");
    let sg = sx.createRadialGradient(32, 32, 1, 32, 32, 30);
    sg.addColorStop(0, "rgba(255,245,200,1)");
    sg.addColorStop(0.4, "rgba(255,170,50,0.75)");
    sg.addColorStop(1, "rgba(0,0,0,0)");
    sx.fillStyle = sg;
    sx.fillRect(0, 0, 64, 64);
  }
  let sparkTex = new rn(sparkDisc);
  sparkTex.needsUpdate = !0;
  let sparks = new pa(
    sparkGeo,
    new ca({
      map: sparkTex,
      color: 0xffe090,
      size: 0.016,
      transparent: !0,
      depthWrite: !1,
      depthTest: !0,
      blending: 2,
      opacity: 0.7,
      sizeAttenuation: !0,
    })
  );
  sparks.position.set(fox, fireOff.y, foz);
  sparks.renderOrder = 6;
  root.add(sparks);

  // heat haze plane
  let haze = new pi(
    new Ta(0.85 * profile.flameW, 1.1 * profile.flameH),
    new ti({
      color: 0xffc080,
      transparent: !0,
      opacity: 0.12,
      depthWrite: !1,
      blending: 2,
      side: 2,
    })
  );
  haze.position.set(fox, fireOff.y + 0.45 * profile.flameH, foz);
  root.add(haze);

  Object.assign(CF_fire, {
    buildId,
    profile,
    main,
    ember,
    fill,
    rim,
    emberBed,
    flames,
    smokes,
    sparks,
    sparkArr,
    haze,
    ash,
    bounce,
    logs,
    fireOffset: { x: fox, y: fireOff.y, z: foz },
    fireClearR: clearR,
    age: 0,
    lit: !1,
    fuel: Math.min(1.2, 0.4 + qty * 0.12),
    woodScale: 0.65 + qty * 0.09,
    targetMain: 0,
    targetEmber: 0,
    intensity: 0,
    brightMul: 1.65,
  });
  root.visible = !1;
  return CF_fire;
}
function CF_initSfx(profile) {
  try {
    let ctx =
      (CF_audio && CF_audio.listener && CF_audio.listener.context) ||
      new (window.AudioContext || window.webkitAudioContext)();
    if (CF_sfx && CF_sfx.ctx) CF_stopSfx();
    let master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // brownish noise buffer
    let buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    let data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      let white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    let noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = !0;
    let crackleGain = ctx.createGain();
    crackleGain.gain.value = 0.12 * profile.crackle;
    let filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800 + profile.crackle * 600;
    filter.Q.value = 0.8;
    noise.connect(filter);
    filter.connect(crackleGain);
    crackleGain.connect(master);
    noise.start();

    let roar = ctx.createOscillator();
    roar.type = "sawtooth";
    roar.frequency.value = 55 + profile.roar * 20;
    let roarGain = ctx.createGain();
    roarGain.gain.value = 0.02 * profile.roar;
    let roarFilter = ctx.createBiquadFilter();
    roarFilter.type = "lowpass";
    roarFilter.frequency.value = 180;
    roar.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(master);
    roar.start();

    CF_sfx = {
      ctx,
      master,
      noise,
      crackleGain,
      roar,
      roarGain,
      filter,
      profile,
    };
    if (ctx.state === "suspended") ctx.resume();
  } catch (e) {
    console.warn("CF sfx init", e);
    CF_sfx = null;
  }
}
function CF_stopSfx() {
  if (!CF_sfx) return;
  try {
    CF_sfx.master.gain.value = 0;
    CF_sfx.noise.stop();
    CF_sfx.roar.stop();
  } catch (e) {}
  CF_sfx = null;
}
function CF_updateSfx(intensity, profile, windMag) {
  if (!CF_sfx) return;
  let t = CF_sfx.ctx.currentTime;
  let mode = CF_sfx.restMode;
  let vol = Math.max(0, Math.min(0.55, intensity * 0.45 + windMag * 0.05));
  let crackle = 0.08 * profile.crackle * (0.6 + intensity);
  let roar = 0.015 * profile.roar * (0.5 + intensity * 1.2);
  let filt = 1400 + profile.crackle * 700 + windMag * 400 + intensity * 300;
  if (mode === "sit") {
    vol = Math.min(0.42, intensity * 0.38 + windMag * 0.08);
    crackle *= 1.15;
    roar *= 0.45;
    filt = 1100 + windMag * 250;
  } else if (mode === "sleep") {
    vol = Math.min(0.28, intensity * 0.22 + windMag * 0.06);
    crackle *= 0.7;
    roar *= 0.2;
    filt = 700 + windMag * 120;
  } else if (mode === "stargaze") {
    vol = Math.min(0.22, intensity * 0.12 + windMag * 0.1);
    crackle *= 0.35;
    roar *= 0.12;
    filt = 900 + windMag * 180;
  }
  CF_sfx.master.gain.cancelScheduledValues(t);
  CF_sfx.master.gain.linearRampToValueAtTime(vol, t + 0.08);
  CF_sfx.crackleGain.gain.value = crackle;
  CF_sfx.roarGain.gain.value = roar;
  CF_sfx.filter.frequency.value = filt;
}
function CF_lightFire(buildId, opts) {
  opts = opts || {};
  buildId = buildId || CF_progress.fireBuild || "teepee";
  if (!CF_BUILDS[buildId]) buildId = "teepee";
  CF_progress.fireBuild = buildId;
  let fire = CF_buildFire(buildId);
  let profile = fire.profile;
  fire.root.visible = !0;
  fire.lit = !0;
  fire.age = 0;
  CF_applyFuelFromWood(!0);
  CF_progress.fireLit = !0;
  CF_progress.fireReady = !0;
  CF_save();
  CF_closeFirePanel();
  CF_setFireCta(!1);
  {
    let hint = document.getElementById("hint-overlay");
    if (hint) {
      hint.classList.add("fade-out");
      hint.style.display = "none";
    }
  }
  CF_initSfx(profile);
  try {
    CF_audio &&
      CF_audio.playStack &&
      CF_audio.playStack(fire.root.position, QT);
  } catch (e) {}
  // Camera ease onto the fire is handled by CF_focusCamOnFire (cf-fire-vfx)
  if (typeof CF_ensureBag === "function") CF_ensureBag();
  if (!opts.instant && typeof CF_journalStart === "function")
    CF_journalStart(buildId);
  if (!opts.instant && typeof CF_startLighting === "function") {
    fire.targetMain = 0;
    fire.targetEmber = 0;
    fire.intensity = 0;
    CF_startLighting(fire);
  } else {
    fire.intensity = opts.instant ? 0.92 : 0.2;
    fire.targetMain = 4.2 * profile.oxygen * fire.woodScale;
    fire.targetEmber = 2.2 * fire.woodScale;
    fire.lighting = null;
    if (typeof CF_setRestCta === "function") CF_setRestCta();
  }
}
function CF_updateWind(dt) {
  let t = performance.now() / 1000;
  let wxA = CF_wind.wxAmbient != null ? CF_wind.wxAmbient : 0.25;
  CF_wind.ambient =
    wxA * 0.75 +
    0.12 * Math.sin(t * 0.17) +
    0.08 * Math.sin(t * 0.41);
  if (Math.random() < 0.008 + (CF_wind.wxAmbient || 0) * 0.01)
    CF_wind.gust = 0.5 + Math.random() * (0.5 + (CF_wind.wxAmbient || 0));
  CF_wind.gust *= Math.pow(0.2, dt);
  CF_wind.blow *= Math.pow(0.05, dt);
  if (CF_progress.windBlow > 0.5) CF_wind.blow = 1;
  CF_wind.dir += (Math.sin(t * 0.11) * 0.5 - CF_wind.dir) * 0.02;
  let mag = CF_wind.ambient + CF_wind.gust + CF_wind.blow * 1.2;
  CF_wind.x =
    Math.cos(CF_wind.dir) * mag + (CF_wind.wxX || 0);
  CF_wind.z =
    Math.sin(CF_wind.dir) * mag + (CF_wind.wxZ || 0);
  let el = document.getElementById("cf-wind-meter");
  if (el) el.style.width = Math.min(100, mag * 45) + "%";
  return Math.sqrt(CF_wind.x * CF_wind.x + CF_wind.z * CF_wind.z);
}
function CF_updateFire(dt) {
  let fire = CF_fire;
  if (!fire || !fire.lit) return;
  let profile = fire.profile || CF_BUILDS.teepee;
  fire.age += dt;
  let windMag = CF_updateWind(dt);
  let windEffect = windMag * profile.windCatch;

  let lighting =
    fire.lighting &&
    typeof CF_updateLighting === "function" &&
    CF_updateLighting(fire, dt, windMag, profile);

  let wxMul =
    typeof CF_weatherFireMul === "function" ? CF_weatherFireMul() : 1;

  if (lighting) {
    if (typeof CF_rest !== "undefined" && CF_rest.wx) {
      fire.fuel = Math.max(
        0,
        fire.fuel - CF_rest.wx.rain * dt * 0.02 - CF_rest.wx.snow * dt * 0.01
      );
    }
  } else {
    let burn =
      profile.burn *
      (0.55 + profile.oxygen * 0.35) *
      (0.85 + windEffect * 0.25) *
      wxMul *
      dt *
      0.035;
    if (typeof CF_rest !== "undefined" && CF_rest.wx) {
      fire.fuel = Math.max(
        0,
        fire.fuel - CF_rest.wx.rain * dt * 0.04 - CF_rest.wx.snow * dt * 0.015
      );
    }
    fire.fuel = Math.max(0, fire.fuel - burn);
    if (fire.fuel <= 0.02) {
      fire.intensity *= 0.96;
      fire.targetMain *= 0.95;
      fire.targetEmber *= 0.95;
      if (fire.intensity < 0.04) {
        fire.lit = !1;
        fire.root.visible = !1;
        CF_progress.fireLit = !1;
        CF_stopSfx();
        let how =
          typeof CF_rest !== "undefined" && CF_rest.wx && CF_rest.wx.rain > 0.35
            ? "rain_killed"
            : "burned_out";
        if (typeof CF_journalEnd === "function") CF_journalEnd(how);
        if (typeof CF_exitRest === "function")
          CF_exitRest({ stand: !0, keepStars: !1 });
        CF_save();
        return;
      }
    }
    let fuelMul = Math.pow(Math.max(0.05, fire.fuel), 0.7);
    let oxy = profile.oxygen * (0.75 + windEffect * 0.2);
    let want =
      fuelMul *
      oxy *
      fire.woodScale *
      wxMul *
      (0.75 + 0.25 * Math.sin(fire.age * 2));
    fire.intensity += (want - fire.intensity) * Math.min(1, dt * 2.5);
  }

  let flicker =
    0.82 +
    0.18 * Math.sin(performance.now() / 1000 * (7 + profile.crackle)) +
    0.1 * Math.sin(performance.now() / 1000 * 13) +
    windEffect * 0.12 * Math.sin(performance.now() / 1000 * 19);

  let bright = fire.brightMul || 1.65;
  fire.main.intensity =
    fire.targetMain * fire.intensity * flicker * profile.flameH * bright;
  fire.ember.intensity =
    fire.targetEmber * fire.intensity * (0.9 + 0.2 * flicker) * bright * 0.85;
  fire.fill.intensity = fire.main.intensity * 0.55;
  if (fire.rim)
    fire.rim.intensity = fire.main.intensity * 0.4 * (0.85 + 0.15 * flicker);
  if (fire.emberBed && fire.emberBed.material)
    fire.emberBed.material.opacity = Math.min(
      1,
      0.35 + fire.intensity * 0.7 * flicker
    );
  fire.main.position.x = CF_wind.x * 0.05 * profile.windCatch;
  fire.main.position.z = CF_wind.z * 0.05 * profile.windCatch;
  fire.main.visible = fire.main.intensity > 0.03;

  let leanX = CF_wind.x * 0.12 * profile.windCatch;
  let leanZ = CF_wind.z * 0.12 * profile.windCatch;
  let n = performance.now() / 1000;
  for (let f of fire.flames) {
    let i =
      1 +
      0.28 * Math.sin(n * (5.5 + profile.crackle) + f.phase) +
      0.18 * Math.sin(n * 11 + f.phase * 1.7) +
      windEffect * 0.2;
    let hScale = profile.flameH * fire.intensity * i * (0.85 + fire.fuel * 0.3);
    let wScale =
      profile.flameW *
      (0.9 + 0.2 * Math.sin(n * 8 + f.phase)) *
      (0.7 + fire.intensity * 0.5);
    f.mesh.scale.set(f.baseSX * wScale, f.baseSY * hScale, 1);
    f.mesh.position.x = f.baseX + leanX + Math.sin(n * 3 + f.phase) * 0.01;
    f.mesh.position.z = f.baseZ + leanZ;
    f.mesh.position.y = f.baseY * (0.85 + fire.intensity * 0.4) + 0.03 * Math.sin(n * 5 + f.phase);
    f.mesh.lookAt($T.position);
    f.mesh.material.opacity = Math.min(
      1,
      (f.core ? 0.55 : 0.4) +
        fire.intensity * 0.65 +
        0.12 * Math.sin(n * 9 + f.phase)
    );
  }
  if (fire.bounce && fire.bounce.material) {
    fire.bounce.material.opacity =
      0.04 + fire.intensity * 0.12 * (0.4 + (1 - (CF_state().day || 0)) * 0.6);
  }
  if (fire.haze) {
    fire.haze.position.x = leanX * 1.4;
    fire.haze.position.z = leanZ * 1.4;
    fire.haze.lookAt($T.position);
    fire.haze.material.opacity = 0.06 + fire.intensity * 0.14 + windEffect * 0.03;
  }
  for (let s of fire.smokes) {
    s.mesh.position.y += s.speed * profile.smoke * dt * (0.8 + windEffect);
    s.mesh.position.x += CF_wind.x * 0.15 * dt;
    s.mesh.position.z += CF_wind.z * 0.15 * dt;
    s.mesh.lookAt($T.position);
    s.mesh.material.opacity =
      0.12 * profile.smoke * fire.intensity * (0.5 + 0.5 * Math.sin(n + s.phase));
    if (s.mesh.position.y > 2.2) {
      s.mesh.position.y = 0.5;
      s.mesh.position.x = (Math.random() - 0.5) * 0.1;
      s.mesh.position.z = (Math.random() - 0.5) * 0.1;
    }
  }
  let arr = fire.sparkArr;
  let sparkRate = profile.spark * fire.intensity;
  for (let i = 0; i < arr.length; i += 3) {
    let id = i / 3 + n * (1.2 + sparkRate);
    let rise = (id * 0.31 * sparkRate) % 1.25;
    arr[i] = Math.sin(id * 2.7) * 0.12 * profile.flameW + leanX * rise * 2;
    arr[i + 1] = 0.12 + rise * (0.7 + profile.flameH * 0.5);
    arr[i + 2] = Math.cos(id * 2.1) * 0.12 * profile.flameW + leanZ * rise * 2;
  }
  fire.sparks.geometry.attributes.position.needsUpdate = !0;
  fire.sparks.material.opacity = Math.min(1, 0.4 + sparkRate * 0.5);

  CF_updateSfx(fire.intensity, profile, windMag);
  if ((fire.age * 2) % 1 < dt * 2) CF_syncHUD();
}
function CF_restorePile(e, t, n) {
  if (!n || CF_progress.stacks <= 0) return Promise.resolve();
  let r = Math.min(14, Math.max(6, CF_progress.stackPieces || 8));
  CF_restoring = !0;
  let i = [];
  for (let a = 0; a < r; a++) {
    let { mesh: o } = ow(n.side, n.top, n.inner);
    o.userData.isFirewood = !0;
    o.position.set(
      (Math.random() - 0.5) * 0.4,
      cd + 0.4 + Math.random() * 0.2,
      (Math.random() - 0.5) * 0.4
    );
    QT.add(o);
    i.push(o);
  }
  return new Promise((n) => {
    t.startStacking(
      i,
      () => {},
      () => {
        CF_restoring = !1;
        n();
      }
    );
  });
}
function CF_boot(e, t, n, r) {
  CF_game = e;
  CF_pile = t;
  CF_mats = n;
  CF_audio = r;
  CF_load();
  let i = new URLSearchParams(location.search);
  if (!CF_progress.timeMode && i.get("time")) {
    let a = i.get("time");
    if (a === "day" || a === "dusk" || a === "night") CF_progress.timeMode = a;
  }
  if (!CF_progress.woodQty) CF_progress.woodQty = 4;
  CF_bindUI();
  CF_syncHUD();
  if (i.get("fire") === "1") {
    CF_progress.fireReady = !0;
    CF_progress.stacks = Math.max(1, CF_progress.stacks);
  }
  (async () => {
    if (CF_progress.stacks > 0) await CF_restorePile(e, t, n);
    if (CF_progress.fireLit) {
      CF_lightFire(CF_progress.fireBuild || "teepee", { instant: !0 });
      // If instant light failed (missing mats / race), fall back to CTA
      if (!CF_fireActuallyLit()) {
        CF_progress.fireLit = !1;
        CF_save();
        CF_showFirePrompt();
      }
    } else if (CF_progress.fireReady) CF_showFirePrompt();
    e.spawnLog();
  })();
}
function CF_tick() {
  let e = CF_state(),
    t = e.day,
    n = e.night,
    r = e.twilight,
    i = { r: 0.02, g: 0.03, b: 0.07 },
    a = { r: 0.55, g: 0.72, b: 0.92 },
    o = { r: 0.72, g: 0.38, b: 0.22 },
    s = CF_mix(i, a, t);
  s = CF_mix(s, o, r * (1 - Math.abs(t - 0.5) * 0.4));
  let c = { r: 0.25, g: 0.32, b: 0.55 },
    l = { r: 1, g: 0.95, b: 0.8 },
    u = { r: 1, g: 0.55, b: 0.28 },
    d = CF_mix(c, l, t);
  d = CF_mix(d, u, r * 0.85);
  let f = { r: 0.08, g: 0.1, b: 0.18 },
    p = { r: 0.73, g: 0.85, b: 1 },
    m = { r: 0.55, g: 0.35, b: 0.28 },
    h = CF_mix(f, p, t);
  h = CF_mix(h, m, r * 0.7);
  let g = -8 + t * 38 + r * 6,
    v = 120 + (1 - t) * 40,
    _ = (g * Math.PI) / 180,
    y = (v * Math.PI) / 180;
  QT.background = new Gn(s.r, s.g, s.b);
  QT.fog &&
    (QT.fog.color.setRGB(
      Math.min(1, s.r + (typeof CF_rest !== "undefined" && CF_rest.wx ? CF_rest.wx.wet * 0.04 : 0)),
      Math.min(1, s.g + (typeof CF_rest !== "undefined" && CF_rest.wx ? CF_rest.wx.wet * 0.03 : 0)),
      Math.min(1, s.b + (typeof CF_rest !== "undefined" && CF_rest.wx ? CF_rest.wx.fog * 0.05 : 0))
    ),
    QT.fog.isFogExp2 &&
      (QT.fog.density =
        typeof CF_weatherFogDensity === "function"
          ? CF_weatherFogDensity(n)
          : 0.018 + n * 0.03));
  tE.color.setRGB(d.r, d.g, d.b);
  tE.intensity = 0.15 + t * 3.85 + r * 0.55;
  tE.position.set(
    Math.cos(y) * Math.cos(_) * 8,
    Math.sin(_) * 8,
    Math.sin(y) * Math.cos(_) * 8
  );
  tE.visible = g > -2;
  CF_amb &&
    (CF_amb.color.setRGB(h.r, h.g, h.b),
    (CF_amb.intensity = 0.25 + t * 1.75));
  // Warm exposure bump when fire is strong at night / resting
  let warmth =
    typeof CF_restWarmthFactor === "function" ? CF_restWarmthFactor() : 0;
  let fireGlow =
    CF_fire && CF_fire.lit
      ? CF_fire.intensity * (0.2 + warmth * 0.35) * (1 - t * 0.7)
      : 0;
  ZT.toneMappingExposure = 0.75 + t * 0.35 + fireGlow;
  if (CF_fire && CF_fire.lit && warmth > 0.05) {
    CF_fire.fill.intensity =
      CF_fire.main.intensity * (0.35 + warmth * 0.55);
  }
  let b = e.needsHeadlamp ? Math.min(1, n * 1.35) * 3.4 : 0,
    x = e.needsHeadlamp ? n * 0.55 : 0;
  if (CF_fire && CF_fire.lit && CF_fire.intensity > 0.3) {
    b *= 0.55 - warmth * 0.35;
    x *= 0.55 - warmth * 0.3;
  }
  if (typeof CF_rest !== "undefined" && CF_rest.mode === "stargaze") {
    b *= 0.15;
    x *= 0.15;
  }
  // Soft headlamp ramp with sky — avoids pops on day/dusk/night flips
  CF_head.spot.intensity += (b - CF_head.spot.intensity) * 0.055;
  CF_head.fill.intensity += (x - CF_head.fill.intensity) * 0.055;
  CF_head.spot.visible = CF_head.spot.intensity > 0.02;
  CF_head.fill.visible = CF_head.fill.intensity > 0.02;
  let S = new z();
  $T.getWorldDirection(S);
  let w = new z();
  $T.getWorldPosition(w);
  CF_head.target.position.copy(w).addScaledVector(S, 3.5);
  CF_head.target.updateMatrixWorld();
}
function wE() {
  requestAnimationFrame(wE);
  let e = performance.now(),
    t = (e - CE) / 1e3;
  CE = e;
  let n = Math.min(t, 0.05);
  eE.update();
  lE.update(n);
  gE.update(n);
  xE.update(n);
  kd();
  iE.update(n);
  _E.update();
  if (typeof CF_updateClock === "function") CF_updateClock(n);
  CF_updateSkySmooth(n);
  CF_tick();
  CF_updateFire(n);
  if (typeof CF_updateRest === "function") CF_updateRest(n);
  // After orbit/rest may write the camera, finish light-campfire focus on top
  if (typeof CF_updateCamFocus === "function") CF_updateCamFocus(n);
  // haptic pulse when blow fans a living flame
  if (
    CF_progress.windBlow > 0.5 &&
    CF_fire &&
    CF_fire.lit &&
    CF_fire.intensity > 0.2
  ) {
    if (!CF_fire._blowBuzz || performance.now() - CF_fire._blowBuzz > 420) {
      CF_fire._blowBuzz = performance.now();
      if (typeof CF_haptic === "function") CF_haptic(6);
    }
  }
  oE.render();
}
wE();

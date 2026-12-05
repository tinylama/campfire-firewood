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
var CF_SAVE_KEY = "campfire-firewood-v1",
  CF_progress = {
    cuts: 0,
    stacks: 0,
    stackPieces: 0,
    fireReady: !1,
    fireLit: !1,
    timeMode: null,
    headlampOn: !1,
    updatedAt: 0,
  },
  CF_fire = null,
  CF_game = null,
  CF_pile = null,
  CF_mats = null,
  CF_audio = null,
  CF_restoring = !1;
function CF_load() {
  try {
    let e = localStorage.getItem(CF_SAVE_KEY);
    if (!e) return;
    let t = JSON.parse(e);
    t &&
      typeof t == "object" &&
      (CF_progress = {
        cuts: t.cuts | 0,
        stacks: t.stacks | 0,
        stackPieces: t.stackPieces | 0,
        fireReady: !!t.fireReady,
        fireLit: !!t.fireLit,
        timeMode: t.timeMode || null,
        headlampOn: !!t.headlampOn,
        updatedAt: t.updatedAt | 0,
      });
  } catch (e) {
    console.warn("CF save load failed", e);
  }
}
function CF_save() {
  try {
    CF_progress.updatedAt = Date.now();
    CF_progress.headlampOn = !!CF_state().needsHeadlamp;
    localStorage.setItem(CF_SAVE_KEY, JSON.stringify(CF_progress));
  } catch (e) {
    console.warn("CF save failed", e);
  }
  CF_syncHUD();
}
function CF_resetSave() {
  try {
    localStorage.removeItem(CF_SAVE_KEY);
  } catch (e) {}
  location.reload();
}
function CF_setFireCta(show) {
  let e = document.getElementById("fire-action");
  if (!e) return;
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
function CF_syncTimeButtons() {
  let e = CF_progress.timeMode || "auto";
  document.querySelectorAll(".cf-time-btn").forEach((t) => {
    let n = t.getAttribute("data-time") || "auto";
    t.setAttribute("aria-pressed", n === e ? "true" : "false");
  });
}
function CF_syncHUD() {
  let e = document.getElementById("cf-progress");
  if (e) {
    e.textContent = CF_progress.fireLit
      ? "Campfire lit"
      : CF_progress.fireReady && !CF_progress.fireLit
        ? "Wood stacked · light the campfire"
        : CF_progress.stacks > 0
          ? "Stacked " + CF_progress.stacks + " · cuts " + CF_progress.cuts
          : CF_progress.cuts > 0
            ? "Cuts " + CF_progress.cuts
            : "Split wood to begin";
  }
  CF_syncTimeButtons();
  CF_setFireCta(!!(CF_progress.fireReady && !CF_progress.fireLit));
}
function CF_tap(el, fn) {
  if (!el) return;
  let last = 0;
  let run = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.type === "pointerup" && ev.button != null && ev.button !== 0) return;
    let now = Date.now();
    if (now - last < 350) return;
    last = now;
    fn(ev);
  };
  el.addEventListener("pointerup", run);
  el.addEventListener("click", run);
}
function CF_bindUI() {
  CF_tap(document.getElementById("fire-action"), () => CF_lightFire());
  CF_tap(document.getElementById("cf-reset"), () => {
    if (window.confirm("Reset firewood progress?")) CF_resetSave();
  });
  document.querySelectorAll(".cf-time-btn").forEach((btn) => {
    CF_tap(btn, () => {
      let mode = btn.getAttribute("data-time") || "auto";
      CF_progress.timeMode = mode === "auto" ? null : mode;
      CF_syncTimeButtons();
      CF_save();
    });
  });
  CF_syncTimeButtons();
}
function CF_state() {
  // Prefer explicit UI/save choice over a sticky ?time= query once the user picks a mode.
  let e =
    CF_progress.timeMode ||
    new URLSearchParams(location.search).get("time");
  if (e === "night")
    return { day: 0, night: 1, twilight: 0, needsHeadlamp: !0 };
  if (e === "dusk")
    return { day: 0.35, night: 0.65, twilight: 0.9, needsHeadlamp: !0 };
  if (e === "day")
    return { day: 1, night: 0, twilight: 0, needsHeadlamp: !1 };
  let t = new Date(),
    n = t.getHours() + t.getMinutes() / 60 + t.getSeconds() / 3600,
    r = CF_dayAmount(n),
    i = 0;
  return (
    n >= 5 && n < 7
      ? (i = 1 - Math.abs(n - 6) / 1)
      : n >= 17.5 && n < 20 && (i = 1 - Math.abs(n - 18.75) / 1.25),
    (i = Math.max(0, Math.min(1, i))),
    { day: r, night: 1 - r, twilight: i, needsHeadlamp: 1 - r > 0.35 }
  );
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
  // Allow a later stack cycle to count again after the next log finishes splitting.
  setTimeout(() => {
    CF_progress._stackGate = !1;
  }, 800);
}
function CF_showFirePrompt() {
  if (CF_progress.fireLit) return;
  CF_progress.fireReady = !0;
  CF_setFireCta(!0);
  let e = document.getElementById("cf-progress");
  e && (e.textContent = "Wood stacked · light the campfire");
  let t = document.getElementById("hint-overlay");
  if (t && !t.classList.contains("fade-out")) {
    let n = t.querySelector(".hint-action");
    n && (n.textContent = "Light the campfire");
  }
}
function CF_firePos() {
  // Mid-gap of the woodpile arc (open clearing), outside the stack radius.
  let e = (255 * Math.PI) / 180,
    t = 72 * ld;
  return new z(Math.cos(e) * t, cd + 0.02, Math.sin(e) * t);
}
function CF_makeFlameMat() {
  let e = document.createElement("canvas");
  e.width = 64;
  e.height = 128;
  let t = e.getContext("2d"),
    n = t.createRadialGradient(32, 100, 4, 32, 55, 48);
  n.addColorStop(0, "rgba(255,250,220,1)");
  n.addColorStop(0.22, "rgba(255,180,50,0.95)");
  n.addColorStop(0.5, "rgba(255,80,12,0.6)");
  n.addColorStop(1, "rgba(20,0,0,0)");
  t.fillStyle = n;
  t.fillRect(0, 0, 64, 128);
  let r = new rn(e);
  r.needsUpdate = !0;
  return new ti({
    map: r,
    transparent: !0,
    depthWrite: !1,
    blending: 2,
    side: 2,
  });
}
function CF_buildFire() {
  if (CF_fire) return CF_fire;
  let e = new Rn(),
    t = CF_firePos();
  e.position.copy(t);
  let n = new No(16745760, 0, 4.5, 2);
  n.position.set(0, 0.35, 0);
  e.add(n);
  let r = new No(16730624, 0, 2.2, 2);
  r.position.set(0.05, 0.12, 0);
  e.add(r);
  let i = CF_makeFlameMat(),
    a = [];
  for (let t = 0; t < 5; t++) {
    let n = new pi(new Ta(0.28 + t * 0.05, 0.55 + t * 0.12), i.clone());
    n.position.set(
      (Math.random() - 0.5) * 0.12,
      0.2 + t * 0.04,
      (Math.random() - 0.5) * 0.12
    );
    n.frustumCulled = !1;
    e.add(n);
    a.push({
      mesh: n,
      phase: Math.random() * Math.PI * 2,
      baseY: n.position.y,
      baseSX: n.scale.x,
      baseSY: n.scale.y,
    });
  }
  let o = new wa(0.045, 0.07, 0.42, 8);
  o.translate(0, 0.21, 0);
  let s = new Fa({ color: 0x2a1810, roughness: 1, metalness: 0 });
  for (let t = 0; t < 5; t++) {
    let n = new pi(o, s),
      r = (t / 5) * Math.PI * 2;
    n.position.set(Math.cos(r) * 0.11, 0, Math.sin(r) * 0.11);
    n.rotation.z = (Math.random() - 0.5) * 0.35;
    n.rotation.x = Math.PI / 2 + (Math.random() - 0.5) * 0.2;
    n.castShadow = !0;
    e.add(n);
  }
  let l = new Vr(),
    u = new Float32Array(180);
  l.setAttribute("position", new Er(u, 3));
  let d = new pa(
    l,
    new ca({
      color: 16757320,
      size: 0.035,
      transparent: !0,
      depthWrite: !1,
      blending: 2,
      opacity: 0.9,
    })
  );
  e.add(d);
  e.visible = !1;
  QT.add(e);
  CF_fire = {
    root: e,
    main: n,
    ember: r,
    flames: a,
    sparks: d,
    sparkArr: u,
    age: 0,
    lit: !1,
    targetMain: 0,
    targetEmber: 0,
  };
  return CF_fire;
}
function CF_lightFire() {
  if (CF_progress.fireLit && CF_fire && CF_fire.lit) return;
  let e = CF_buildFire();
  e.root.visible = !0;
  e.lit = !0;
  e.age = 0;
  e.targetMain = 3.2;
  e.targetEmber = 1.35;
  CF_progress.fireLit = !0;
  CF_progress.fireReady = !0;
  CF_save();
  CF_syncHUD();
  try {
    CF_audio &&
      CF_audio.playStack &&
      CF_audio.playStack(e.root.position, QT);
  } catch (t) {}
  CF_setFireCta(!1);
}
function CF_updateFire(e) {
  let t = CF_fire;
  if (!t || !t.lit) return;
  t.age += e;
  let n = performance.now() / 1000,
    r = 0.85 + 0.25 * Math.sin(n * 7.3) + 0.12 * Math.sin(n * 13.1);
  t.main.intensity += (t.targetMain * r - t.main.intensity) * 0.15;
  t.ember.intensity +=
    (t.targetEmber * (0.9 + 0.2 * Math.sin(n * 5.1)) - t.ember.intensity) *
    0.12;
  t.main.visible = t.main.intensity > 0.02;
  for (let e of t.flames) {
    let i =
      1 +
      0.35 * Math.sin(n * 6 + e.phase) +
      0.2 * Math.sin(n * 11 + e.phase * 1.7);
    e.mesh.scale.set(
      e.baseSX * (0.85 + 0.3 * Math.sin(n * 8 + e.phase)),
      e.baseSY * i,
      1
    );
    e.mesh.position.y = e.baseY + 0.04 * Math.sin(n * 5 + e.phase);
    e.mesh.lookAt($T.position);
    e.mesh.material.opacity =
      0.65 + 0.3 * Math.sin(n * 9 + e.phase);
  }
  let i = t.sparkArr;
  for (let e = 0; e < i.length; e += 3) {
    let a = e / 3 + n;
    i[e] = Math.sin(a * 3.1) * 0.18;
    i[e + 1] = 0.15 + ((a * 0.35) % 1.1);
    i[e + 2] = Math.cos(a * 2.7) * 0.18;
  }
  t.sparks.geometry.attributes.position.needsUpdate = !0;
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
  // Seed timeMode from URL only when save has no preference yet.
  if (!CF_progress.timeMode && i.get("time")) {
    let a = i.get("time");
    if (a === "day" || a === "dusk" || a === "night") CF_progress.timeMode = a;
  }
  CF_bindUI();
  CF_syncHUD();
  CF_buildFire();
  if (i.get("fire") === "1") {
    CF_progress.fireReady = !0;
    CF_progress.stacks = Math.max(1, CF_progress.stacks);
  }
  (async () => {
    if (CF_progress.stacks > 0) await CF_restorePile(e, t, n);
    if (CF_progress.fireLit) CF_lightFire();
    else if (CF_progress.fireReady) CF_showFirePrompt();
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
    (QT.fog.color.setRGB(s.r, s.g, s.b),
    QT.fog.isFogExp2 && (QT.fog.density = 0.018 + n * 0.03));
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
  ZT.toneMappingExposure = 0.75 + t * 0.35;
  let b = e.needsHeadlamp ? Math.min(1, n * 1.35) * 3.4 : 0,
    x = e.needsHeadlamp ? n * 0.55 : 0;
  CF_head.spot.intensity += (b - CF_head.spot.intensity) * 0.1;
  CF_head.fill.intensity += (x - CF_head.fill.intensity) * 0.1;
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
  CF_tick();
  CF_updateFire(n);
  oE.render();
}
wE();

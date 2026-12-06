/* Forest ambience, stream scenery/audio, quiet milestones — relaxing only */
var CF_MILESTONES_KEY = "campfire-firewood-milestones-v1",
  CF_milestones = {
    first_fire: null,
    first_storm: null,
    first_night_slept: null,
  },
  CF_fxAmb = {
    ctx: null,
    master: null,
    forestGain: null,
    streamGain: null,
    windGain: null,
    birdTimer: 0,
    nightGain: null,
    nodes: null,
  },
  CF_stream = null;

function CF_loadMilestones() {
  try {
    let raw = localStorage.getItem(CF_MILESTONES_KEY);
    if (!raw) return;
    let t = JSON.parse(raw);
    if (t && typeof t === "object")
      CF_milestones = Object.assign(CF_milestones, t);
  } catch (e) {}
}
function CF_saveMilestones() {
  try {
    localStorage.setItem(CF_MILESTONES_KEY, JSON.stringify(CF_milestones));
  } catch (e) {}
}
function CF_noteMilestone(id) {
  if (!id || CF_milestones[id]) return !1;
  CF_milestones[id] = Date.now();
  CF_saveMilestones();
  CF_renderMilestones();
  CF_flashMilestone(id);
  return !0;
}
function CF_milestoneLabel(id) {
  return (
    {
      first_fire: "First fire lit",
      first_storm: "Weathered a storm",
      first_night_slept: "Slept through the night",
    }[id] || id
  );
}
function CF_flashMilestone(id) {
  let el = document.getElementById("cf-moment-chip");
  if (!el) return;
  el.textContent = CF_milestoneLabel(id);
  el.classList.add("is-visible");
  clearTimeout(CF_flashMilestone._t);
  CF_flashMilestone._t = setTimeout(() => {
    el.classList.remove("is-visible");
  }, 4200);
}
function CF_renderMilestones() {
  let list = document.getElementById("cf-moments-list");
  if (!list) return;
  CF_loadMilestones();
  let order = ["first_fire", "first_storm", "first_night_slept"];
  let any = order.some((k) => CF_milestones[k]);
  if (!any) {
    list.innerHTML =
      '<div class="cf-journal-empty">Quiet moments will appear here — no scores, just memories.</div>';
    return;
  }
  list.innerHTML = order
    .map((k) => {
      let ts = CF_milestones[k];
      if (!ts)
        return (
          '<article class="cf-journal-item cf-moment-locked"><div class="cf-journal-item-title">' +
          CF_milestoneLabel(k) +
          '</div><div class="cf-journal-item-meta">Not yet</div></article>'
        );
      let when = new Date(ts).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
      return (
        '<article class="cf-journal-item"><div class="cf-journal-item-title">' +
        CF_milestoneLabel(k) +
        '</div><div class="cf-journal-item-meta">' +
        when +
        "</div></article>"
      );
    })
    .join("");
}
function CF_openMoments() {
  let p = document.getElementById("cf-moments");
  if (!p) return;
  CF_renderMilestones();
  p.classList.add("is-visible");
  p.setAttribute("aria-hidden", "false");
  CF_collapseMenu(!0);
}
function CF_closeMoments() {
  let p = document.getElementById("cf-moments");
  if (!p) return;
  p.classList.remove("is-visible");
  p.setAttribute("aria-hidden", "true");
}

function CF_ensureAmbCtx() {
  if (CF_fxAmb.ctx) return CF_fxAmb.ctx;
  try {
    let ctx =
      (CF_sfx && CF_sfx.ctx) ||
      (CF_audio && CF_audio.listener && CF_audio.listener.context) ||
      new (window.AudioContext || window.webkitAudioContext)();
    let master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
    // forest bed
    let buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    let d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      let white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 2.8;
    }
    let forestSrc = ctx.createBufferSource();
    forestSrc.buffer = buf;
    forestSrc.loop = !0;
    let forestFilter = ctx.createBiquadFilter();
    forestFilter.type = "bandpass";
    forestFilter.frequency.value = 1200;
    forestFilter.Q.value = 0.6;
    let forestGain = ctx.createGain();
    forestGain.gain.value = 0.12;
    forestSrc.connect(forestFilter);
    forestFilter.connect(forestGain);
    forestGain.connect(master);
    forestSrc.start();

    // wind layer
    let windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = !0;
    let windFilter = ctx.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 500;
    let windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    // stream layer — brighter water noise
    let streamBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    let sd = streamBuf.getChannelData(0);
    last = 0;
    for (let i = 0; i < sd.length; i++) {
      let white = Math.random() * 2 - 1;
      last = (last + 0.05 * white) / 1.05;
      sd[i] = last * 4.5 + white * 0.08;
    }
    let streamSrc = ctx.createBufferSource();
    streamSrc.buffer = streamBuf;
    streamSrc.loop = !0;
    let streamFilter = ctx.createBiquadFilter();
    streamFilter.type = "bandpass";
    streamFilter.frequency.value = 2400;
    streamFilter.Q.value = 0.7;
    let streamGain = ctx.createGain();
    streamGain.gain.value = 0.08;
    streamSrc.connect(streamFilter);
    streamFilter.connect(streamGain);
    streamGain.connect(master);
    streamSrc.start();

    // soft night bed
    let nightGain = ctx.createGain();
    nightGain.gain.value = 0;
    let nightOsc = ctx.createOscillator();
    nightOsc.type = "sine";
    nightOsc.frequency.value = 180;
    let nightLfo = ctx.createOscillator();
    nightLfo.frequency.value = 0.15;
    let nightLfoGain = ctx.createGain();
    nightLfoGain.gain.value = 40;
    nightLfo.connect(nightLfoGain);
    nightLfoGain.connect(nightOsc.frequency);
    let nightFilter = ctx.createBiquadFilter();
    nightFilter.type = "lowpass";
    nightFilter.frequency.value = 400;
    nightOsc.connect(nightFilter);
    nightFilter.connect(nightGain);
    nightGain.connect(master);
    nightOsc.start();
    nightLfo.start();

    CF_fxAmb = {
      ctx,
      master,
      forestGain,
      forestFilter,
      windGain,
      windFilter,
      streamGain,
      streamFilter,
      nightGain,
      birdTimer: 0,
      nodes: { forestSrc, windSrc, streamSrc, nightOsc },
    };
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch (e) {
    console.warn("CF ambience", e);
    return null;
  }
}

function CF_chirpBird() {
  if (!CF_fxAmb.ctx) return;
  try {
    let ctx = CF_fxAmb.ctx;
    let t = ctx.currentTime;
    let o = ctx.createOscillator();
    let g = ctx.createGain();
    o.type = "sine";
    let f0 = 1800 + Math.random() * 1400;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.3, t + 0.08);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.04, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g);
    g.connect(CF_fxAmb.master);
    o.start(t);
    o.stop(t + 0.25);
  } catch (e) {}
}

function CF_updateAmbience(dt) {
  if (!CF_ensureAmbCtx()) return;
  let st = typeof CF_state === "function" ? CF_state() : { day: 1, night: 0 };
  let wx =
    typeof CF_rest !== "undefined" && CF_rest.wx
      ? CF_rest.wx
      : { kind: "clear", rain: 0, windMs: 2, cover: 0 };
  let kind = wx.kind || "clear";
  let t = CF_fxAmb.ctx.currentTime;
  // forest bed: louder by day / clear; quieter in heavy rain/snow
  let forest =
    0.06 +
    st.day * 0.1 -
    (kind === "rain" ? 0.05 : 0) -
    (kind === "snow" ? 0.04 : 0) -
    (kind === "fog" ? 0.03 : 0);
  forest = Math.max(0.02, forest);
  // Longer crossfades so weather/zone shifts don't pop
  let fade = 1.15;
  let zone =
    typeof CF_rest !== "undefined" && CF_rest.zone ? CF_rest.zone : "explore";
  CF_fxAmb.forestGain.gain.linearRampToValueAtTime(forest, t + fade);
  CF_fxAmb.forestFilter.frequency.linearRampToValueAtTime(
    kind === "wind" ? 900 : 1200 + st.day * 400,
    t + fade
  );
  // wind layer tracks weather wind
  let windVol = Math.min(
    0.28,
    ((wx.windMs || 2) / 18) * 0.22 + (kind === "wind" ? 0.1 : 0)
  );
  if (zone === "sleep") windVol *= 0.7;
  if (zone === "sky") windVol *= 0.85;
  CF_fxAmb.windGain.gain.linearRampToValueAtTime(windVol, t + fade * 0.9);
  CF_fxAmb.windFilter.frequency.value = 350 + (wx.windMs || 2) * 40;
  // stream: always present, a bit louder when wet/rain; softer when sitting close
  let stream =
    0.06 +
    (kind === "rain" ? 0.05 : 0) +
    (kind === "fog" ? 0.02 : 0) +
    (zone === "sleep" ? 0.04 : zone === "fire" ? -0.015 : 0);
  stream = Math.max(0.03, stream);
  CF_fxAmb.streamGain.gain.linearRampToValueAtTime(stream, t + fade);
  // night soft bed
  CF_fxAmb.nightGain.gain.linearRampToValueAtTime(
    st.night * 0.035 * (kind === "clear" || kind === "cloudy" ? 1 : 0.4),
    t + fade
  );
  // birds by day in fair weather
  CF_fxAmb.birdTimer -= dt;
  if (
    CF_fxAmb.birdTimer <= 0 &&
    st.day > 0.35 &&
    (kind === "clear" || kind === "cloudy") &&
    (wx.rain || 0) < 0.1
  ) {
    CF_chirpBird();
    CF_fxAmb.birdTimer = 2.5 + Math.random() * 6;
  } else if (CF_fxAmb.birdTimer <= 0) {
    CF_fxAmb.birdTimer = 4 + Math.random() * 4;
  }

  // milestones: storm
  if (
    (kind === "rain" || kind === "snow") &&
    ((wx.precip || 0) > 0.15 || (wx.rain || 0) > 0.35 || (wx.snow || 0) > 0.35)
  ) {
    CF_noteMilestone("first_storm");
  }
}

function CF_ensureStream() {
  if (CF_stream) return CF_stream;
  let g = new Rn();
  // Wider creek bed — dark wet earth + pebble banks
  let bed = new pi(
    new Ta(4.6, 0.85),
    new Fa({ color: 0x2a2418, roughness: 1, metalness: 0 })
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = cd + 0.004;
  g.add(bed);
  // Banks (slightly raised strips either side)
  let bankMat = new Fa({ color: 0x3a3224, roughness: 0.98, metalness: 0 });
  for (let side of [-1, 1]) {
    let bank = new pi(new Ta(4.4, 0.22), bankMat);
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(0, cd + 0.028, side * 0.42);
    g.add(bank);
  }
  // Deeper translucent water + brighter highlight ribbon
  let waterMat = new ti({
    color: 0x2a6574,
    transparent: !0,
    opacity: 0.62,
    depthWrite: !1,
  });
  let water = new pi(new Ta(4.2, 0.48), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = cd + 0.018;
  g.add(water);
  // Second depth tint for more realistic water body
  let depth = new pi(
    new Ta(3.9, 0.32),
    new ti({
      color: 0x163843,
      transparent: !0,
      opacity: 0.28,
      depthWrite: !1,
    })
  );
  depth.rotation.x = -Math.PI / 2;
  depth.position.y = cd + 0.014;
  g.add(depth);
  let gloss = new pi(
    new Ta(3.6, 0.12),
    new ti({
      color: 0xb6e4f2,
      transparent: !0,
      opacity: 0.24,
      depthWrite: !1,
      blending: 2,
    })
  );
  gloss.rotation.x = -Math.PI / 2;
  gloss.position.y = cd + 0.026;
  g.add(gloss);
  // Soft sparkle points on water
  let n = 64;
  let pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 4.0;
    pos[i * 3 + 1] = 0.03;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 0.38;
  }
  let geo = new Vr();
  geo.setAttribute("position", new Er(pos, 3));
  let sparkle = new pa(
    geo,
    new ca({
      color: 0xd8f4ff,
      size: 0.035,
      transparent: !0,
      depthWrite: !1,
      blending: 2,
      opacity: 0.6,
    })
  );
  sparkle.position.y = cd + 0.028;
  g.add(sparkle);
  // Scattered bank stones (simple low spheres) — keep clear of water center
  let stoneMat = new Fa({ color: 0x5a5348, roughness: 0.92, metalness: 0.05 });
  for (let i = 0; i < 10; i++) {
    let s = 0.04 + Math.random() * 0.07;
    let stone = new pi(new wa(s * 0.7, s, s * 1.2, 5), stoneMat);
    let side = i % 2 === 0 ? -1 : 1;
    stone.position.set(
      (Math.random() - 0.5) * 3.6,
      cd + s * 0.35,
      side * (0.38 + Math.random() * 0.22)
    );
    stone.rotation.z = Math.random() * 0.6;
    stone.castShadow = !0;
    g.add(stone);
  }
  // Place stream well away from the fire clearing — not beside it.
  // Fire sits at ~255° / 72*ld; stream opposite-ish and farther out.
  let fireAng = (255 * Math.PI) / 180;
  let fireDist = 72 * ld;
  let ang = fireAng + Math.PI * 0.92; // nearly opposite the fire azimuth
  let dist = fireDist * 1.65; // clearly outside the fire ring
  let sx = Math.cos(ang) * dist;
  let sz = Math.sin(ang) * dist;
  // Enforce minimum separation so fire and stream never read as neighbors
  let fp = CF_firePos();
  let dx = sx - fp.x,
    dz = sz - fp.z;
  let sep = Math.sqrt(dx * dx + dz * dz);
  let minSep = fireDist * 1.35;
  if (sep < minSep && sep > 1e-4) {
    let scale = minSep / sep;
    sx = fp.x + dx * scale;
    sz = fp.z + dz * scale;
  }
  g.position.set(sx, 0, sz);
  g.rotation.y = ang + Math.PI / 2;
  QT.add(g);
  CF_stream = { root: g, water, gloss, sparkle, pos, phase: 0 };
  return CF_stream;
}

function CF_updateStream(dt) {
  let s = CF_ensureStream();
  s.phase += dt;
  // gentle shimmer + gloss drift
  s.water.material.opacity = 0.48 + 0.1 * Math.sin(s.phase * 1.7);
  if (s.gloss && s.gloss.material) {
    s.gloss.material.opacity = 0.14 + 0.12 * Math.sin(s.phase * 2.3 + 0.4);
    s.gloss.position.x = Math.sin(s.phase * 0.35) * 0.15;
  }
  let arr = s.pos;
  for (let i = 0; i < arr.length; i += 3) {
    arr[i] += dt * (0.18 + 0.06 * Math.sin(s.phase + i * 0.01));
    if (arr[i] > 2.0) arr[i] = -2.0;
    arr[i + 1] = 0.02 + 0.012 * Math.sin(s.phase * 3.2 + i);
  }
  s.sparkle.geometry.attributes.position.needsUpdate = !0;
}

function CF_bindAmbienceUI() {
  CF_loadMilestones();
  CF_tap(document.getElementById("cf-moments-open"), () => CF_openMoments());
  CF_tap(document.getElementById("cf-moments-close"), () => CF_closeMoments());
  let menu = document.getElementById("cf-menu");
  let btn = document.getElementById("cf-moments-open");
  if (menu && btn) {
    btn.addEventListener("click", () => {
      setTimeout(() => {
        menu.classList.remove("is-open");
        let toggle = document.getElementById("cf-menu-toggle");
        toggle && toggle.setAttribute("aria-expanded", "false");
      }, 180);
    });
  }
  CF_renderMilestones();
  CF_ensureStream();
  // resume audio on first gesture
  let resume = () => {
    CF_ensureAmbCtx();
    document.removeEventListener("pointerdown", resume);
  };
  document.addEventListener("pointerdown", resume, { once: !0 });
}

// Hook milestones into lighting success / sleep
var CF_finishLighting_amb = CF_finishLighting;
CF_finishLighting = function (fire, ok) {
  CF_finishLighting_amb(fire, ok);
  if (ok) CF_noteMilestone("first_fire");
};

var CF_goZone_amb = CF_goZone;
CF_goZone = function (zone) {
  CF_goZone_amb(zone);
  if (zone === "sleep") {
    let st = typeof CF_state === "function" ? CF_state() : { night: 0 };
    if (st.night > 0.45 || (CF_clock && CF_clock.hour != null && (CF_clock.hour >= 20 || CF_clock.hour < 5)))
      CF_noteMilestone("first_night_slept");
  }
};

var CF_updateRest_amb = CF_updateRest;
CF_updateRest = function (dt) {
  CF_updateRest_amb(dt);
  CF_updateAmbience(dt);
  CF_updateStream(dt);
};

var CF_bindRestUI_amb = CF_bindRestUI;
CF_bindRestUI = function () {
  CF_bindRestUI_amb();
  CF_bindAmbienceUI();
};

/* Test/debug bridge — module scope is otherwise opaque to Playwright */
window.CF_api = {
  getFire: () => CF_fire,
  getProgress: () => CF_progress,
  getRest: () => CF_rest,
  getStream: () => CF_stream,
  getSfx: () => CF_sfx,
  getWind: () => (typeof CF_wind !== "undefined" ? CF_wind : null),
  getFxAmb: () => CF_fxAmb,
  getClock: () => (typeof CF_clock !== "undefined" ? CF_clock : null),
  getMilestones: () => CF_milestones,
  firePos: () => (typeof CF_firePos === "function" ? CF_firePos() : null),
  sitClear: () =>
    typeof CF_rest !== "undefined" && CF_rest.sitClear != null
      ? CF_rest.sitClear
      : null,
  approachAz: () =>
    typeof CF_rest !== "undefined" ? CF_rest.approachAz : null,
  focusCamOnFire: (o) =>
    typeof CF_focusCamOnFire === "function" ? CF_focusCamOnFire(o) : null,
  getBloom: () =>
    CF_bloomStrength ? CF_bloomStrength.value : null,
  getOrbit: () =>
    typeof eE !== "undefined" && eE
      ? {
          azimuth: eE.azimuth,
          radius: eE.radius,
          height: eE.height,
          pitchAngle: eE.pitchAngle,
          target: eE.target && {
            x: eE.target.x,
            y: eE.target.y,
            z: eE.target.z,
          },
        }
      : null,
  haptic: (...a) => (typeof CF_haptic === "function" ? CF_haptic(...a) : null),
  ensureStream: () =>
    typeof CF_ensureStream === "function" ? CF_ensureStream() : null,
  updateAmbience: (dt) =>
    typeof CF_updateAmbience === "function" ? CF_updateAmbience(dt) : null,
  lightFire: (b, o) => CF_lightFire(b, o),
  goZone: (z) => (typeof CF_goZone === "function" ? CF_goZone(z) : null),
  showFirePrompt: () => CF_showFirePrompt(),
  setFireCta: (v) => CF_setFireCta(v),
  setRestCta: () =>
    typeof CF_setRestCta === "function" ? CF_setRestCta() : null,
  bootWeather: () =>
    typeof CF_bootWeather === "function" ? CF_bootWeather() : null,
  installGenericStars: () => {
    if (typeof CF_installStarfield === "function")
      CF_installStarfield(CF_buildGenericStars());
  },
  save: () => CF_save(),
  onSplit: () => CF_onSplit(),
};

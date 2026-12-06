/* Visible lighting sequence: strike → kindling → growing → steady */
function CF_lightingDifficulty() {
  let wx = typeof CF_rest !== "undefined" ? CF_rest.wx : null;
  let w = typeof CF_rest !== "undefined" ? CF_rest.weather : null;
  let kind = (wx && wx.kind) || "clear";
  let rain = (wx && wx.rain) || 0;
  let snow = (wx && wx.snow) || 0;
  let wet = (wx && wx.wet) || 0;
  let windMs = (wx && wx.windMs) || (w && w.wind_speed_10m) || 2;
  let cover = (wx && wx.cover) || (w && w.cloud_cover) || 0;
  // 0 = easy/dry, 1 = very hard
  let d = 0.08;
  if (kind === "clear") d = 0.05;
  else if (kind === "cloudy") d = 0.18 + cover / 400;
  else if (kind === "wind") d = 0.28 + Math.min(0.35, windMs / 40);
  else if (kind === "fog") d = 0.4 + wet * 0.2;
  else if (kind === "snow") d = 0.48 + snow * 0.35;
  else if (kind === "rain") d = 0.55 + rain * 0.4 + wet * 0.15;
  d += Math.min(0.25, windMs / 50);
  // wood: more logs = more fuel to catch, slightly easier after first spark
  let wood = CF_progress.woodQty || 4;
  d -= (wood - 4) * 0.025;
  // build oxygen helps catch; high windCatch makes gusts worse while lighting
  let build = CF_BUILDS[CF_progress.fireBuild] || CF_BUILDS.teepee;
  d -= (build.oxygen - 1) * 0.12;
  d += (build.windCatch - 0.4) * 0.1;
  d -= (1 - build.settle) * 0.05;
  return Math.max(0.02, Math.min(0.95, d));
}

function CF_lightingLabel(phase, diff) {
  if (phase === "strike") return "Striking…";
  if (phase === "kindling")
    return diff > 0.55
      ? "Kindling sputters — blow to help"
      : diff > 0.35
        ? "Kindling catches slowly…"
        : "Kindling catches…";
  if (phase === "growing") return "Flame growing…";
  if (phase === "fail") return "Fire failed — try again";
  return "";
}

function CF_setLightingChip(text) {
  let el = document.getElementById("cf-light-chip");
  if (!el) return;
  if (!text) {
    el.classList.remove("is-visible");
    el.textContent = "";
    return;
  }
  el.textContent = text;
  el.classList.add("is-visible");
}

function CF_startLighting(fire) {
  let diff = CF_lightingDifficulty();
  fire.lighting = {
    phase: "strike",
    t: 0,
    diff,
    progress: 0,
    sputter: 0,
    strikeDone: !1,
    tries: 0,
  };
  fire.intensity = 0;
  fire.targetMain = 0;
  fire.targetEmber = 0;
  CF_setLightingChip(CF_lightingLabel("strike", diff));
  // Keep blow row useful: reopen panel cues via chip; ensure wind meter visible intent
  if (diff > 0.45) {
    let blow = document.getElementById("cf-blow");
    if (blow) blow.classList.add("cf-blow-pulse");
  }
  // Surface blow control during hard lighting even if panel closed
  if (diff > 0.4) {
    let bar = document.getElementById("cf-rest-bar");
    let existing = document.getElementById("cf-blow-lite");
    if (!existing) {
      existing = document.createElement("button");
      existing.type = "button";
      existing.id = "cf-blow-lite";
      existing.className = "cf-rest-btn cf-blow-pulse";
      existing.textContent = "Hold to blow";
      existing.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          existing.setPointerCapture(e.pointerId);
        } catch (err) {}
        CF_wind.blow = 1;
        CF_progress.windBlow = 1;
        if (typeof CF_haptic === "function") CF_haptic([8, 40, 10]);
      });
      let endLite = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
          try {
            if (existing.hasPointerCapture && e.pointerId != null)
              existing.releasePointerCapture(e.pointerId);
          } catch (err) {}
        }
        CF_wind.blow = 0;
        CF_progress.windBlow = 0;
      };
      ["pointerup", "pointercancel", "lostpointercapture"].forEach((ev) =>
        existing.addEventListener(ev, endLite)
      );
      existing.addEventListener("selectstart", (e) => e.preventDefault());
      existing.addEventListener("contextmenu", (e) => e.preventDefault());
      (bar || document.getElementById("cf-ui")).appendChild(existing);
    }
    existing.classList.remove("is-hidden");
    existing.style.display = "";
  }

  if (typeof CF_haptic === "function") CF_haptic([6, 40, 18, 50, 30]);
}

function CF_finishLighting(fire, ok) {
  let blow = document.getElementById("cf-blow");
  if (blow) blow.classList.remove("cf-blow-pulse");
  let lite = document.getElementById("cf-blow-lite");
  if (lite) lite.remove();
  if (!ok) {
    fire.lighting = { phase: "fail", t: 0, diff: fire.lighting.diff };
    CF_setLightingChip(CF_lightingLabel("fail", fire.lighting.diff));
    fire.intensity *= 0.2;
    setTimeout(() => {
      if (!CF_fire || !CF_fire.lighting || CF_fire.lighting.phase !== "fail")
        return;
      fire.lit = !1;
      fire.root.visible = !1;
      fire.lighting = null;
      CF_progress.fireLit = !1;
      CF_stopSfx();
      if (typeof CF_journalEnd === "function") CF_journalEnd("failed_light");
      CF_setLightingChip("");
      CF_setFireCta(!0);
      CF_save();
    }, 1600);
    return;
  }
  let profile = fire.profile;
  fire.lighting = null;
  fire.targetMain = 4.2 * profile.oxygen * fire.woodScale;
  fire.targetEmber = 2.2 * fire.woodScale;
  fire.intensity = Math.max(fire.intensity, 0.75);
  CF_setLightingChip("");
  if (typeof CF_haptic === "function") CF_haptic([10, 30, 20]);
  if (typeof CF_setRestCta === "function") CF_setRestCta();
}

function CF_updateLighting(fire, dt, windMag, profile) {
  let L = fire.lighting;
  if (!L || !L.phase || L.phase === "fail") return !1;
  L.t += dt;
  let diff = L.diff;
  let blow = CF_progress.windBlow > 0.5 || CF_wind.blow > 0.4;
  let help = blow ? 0.55 + Math.min(0.35, windMag * 0.15) : 0;
  // weather fighting the light
  let wx = typeof CF_rest !== "undefined" ? CF_rest.wx : null;
  let damp = wx ? wx.rain * 0.9 + wx.snow * 0.45 + wx.wet * 0.25 : 0;
  let gustFight =
    windMag * profile.windCatch * (blow ? 0.15 : 0.55) * (0.4 + diff);

  if (L.phase === "strike") {
    // bright spark flash
    let pulse = Math.sin(L.t * 40) > 0.2 ? 1 : 0.15;
    fire.intensity = 0.08 * pulse;
    fire.targetEmber = 0.35 * pulse;
    fire.targetMain = 0.15 * pulse;
    if (L.t > 0.35 + diff * 0.25) {
      L.phase = "kindling";
      L.t = 0;
      L.progress = 0.05 + (1 - diff) * 0.08;
      CF_setLightingChip(CF_lightingLabel("kindling", diff));
      if (typeof CF_haptic === "function") CF_haptic(8);
    }
    return !0;
  }

  if (L.phase === "kindling") {
    // progress toward catch; sputter on hard weather
    let catchRate =
      (0.22 + profile.oxygen * 0.18 + (CF_progress.woodQty || 4) * 0.015) *
      (1.15 - diff) *
      (0.55 + help) *
      dt;
    catchRate -= damp * 0.35 * dt;
    catchRate -= gustFight * 0.08 * dt;
    L.progress += catchRate;
    // random sputter
    if (Math.random() < (0.02 + diff * 0.12 + damp * 0.08) * (blow ? 0.35 : 1)) {
      L.sputter = 0.55 + Math.random() * 0.45;
      L.progress -= 0.04 + diff * 0.06;
      if (typeof CF_haptic === "function") CF_haptic(4);
    }
    L.sputter = Math.max(0, L.sputter - dt * 1.8);
    let base = 0.06 + L.progress * 0.35;
    fire.intensity = Math.max(0.02, base * (1 - L.sputter * 0.85));
    fire.targetEmber = fire.intensity * 1.2;
    fire.targetMain = fire.intensity * 0.7;
    CF_setLightingChip(CF_lightingLabel("kindling", diff));
    if (L.progress >= 0.72) {
      L.phase = "growing";
      L.t = 0;
      CF_setLightingChip(CF_lightingLabel("growing", diff));
      if (typeof CF_haptic === "function") CF_haptic([8, 25, 12]);
    } else if (L.t > 14 + diff * 16 && L.progress < 0.35) {
      // failed to catch
      CF_finishLighting(fire, !1);
    } else if (L.t > 22 + diff * 10 && L.progress < 0.72) {
      CF_finishLighting(fire, !1);
    }
    return !0;
  }

  if (L.phase === "growing") {
    let grow =
      (0.35 + profile.oxygen * 0.25) * (1.05 - diff * 0.5) * (0.7 + help * 0.4);
    grow -= damp * 0.25;
    fire.intensity += (0.85 - fire.intensity) * Math.min(1, grow * dt);
    fire.targetMain =
      4.2 * profile.oxygen * fire.woodScale * Math.min(1, fire.intensity + 0.15);
    fire.targetEmber = 2.2 * fire.woodScale * Math.min(1, fire.intensity + 0.1);
    // late sputter possible in rain
    if (damp > 0.3 && Math.random() < 0.03 * damp) {
      fire.intensity *= 0.7;
      L.sputter = 0.4;
      if (typeof CF_haptic === "function") CF_haptic(5);
    }
    L.sputter = Math.max(0, L.sputter - dt * 1.5);
    if (fire.intensity > 0.72 && L.t > 1.2 + diff * 1.5) {
      CF_finishLighting(fire, !0);
    } else if (L.t > 10 + diff * 8 && fire.intensity < 0.4) {
      CF_finishLighting(fire, !1);
    }
    return !0;
  }
  return !1;
}

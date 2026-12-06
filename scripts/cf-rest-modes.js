/* Sit / sleep / stargaze + weather — appended after stage-2 by apply-stage2.mjs */
var CF_rest = {
  mode: null,
  blend: 0,
  want: 0,
  saved: null,
  bag: null,
  faceGlow: null,
  stars: null,
  milky: null,
  lines: null,
  moon: null,
  clouds: null,
  geo: null,
  weather: null,
  weatherAudio: null,
  parallax: { x: 0, y: 0 },
  fromMode: null,
  nightForce: 0,
  nightForceWant: 0,
  sitClear: 1,
  approachAz: null,
  cachedSitPose: null,
};

var CF_STAR_CATALOG = [
  // [raHours, decDeg, mag, name] — bright stars both hemispheres
  [6.75, 45.0, 0.1, "Capella"],
  [5.92, 7.4, 0.5, "Betelgeuse"],
  [5.42, -8.2, 0.2, "Rigel"],
  [5.6, -1.2, 1.6, "Bellatrix"],
  [5.68, -1.9, 2.2, "Alnilam"],
  [5.8, -9.7, 2.0, "Saiph"],
  [7.65, 5.2, 0.4, "Procyon"],
  [6.75, -16.7, -1.4, "Sirius"],
  [14.26, 19.2, -0.05, "Arcturus"],
  [18.62, 38.8, 0.0, "Vega"],
  [19.85, 8.9, 0.8, "Altair"],
  [7.75, 28.0, 0.3, "Castor"],
  [7.75, 28.0, 1.1, "Pollux"],
  [13.4, -11.2, 1.0, "Spica"],
  [14.66, -60.8, -0.3, "Acrux"],
  [12.45, -63.1, 0.8, "Mimosa"],
  [12.8, -59.7, 1.3, "Gacrux"],
  [16.49, -26.4, 1.1, "Antares"],
  [5.28, 46.0, 1.6, "Aldebaran"],
  [2.53, 89.3, 2.0, "Polaris"],
  [0.14, 29.1, 2.2, "Alpheratz"],
  [0.67, 56.5, 2.3, "Schedar"],
  [11.06, 61.75, 1.8, "Dubhe"],
  [11.03, 56.4, 2.4, "Merak"],
  [11.9, 53.7, 2.4, "Phecda"],
  [12.26, 57.0, 3.3, "Megrez"],
  [12.9, 55.96, 1.8, "Alioth"],
  [13.4, 54.9, 2.2, "Mizar"],
  [13.8, 49.4, 1.9, "Alkaid"],
  [22.14, -46.96, 1.2, "Fomalhaut"],
  [1.63, -57.2, 0.5, "Achernar"],
  [6.4, -52.7, -0.7, "Canopus"],
  [14.66, 74.15, 2.1, "Kochab"],
  [17.56, -37.1, 2.0, "Shaula"],
  [18.4, -34.4, 2.3, "Sargas"],
];

var CF_CONSTELLATIONS = [
  // Ursa Major
  [
    [11.06, 61.75],
    [11.03, 56.4],
    [11.9, 53.7],
    [12.26, 57.0],
    [12.9, 55.96],
    [13.4, 54.9],
    [13.8, 49.4],
  ],
  // Orion belt+shoulders
  [
    [5.92, 7.4],
    [5.6, -1.2],
    [5.42, -8.2],
  ],
  [
    [5.92, 7.4],
    [5.68, -1.9],
    [5.42, -8.2],
  ],
  // Cassiopeia
  [
    [0.67, 56.5],
    [0.56, 60.7],
    [0.95, 60.4],
    [1.43, 63.7],
    [1.91, 63.6],
  ],
  // Southern Cross
  [
    [12.45, -63.1],
    [12.8, -59.7],
    [14.66, -60.8],
    [12.25, -58.7],
  ],
  // Scorpius arc
  [
    [16.49, -26.4],
    [16.84, -34.3],
    [17.56, -37.1],
    [17.73, -40.1],
  ],
];

function CF_deg2rad(d) {
  return (d * Math.PI) / 180;
}
function CF_rad2deg(r) {
  return (r * 180) / Math.PI;
}
function CF_wrap360(d) {
  return ((d % 360) + 360) % 360;
}

function CF_julianDate(date) {
  return date.getTime() / 86400000 + 2440587.5;
}
function CF_gmstDeg(date) {
  let jd = CF_julianDate(date);
  let T = (jd - 2451545.0) / 36525;
  let gmst =
    280.46061837 +
    360.98564736629 * (jd - 2451545.0) +
    0.000387933 * T * T -
    (T * T * T) / 38710000;
  return CF_wrap360(gmst);
}
function CF_lstDeg(date, lonDeg) {
  return CF_wrap360(CF_gmstDeg(date) + lonDeg);
}
function CF_equatorialToAltAz(raHours, decDeg, latDeg, lstDeg) {
  let ha = CF_deg2rad(lstDeg - raHours * 15);
  let dec = CF_deg2rad(decDeg);
  let lat = CF_deg2rad(latDeg);
  let sinAlt =
    Math.sin(dec) * Math.sin(lat) +
    Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  let alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  let cosAz =
    (Math.sin(dec) - Math.sin(alt) * Math.sin(lat)) /
    (Math.cos(alt) * Math.cos(lat) + 1e-9);
  let az = Math.acos(Math.max(-1, Math.min(1, cosAz)));
  if (Math.sin(ha) > 0) az = 2 * Math.PI - az;
  return { alt, az };
}
function CF_altAzToWorld(alt, az, radius) {
  // az from N toward E; y up
  let x = radius * Math.cos(alt) * Math.sin(az);
  let y = radius * Math.sin(alt);
  let z = radius * Math.cos(alt) * Math.cos(az);
  return { x, y, z };
}
function CF_moonPhase(date) {
  // synodic month approx from known new moon 2000-01-06
  let days = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  let phase = ((days % 29.530588) + 29.530588) % 29.530588;
  let illum = 0.5 * (1 - Math.cos((2 * Math.PI * phase) / 29.530588));
  return { age: phase, illum };
}

function CF_ensureBag() {
  if (CF_rest.bag) return CF_rest.bag;
  let g = new Rn();
  let fabric = new Fa({
    color: 0x3a4a38,
    roughness: 0.95,
    metalness: 0,
  });
  let liner = new Fa({ color: 0x2a2218, roughness: 1, metalness: 0 });
  let body = new pi(new wa(0.18, 0.2, 0.95, 10), fabric);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 0.08, 0);
  g.add(body);
  let hood = new pi(new wa(0.14, 0.16, 0.28, 8), fabric);
  hood.rotation.z = Math.PI / 2;
  hood.position.set(-0.48, 0.1, 0);
  g.add(hood);
  let pad = new pi(new Ta(1.1, 0.45), liner);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.01, 0);
  g.add(pad);
  // faint face/bag glow catch-light
  let glow = new No(0xff8a40, 0, 1.6, 2);
  glow.position.set(0.35, 0.25, 0.1);
  g.add(glow);
  CF_rest.faceGlow = glow;
  let fp = CF_firePos();
  // place bag beside fire, radial offset
  let ang = (255 * Math.PI) / 180;
  g.position.set(
    fp.x + Math.cos(ang + 0.9) * 0.55,
    cd + 0.02,
    fp.z + Math.sin(ang + 0.9) * 0.55
  );
  g.lookAt(fp.x, cd + 0.1, fp.z);
  g.visible = !1;
  QT.add(g);
  CF_rest.bag = g;
  return g;
}

function CF_disposeStars() {
  for (let key of ["stars", "milky", "lines", "moon", "clouds"]) {
    let o = CF_rest[key];
    if (!o) continue;
    QT.remove(o);
    o.traverse &&
      o.traverse((c) => {
        if (c.geometry && c.geometry.dispose) c.geometry.dispose();
        if (c.material) {
          if (Array.isArray(c.material))
            c.material.forEach((m) => m.dispose && m.dispose());
          else c.material.dispose && c.material.dispose();
        }
      });
    CF_rest[key] = null;
  }
}

function CF_buildGenericStars() {
  let n = 900;
  let pos = new Float32Array(n * 3);
  let col = new Float32Array(n * 3);
  let sizes = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let u = Math.random();
    let v = Math.random();
    let theta = 2 * Math.PI * u;
    let phi = Math.acos(2 * v - 1);
    // bias upper hemisphere
    let y = Math.abs(Math.cos(phi));
    let r = 28;
    let x = r * Math.sin(phi) * Math.cos(theta);
    let z = r * Math.sin(phi) * Math.sin(theta);
    pos[i * 3] = x;
    pos[i * 3 + 1] = 4 + y * r * 0.85;
    pos[i * 3 + 2] = z;
    let t = Math.random();
    col[i * 3] = 0.75 + t * 0.25;
    col[i * 3 + 1] = 0.8 + t * 0.15;
    col[i * 3 + 2] = 0.95;
    sizes[i] = 0.04 + Math.random() * 0.08;
  }
  // milky way band
  let mn = 1200;
  let mp = new Float32Array(mn * 3);
  let mc = new Float32Array(mn * 3);
  for (let i = 0; i < mn; i++) {
    let a = (i / mn) * Math.PI * 2 + Math.random() * 0.05;
    let elev = 0.35 + (Math.random() - 0.5) * 0.55;
    let r = 26 + Math.random() * 3;
    mp[i * 3] = Math.cos(a) * Math.cos(elev) * r;
    mp[i * 3 + 1] = 6 + Math.sin(elev) * r * 0.55 + Math.random();
    mp[i * 3 + 2] = Math.sin(a) * Math.cos(elev) * r;
    let g = 0.35 + Math.random() * 0.35;
    mc[i * 3] = g * 0.85;
    mc[i * 3 + 1] = g * 0.9;
    mc[i * 3 + 2] = g;
  }
  return { pos, col, sizes, mp, mc, linePos: null };
}

function CF_buildAccurateStars(lat, lon) {
  let date =
    (typeof CF_rest !== "undefined" && CF_rest._skyDate) ||
    (typeof CF_clockDate === "function" && CF_clock.hour != null
      ? CF_clockDate()
      : new Date());
  let lst = CF_lstDeg(date, lon);
  let pos = [];
  let col = [];
  let sizes = [];
  let pushStar = (ra, dec, mag, rgb) => {
    let { alt, az } = CF_equatorialToAltAz(ra, dec, lat, lst);
    if (alt < -0.02) return;
    let p = CF_altAzToWorld(alt, az, 30);
    pos.push(p.x, p.y, p.z);
    let bright = Math.max(0.15, 1.15 - (mag + 1.5) * 0.18);
    col.push(rgb[0] * bright, rgb[1] * bright, rgb[2] * bright);
    sizes.push(Math.max(0.035, 0.14 - mag * 0.03));
  };
  for (let s of CF_STAR_CATALOG) {
    pushStar(s[0], s[1], s[2], [0.95, 0.92, 1]);
  }
  // field stars seeded by lat/lon/time for density
  let seed = (Math.abs(lat) * 10 + Math.abs(lon) * 3 + date.getHours()) | 0;
  let rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 700; i++) {
    let ra = rand() * 24;
    let dec = rand() * 180 - 90;
    let mag = 2.5 + rand() * 4;
    pushStar(ra, dec, mag, [0.8 + rand() * 0.2, 0.85, 1]);
  }
  // Milky Way along galactic-ish band (RA ~ 6–18h, Dec varying)
  let mp = [];
  let mc = [];
  for (let i = 0; i < 1400; i++) {
    let ra = 4 + rand() * 14;
    let dec = -25 + Math.sin((ra / 24) * Math.PI * 2) * 35 + (rand() - 0.5) * 18;
    let { alt, az } = CF_equatorialToAltAz(ra, dec, lat, lst);
    if (alt < 0.02) continue;
    let p = CF_altAzToWorld(alt, az, 28 + rand() * 3);
    mp.push(p.x, p.y, p.z);
    let g = 0.25 + rand() * 0.4;
    mc.push(g * 0.9, g * 0.92, g);
  }
  // constellation lines
  let linePos = [];
  for (let c of CF_CONSTELLATIONS) {
    for (let i = 0; i < c.length - 1; i++) {
      let a = CF_equatorialToAltAz(c[i][0], c[i][1], lat, lst);
      let b = CF_equatorialToAltAz(c[i + 1][0], c[i + 1][1], lat, lst);
      if (a.alt < 0 || b.alt < 0) continue;
      let pa = CF_altAzToWorld(a.alt, a.az, 29.5);
      let pb = CF_altAzToWorld(b.alt, b.az, 29.5);
      linePos.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
    }
  }
  // moon
  let moon = CF_moonPhase(date);
  let moonRa = CF_wrap360(lst - 30 + moon.age * 12) / 15;
  let moonDec = Math.sin((moon.age / 29.53) * Math.PI * 2) * 22;
  let mAltAz = CF_equatorialToAltAz(moonRa, moonDec, lat, lst);
  return {
    pos: new Float32Array(pos),
    col: new Float32Array(col),
    sizes: new Float32Array(sizes),
    mp: new Float32Array(mp),
    mc: new Float32Array(mc),
    linePos: linePos.length ? new Float32Array(linePos) : null,
    moon: mAltAz.alt > 0 ? { ...mAltAz, illum: moon.illum } : null,
  };
}

function CF_makePoints(pos, col, size, opacity) {
  let geo = new Vr();
  geo.setAttribute("position", new Er(pos, 3));
  if (col) geo.setAttribute("color", new Er(col, 3));
  let mat = new ca({
    size: size,
    transparent: !0,
    depthWrite: !1,
    blending: 2,
    opacity: opacity,
    vertexColors: !!col,
    color: col ? 0xffffff : 0xddffff,
    sizeAttenuation: !0,
  });
  let pts = new pa(geo, mat);
  pts.frustumCulled = !1;
  return pts;
}

function CF_installStarfield(data) {
  CF_disposeStars();
  CF_rest.stars = CF_makePoints(data.pos, data.col, 0.09, 0.95);
  QT.add(CF_rest.stars);
  if (data.mp && data.mp.length)
    (CF_rest.milky = CF_makePoints(data.mp, data.mc, 0.06, 0.45)),
      QT.add(CF_rest.milky);
  if (data.linePos && data.linePos.length) {
    let geo = new Vr();
    geo.setAttribute("position", new Er(data.linePos, 3));
    // line segments via thin points strip fallback — use pairs as faint points trail
    let mat = new ti({
      color: 0xa8c4ff,
      transparent: !0,
      opacity: 0.22,
      depthWrite: !1,
    });
    // Represent lines as elongated spark pairs using Points of midpoints + endpoints
    CF_rest.lines = CF_makePoints(data.linePos, null, 0.03, 0.35);
    CF_rest.lines.material.color = new Gn(0xa8c4ff);
    QT.add(CF_rest.lines);
  }
  if (data.moon) {
    let p = CF_altAzToWorld(data.moon.alt, data.moon.az, 26);
    let moon = new pi(
      new Ta(1.1, 1.1),
      new ti({
        color: 0xfff0d0,
        transparent: !0,
        opacity: 0.35 + data.moon.illum * 0.55,
        depthWrite: !1,
        blending: 2,
      })
    );
    moon.position.set(p.x, p.y, p.z);
    moon.lookAt(0, 0, 0);
    CF_rest.moon = moon;
    QT.add(moon);
  }
  CF_rest.starData = data;
  CF_applyWeatherToSky();
}

function CF_buildCloudLayer(cover) {
  if (CF_rest.clouds) {
    QT.remove(CF_rest.clouds);
    CF_rest.clouds = null;
  }
  if (cover < 8) return;
  let g = new Rn();
  let n = Math.round(4 + cover / 12);
  for (let i = 0; i < n; i++) {
    let w = 6 + Math.random() * 10;
    let mesh = new pi(
      new Ta(w, w * 0.45),
      new ti({
        color: 0x1a2030,
        transparent: !0,
        opacity: 0.12 + cover * 0.004,
        depthWrite: !1,
        side: 2,
      })
    );
    let a = Math.random() * Math.PI * 2;
    mesh.position.set(
      Math.cos(a) * (8 + Math.random() * 12),
      10 + Math.random() * 6,
      Math.sin(a) * (8 + Math.random() * 12)
    );
    mesh.lookAt(0, 2, 0);
    g.add(mesh);
  }
  CF_rest.clouds = g;
  QT.add(g);
}

function CF_applyWeatherToSky() {
  let w = CF_rest.weather;
  let cover = w ? w.cloud_cover || 0 : 0;
  let precip = w ? w.precipitation || 0 : 0;
  let dim = Math.max(0.15, 1 - cover / 130);
  if (CF_rest.stars && CF_rest.stars.material)
    CF_rest.stars.material.opacity = 0.95 * dim;
  if (CF_rest.milky && CF_rest.milky.material)
    CF_rest.milky.material.opacity = 0.45 * dim * dim;
  if (CF_rest.lines && CF_rest.lines.material)
    CF_rest.lines.material.opacity = 0.35 * dim;
  if (CF_rest.moon && CF_rest.moon.material)
    CF_rest.moon.material.opacity =
      (0.3 + (CF_rest.starData && CF_rest.starData.moon
        ? CF_rest.starData.moon.illum * 0.5
        : 0.3)) *
      Math.max(0.25, 1 - cover / 160);
  CF_buildCloudLayer(cover);
  CF_updateWeatherAudio(precip, cover);
  let chip = document.getElementById("cf-sky-chip");
  if (chip) {
    if (!w) chip.textContent = "Generic night sky";
    else {
      let label =
        precip > 0.2
          ? "Rain · clouds " + cover + "%"
          : cover > 70
            ? "Overcast · " + cover + "%"
            : cover > 30
              ? "Partly cloudy · " + cover + "%"
              : "Clear · " + cover + "%";
      chip.textContent = label;
    }
  }
}

function CF_updateWeatherAudio(precip, cover) {
  try {
    if (!CF_sfx || !CF_sfx.ctx) return;
    if (!CF_rest.weatherAudio) {
      let ctx = CF_sfx.ctx;
      let buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      let d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.4;
      let src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = !0;
      let filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;
      let gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(CF_sfx.master);
      src.start();
      CF_rest.weatherAudio = { src, gain, filter };
    }
    let g = Math.min(0.35, precip * 0.45 + (cover > 80 ? 0.04 : 0));
    let t = CF_sfx.ctx.currentTime;
    CF_rest.weatherAudio.gain.gain.cancelScheduledValues(t);
    CF_rest.weatherAudio.gain.gain.linearRampToValueAtTime(g, t + 0.4);
    CF_rest.weatherAudio.filter.frequency.value = precip > 0.1 ? 1200 : 600;
  } catch (e) {}
}

function CF_stopWeatherAudio() {
  if (!CF_rest.weatherAudio) return;
  try {
    CF_rest.weatherAudio.gain.gain.value = 0;
    CF_rest.weatherAudio.src.stop();
  } catch (e) {}
  CF_rest.weatherAudio = null;
}

function CF_fetchWeather(lat, lon) {
  if (typeof CF_isOffline === "function" ? CF_isOffline() : !navigator.onLine) {
    CF_rest.weather = CF_rest.weather || null;
    if (typeof CF_syncWeatherState === "function") CF_syncWeatherState();
    else CF_applyWeatherToSky();
    return Promise.resolve(CF_rest.weather);
  }
  let url =
    "https://api.open-meteo.com/v1/forecast?latitude=" +
    lat +
    "&longitude=" +
    lon +
    "&current=cloud_cover,precipitation,weather_code,is_day,wind_speed_10m,wind_direction_10m,temperature_2m,relative_humidity_2m";
  return fetch(url)
    .then((r) => r.json())
    .then((j) => {
      CF_rest.weather = j.current || null;
      if (typeof CF_syncWeatherState === "function") CF_syncWeatherState();
      else CF_applyWeatherToSky();
      return CF_rest.weather;
    })
    .catch(() => {
      if (typeof CF_setOffline === "function") CF_setOffline(!0);
      if (typeof CF_syncWeatherState === "function") CF_syncWeatherState();
      else CF_applyWeatherToSky();
      return CF_rest.weather;
    });
}

function CF_requestGeo() {
  return new Promise((resolve) => {
    if (!navigator.geolocation || (typeof CF_isOffline === "function" && CF_isOffline() && !CF_rest.geo)) {
      // Offline: reuse last geo if any, else null → generic sky
      resolve(CF_rest.geo || null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        CF_rest.geo = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        };
        try {
          localStorage.setItem(
            "campfire-firewood-geo-v1",
            JSON.stringify(CF_rest.geo)
          );
        } catch (e) {}
        resolve(CF_rest.geo);
      },
      () => {
        try {
          let raw = localStorage.getItem("campfire-firewood-geo-v1");
          if (raw) CF_rest.geo = JSON.parse(raw);
        } catch (e) {
          CF_rest.geo = CF_rest.geo || null;
        }
        resolve(CF_rest.geo || null);
      },
      { enableHighAccuracy: !1, timeout: 8000, maximumAge: 600000 }
    );
  });
}

function CF_snapshotCam() {
  if (!eE) return null;
  return {
    azimuth: eE.azimuth,
    radius: eE.radius,
    height: eE.height,
    pitchAngle: eE.pitchAngle,
    target: eE.target.clone(),
    azimuthVelocity: eE.azimuthVelocity,
  };
}
function CF_restoreCam(s) {
  if (!eE || !s) return;
  eE.azimuth = s.azimuth;
  eE.radius = s.radius;
  eE.height = s.height;
  eE.pitchAngle = s.pitchAngle;
  eE.target.copy(s.target);
  eE.azimuthVelocity = 0;
}

/** Log footprints in fire-local XZ (from CF_placeFoot only — skip stacked cabin courses). */
function CF_logFoots() {
  let foots = [];
  if (CF_fire && CF_fire.logs) {
    for (let m of CF_fire.logs) {
      if (m.userData && m.userData.cfFoot) foots.push(m.userData.cfFoot);
    }
  }
  return foots;
}
function CF_invalidateSitPose() {
  if (typeof CF_rest !== "undefined") CF_rest.cachedSitPose = null;
}
/** Distance from point to segment in XZ, minus radius. */
function CF_segClearXZ(px, pz, ax, az, bx, bz, r) {
  let abx = bx - ax,
    abz = bz - az;
  let apx = px - ax,
    apz = pz - az;
  let ab2 = abx * abx + abz * abz || 1e-8;
  let t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / ab2));
  let dx = px - (ax + abx * t),
    dz = pz - (az + abz * t);
  return Math.sqrt(dx * dx + dz * dz) - (r || 0);
}
/**
 * How clear is the camera→fire sightline of log clutter?
 * Returns min clearance (positive = open, negative = overlapping logs).
 */
function CF_approachClearance(camX, camZ, fireX, fireZ, foots) {
  if (!foots || !foots.length) return 1;
  let minC = Infinity;
  for (let f of foots) {
    let c = CF_segClearXZ(
      fireX + f.x,
      fireZ + f.z,
      camX,
      camZ,
      fireX,
      fireZ,
      (f.r || 0.04) + 0.02
    );
    if (c < minC) minC = c;
  }
  return minC === Infinity ? 1 : minC;
}
/**
 * Sit close to the fire only when the approach sightline is free of logs.
 * Otherwise pick a clearer azimuth and/or sit farther back.
 */
function CF_sitPose() {
  // Cache — sampling is deterministic but too heavy to redo every frame while seated
  if (CF_rest.cachedSitPose) {
    let c = CF_rest.cachedSitPose;
    return {
      target: c.target.clone(),
      radius: c.radius,
      height: c.height,
      azimuth: c.azimuth,
      pitchAngle: c.pitchAngle,
    };
  }
  let fp = CF_firePos();
  let foots = CF_logFoots();
  let fireAng = (255 * Math.PI) / 180;
  // Watch the pit from a clear seat — elevated three-quarter on the flames
  let preferClose = 2.2;
  let maxFar = 3.1;
  let needClear = 0.06;
  let best = {
    az: fireAng + 0.95,
    radius: preferClose,
    clear: -1,
  };
  // Prefer the outward radial (away from stump/origin) so the work stump
  // is not in the fire sightline; still score log clearance.
  let outward = Math.atan2(fp.x, fp.z);
  for (let i = 0; i < 20; i++) {
    // Sample mostly around the outward side (± ~100°)
    let az = outward - 0.9 + (i / 19) * 1.8;
    for (let ri = 0; ri < 5; ri++) {
      let radius = preferClose + ri * 0.14;
      if (radius > maxFar) break;
      let camX = fp.x + Math.sin(az) * radius;
      let camZ = fp.z + Math.cos(az) * radius;
      let clear = CF_approachClearance(camX, camZ, fp.x, fp.z, foots);
      // Prefer close when clear; bias toward outward azimuth (stump behind fire)
      let dOut = az - outward;
      while (dOut > Math.PI) dOut -= Math.PI * 2;
      while (dOut < -Math.PI) dOut += Math.PI * 2;
      let score =
        clear * 2.2 -
        Math.abs(radius - preferClose) * 0.35 -
        Math.abs(dOut) * 0.55;
      if (clear < needClear) score -= (needClear - clear) * 8;
      if (clear >= needClear && radius <= preferClose + 0.05) score += 1.5;
      if (score > best.clear) {
        best = { az, radius, clear: score, rawClear: clear };
      }
    }
  }
  // Torch / top-fire: vertical trunk — still elevated enough to see the pocket
  if (CF_fire && CF_fire.buildId === "torch") {
    best.radius = Math.min(best.radius, 2.2);
  }
  // If still blocked, force farther
  if (best.rawClear != null && best.rawClear < needClear) {
    best.radius = Math.min(maxFar, best.radius + 0.4);
  }
  CF_rest.sitClear = best.rawClear != null ? best.rawClear : 1;
  CF_rest.approachAz = best.az;
  let pose = {
    target: new z(fp.x, cd + 0.36, fp.z),
    radius: best.radius,
    height: cd + 1.05 + Math.max(0, best.radius - preferClose) * 0.1,
    azimuth: best.az,
    pitchAngle: -0.16,
  };
  CF_rest.cachedSitPose = {
    target: pose.target.clone(),
    radius: pose.radius,
    height: pose.height,
    azimuth: pose.azimuth,
    pitchAngle: pose.pitchAngle,
  };
  return pose;
}

function CF_sleepPose() {
  let bag = CF_ensureBag();
  let fp = CF_firePos();
  let p = bag.position;
  let foots = CF_logFoots();
  let az = Math.atan2(p.x - fp.x, p.z - fp.z) + Math.PI * 0.15;
  let radius = 0.48;
  let camX = p.x * 0.55 + fp.x * 0.45 + Math.sin(az) * radius;
  let camZ = p.z * 0.55 + fp.z * 0.45 + Math.cos(az) * radius;
  let clear = CF_approachClearance(camX, camZ, fp.x, fp.z, foots);
  if (clear < 0.05) radius = Math.min(0.95, radius + 0.28);
  return {
    target: new z(
      p.x * 0.4 + fp.x * 0.6,
      cd + 0.18,
      p.z * 0.4 + fp.z * 0.6
    ),
    radius,
    height: cd + 0.2,
    azimuth: az,
    pitchAngle: 0.1,
  };
}

function CF_stargazePose() {
  let base =
    CF_rest.fromMode === "sleep" ? CF_sleepPose() : CF_sitPose();
  return {
    target: new z(base.target.x, base.target.y + 1.1, base.target.z),
    radius: base.radius * 0.75,
    height: base.height + 0.06,
    azimuth: base.azimuth,
    pitchAngle: 0.62,
  };
}

function CF_applyPose(pose, t) {
  if (!eE || !pose) return;
  let k = Math.min(1, Math.max(0, t));
  eE.target.lerp(pose.target, k);
  eE.radius += (pose.radius - eE.radius) * k;
  eE.height += (pose.height - eE.height) * k;
  eE.pitchAngle += (pose.pitchAngle - eE.pitchAngle) * k;
  // shortest azimuth lerp
  let d = pose.azimuth - eE.azimuth;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  eE.azimuth += d * k;
  eE.azimuthVelocity = 0;
}

function CF_setRestCta() {
  let sit = document.getElementById("cf-sit");
  let sleep = document.getElementById("cf-sleep");
  let star = document.getElementById("cf-stargaze");
  let stand = document.getElementById("cf-stand");
  let wake = document.getElementById("cf-wake-overlay");
  let bar = document.getElementById("cf-rest-bar");
  let lit = !!(CF_fire && CF_fire.lit && CF_progress.fireLit);
  let mode = CF_rest.mode;
  if (bar) {
    let showBar = lit && mode !== "sleep";
    bar.classList.toggle("is-visible", showBar);
    bar.setAttribute("aria-hidden", showBar ? "false" : "true");
  }
  if (sit) sit.classList.toggle("is-hidden", mode === "sit" || mode === "stargaze");
  if (sleep)
    sleep.classList.toggle(
      "is-hidden",
      !(mode === "sit" || mode === "stargaze")
    );
  if (star)
    star.classList.toggle(
      "is-hidden",
      !(mode === "sit" || mode === "sleep" || mode === "stargaze")
    );
  if (stand)
    stand.classList.toggle(
      "is-hidden",
      !(mode === "sit" || mode === "stargaze")
    );
  if (wake) {
    let show = mode === "sleep";
    wake.classList.toggle("is-visible", show);
    wake.setAttribute("aria-hidden", show ? "false" : "true");
  }
  let sky = document.getElementById("cf-sky-chip");
  if (sky) sky.classList.toggle("is-visible", mode === "stargaze");
}

function CF_setRestAudio(mode) {
  if (!CF_sfx) return;
  CF_sfx.restMode = mode;
}

function CF_updateRest(dt) {
  let target = CF_rest.mode ? 1 : 0;
  CF_rest.blend += (target - CF_rest.blend) * Math.min(1, dt * 2.2);
  if (CF_rest.blend < 0.01 && !CF_rest.mode) return;

  let pose = null;
  if (CF_rest.mode === "sit") pose = CF_sitPose();
  else if (CF_rest.mode === "sleep") pose = CF_sleepPose();
  else if (CF_rest.mode === "stargaze") pose = CF_stargazePose();
  if (pose) CF_applyPose(pose, Math.min(1, dt * 2.8));

  // parallax on tilt / pointer for stargaze
  if (CF_rest.mode === "stargaze" && eE) {
    CF_rest.parallax.x +=
      (eE.azimuthVelocity * 8 - CF_rest.parallax.x) * 0.05;
    CF_rest.parallax.y += (eE.pitchAngle * 0.3 - CF_rest.parallax.y) * 0.05;
    let px = CF_rest.parallax.x;
    let py = CF_rest.parallax.y;
    if (CF_rest.stars) CF_rest.stars.position.set(px * 0.15, py * 0.1, 0);
    if (CF_rest.milky) CF_rest.milky.position.set(px * 0.28, py * 0.18, 0);
    if (CF_rest.lines) CF_rest.lines.position.set(px * 0.15, py * 0.1, 0);
    if (CF_rest.moon) CF_rest.moon.lookAt($T.position);
  }

  // twinkle
  let t = performance.now() / 1000;
  if (CF_rest.stars && CF_rest.stars.material) {
    CF_rest.stars.material.size =
      0.08 + 0.02 * Math.sin(t * 2.3) + 0.015 * Math.sin(t * 5.1);
  }
  if (CF_rest.milky && CF_rest.milky.material) {
    CF_rest.milky.material.opacity =
      (CF_rest.weather
        ? Math.max(0.08, 0.45 * (1 - (CF_rest.weather.cloud_cover || 0) / 130))
        : 0.4) *
      (0.85 + 0.15 * Math.sin(t * 0.7));
  }

  // face/bag glow from fire
  if (CF_rest.faceGlow && CF_fire && CF_fire.lit) {
    let warm =
      CF_fire.intensity *
      (CF_rest.mode === "sleep" ? 0.55 : CF_rest.mode === "stargaze" ? 0.25 : 0.85);
    CF_rest.faceGlow.intensity = warm * 1.4;
  }

  // soft orbit lock while sleeping
  if (CF_rest.mode === "sleep" && eE) eE.azimuthVelocity *= 0.5;
}

function CF_restWarmthFactor() {
  if (!CF_rest.mode) return 0;
  if (CF_rest.mode === "sit") return 0.55 * CF_rest.blend;
  if (CF_rest.mode === "sleep") return 0.85 * CF_rest.blend;
  if (CF_rest.mode === "stargaze") return 0.2 * CF_rest.blend;
  return 0;
}

function CF_collapseMenu(forceCollapse) {
  let shell = document.getElementById("cf-menu");
  if (!shell) return;
  if (forceCollapse) {
    shell.classList.remove("is-open");
    let toggle = document.getElementById("cf-menu-toggle");
    toggle && toggle.setAttribute("aria-expanded", "false");
  }
}

function CF_bindRestUI() {
  CF_tap(document.getElementById("cf-sit"), () => CF_enterSit());
  CF_tap(document.getElementById("cf-sleep"), () => CF_enterSleep());
  CF_tap(document.getElementById("cf-stargaze"), () => CF_enterStargaze());
  CF_tap(document.getElementById("cf-stand"), () =>
    CF_exitRest({ stand: !0 })
  );
  CF_tap(document.getElementById("cf-wake-overlay"), () => CF_wake());
  let toggle = document.getElementById("cf-menu-toggle");
  let menu = document.getElementById("cf-menu");
  if (toggle && menu) {
    CF_tap(toggle, () => {
      let open = menu.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    menu.querySelectorAll(".cf-time-btn, #cf-reset").forEach((btn) => {
      btn.addEventListener("click", () => {
        setTimeout(() => {
          menu.classList.remove("is-open");
          toggle.setAttribute("aria-expanded", "false");
        }, 180);
      });
    });
  }
  CF_setRestCta();
}

/* —— Live weather FX + zone camera —— */
CF_rest.zone = "explore";
CF_rest.zoneFrom = "explore";
CF_rest.zoneBlend = 1;
CF_rest.wx = {
  kind: "clear",
  cover: 0,
  precip: 0,
  windMs: 0,
  windDir: 0,
  wet: 0,
  fog: 0,
  snow: 0,
  rain: 0,
};
CF_rest.wxFx = null;
CF_rest.explorePose = null;
CF_rest.transitioning = !1;

function CF_classifyWeather(cur) {
  if (!cur) return { kind: "clear", cover: 0, precip: 0, windMs: 1.5, windDir: 0 };
  let code = cur.weather_code | 0;
  let cover = cur.cloud_cover || 0;
  let precip = cur.precipitation || 0;
  let windMs = cur.wind_speed_10m != null ? cur.wind_speed_10m : 2;
  let windDir = cur.wind_direction_10m || 0;
  let kind = "clear";
  if (code === 45 || code === 48) kind = "fog";
  else if (
    (code >= 71 && code <= 77) ||
    (code >= 85 && code <= 86) ||
    (precip > 0 && cur.temperature_2m != null && cur.temperature_2m <= 1)
  )
    kind = "snow";
  else if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99) ||
    precip > 0.05
  )
    kind = "rain";
  else if (windMs >= 8 && precip < 0.05 && cover < 85) kind = "wind";
  else if (cover > 55) kind = "cloudy";
  else kind = "clear";
  return { kind, cover, precip, windMs, windDir, code };
}

function CF_ensureWeatherFx() {
  if (CF_rest.wxFx) return CF_rest.wxFx;
  let root = new Rn();
  root.name = "CF_wxFx";
  // precip points
  let n = 700;
  let pos = new Float32Array(n * 3);
  let vel = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 14;
    pos[i * 3 + 1] = Math.random() * 8 + 1;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    vel[i * 3] = 0;
    vel[i * 3 + 1] = -4;
    vel[i * 3 + 2] = 0;
  }
  let geo = new Vr();
  geo.setAttribute("position", new Er(pos, 3));
  let rain = new pa(
    geo,
    new ca({
      color: 0xa8c8ff,
      size: 0.045,
      transparent: !0,
      depthWrite: !1,
      blending: 2,
      opacity: 0,
      sizeAttenuation: !0,
    })
  );
  rain.frustumCulled = !1;
  root.add(rain);
  let snowGeo = new Vr();
  let spos = new Float32Array(pos);
  snowGeo.setAttribute("position", new Er(spos, 3));
  let snow = new pa(
    snowGeo,
    new ca({
      color: 0xffffff,
      size: 0.07,
      transparent: !0,
      depthWrite: !1,
      blending: 2,
      opacity: 0,
      sizeAttenuation: !0,
    })
  );
  snow.frustumCulled = !1;
  root.add(snow);
  // wet ground sheen near stump/fire
  let wet = new pi(
    new Ta(6.5, 6.5),
    new ti({
      color: 0x1a2430,
      transparent: !0,
      opacity: 0,
      depthWrite: !1,
    })
  );
  wet.rotation.x = -Math.PI / 2;
  wet.position.y = cd + 0.015;
  root.add(wet);
  QT.add(root);
  CF_rest.wxFx = { root, rain, snow, wet, pos, spos, vel, n };
  return CF_rest.wxFx;
}

function CF_syncWeatherState() {
  let c = CF_classifyWeather(CF_rest.weather);
  let wx = CF_rest.wx;
  wx.kind = c.kind;
  wx.cover = c.cover;
  wx.precip = c.precip;
  wx.windMs = c.windMs;
  wx.windDir = c.windDir;
  let wantRain = c.kind === "rain" ? Math.min(1, 0.25 + c.precip * 1.2) : 0;
  let wantSnow = c.kind === "snow" ? Math.min(1, 0.3 + c.precip * 1.4) : 0;
  let wantFog =
    c.kind === "fog"
      ? 0.85
      : c.kind === "rain"
        ? 0.25 + c.cover / 200
        : c.kind === "snow"
          ? 0.35
          : c.cover / 220;
  let wantWet =
    c.kind === "rain" || c.kind === "fog"
      ? Math.min(1, 0.35 + c.precip + c.cover / 180)
      : c.kind === "snow"
        ? 0.2
        : 0;
  wx._wantRain = wantRain;
  wx._wantSnow = wantSnow;
  wx._wantFog = wantFog;
  wx._wantWet = wantWet;
  CF_applyWeatherToSky();
  let chip = document.getElementById("cf-sky-chip");
  let hudWx = document.getElementById("cf-wx-chip");
  let label =
    c.kind === "rain"
      ? "Rain · " + Math.round(c.windMs) + " m/s"
      : c.kind === "snow"
        ? "Snow · " + Math.round(c.cover) + "% cover"
        : c.kind === "fog"
          ? "Fog"
          : c.kind === "wind"
            ? "Windy · " + Math.round(c.windMs) + " m/s"
            : c.kind === "cloudy"
              ? "Cloudy · " + Math.round(c.cover) + "%"
              : "Clear";
  if (chip && CF_rest.zone === "sky") chip.textContent = label;
  if (hudWx) {
    hudWx.textContent = label;
    hudWx.classList.toggle("is-visible", !!CF_rest.weather);
  }
}

function CF_updateWeatherFx(dt) {
  let wx = CF_rest.wx;
  wx.rain += ((wx._wantRain || 0) - wx.rain) * Math.min(1, dt * 1.2);
  wx.snow += ((wx._wantSnow || 0) - wx.snow) * Math.min(1, dt * 1.1);
  wx.fog += ((wx._wantFog || 0) - wx.fog) * Math.min(1, dt * 0.8);
  wx.wet += ((wx._wantWet || 0) - wx.wet) * Math.min(1, dt * 0.5);
  if (wx.rain < 0.02 && wx.snow < 0.02 && wx.wet < 0.02 && !CF_rest.wxFx)
    return;
  let fx = CF_ensureWeatherFx();
  let windBoost = Math.min(2.8, (wx.windMs || 0) / 6);
  let dir = CF_deg2rad(wx.windDir || 0);
  let wxWindX = Math.sin(dir) * windBoost;
  let wxWindZ = Math.cos(dir) * windBoost;
  // drive ambient wind for fire
  CF_wind.wxAmbient = 0.15 + windBoost * 0.55;
  CF_wind.wxX = wxWindX * 0.35;
  CF_wind.wxZ = wxWindZ * 0.35;

  fx.rain.material.opacity = wx.rain * 0.75;
  fx.snow.material.opacity = wx.snow * 0.7;
  fx.wet.material.opacity = wx.wet * 0.28;
  fx.wet.material.color.setRGB(
    0.08 + wx.wet * 0.05,
    0.12 + wx.wet * 0.04,
    0.14 + wx.wet * 0.06
  );

  let cam = $T.position;
  let n = fx.n;
  let pos = fx.pos;
  let spos = fx.spos;
  for (let i = 0; i < n; i++) {
    let i3 = i * 3;
    // rain
    if (wx.rain > 0.02) {
      pos[i3] += (wxWindX * 1.8 + fx.vel[i3]) * dt;
      pos[i3 + 1] += (-7 - wx.rain * 6) * dt;
      pos[i3 + 2] += (wxWindZ * 1.8 + fx.vel[i3 + 2]) * dt;
      if (pos[i3 + 1] < cd) {
        pos[i3] = cam.x + (Math.random() - 0.5) * 12;
        pos[i3 + 1] = cam.y + 3 + Math.random() * 6;
        pos[i3 + 2] = cam.z + (Math.random() - 0.5) * 12;
        // hiss near fire: leave a little spark depression handled in fire update
      }
    }
    // snow
    if (wx.snow > 0.02) {
      spos[i3] += (wxWindX * 0.6 + Math.sin(i + performance.now() / 900) * 0.2) * dt;
      spos[i3 + 1] += (-0.7 - wx.snow * 0.8) * dt;
      spos[i3 + 2] += (wxWindZ * 0.6) * dt;
      if (spos[i3 + 1] < cd) {
        spos[i3] = cam.x + (Math.random() - 0.5) * 12;
        spos[i3 + 1] = cam.y + 2 + Math.random() * 7;
        spos[i3 + 2] = cam.z + (Math.random() - 0.5) * 12;
      }
    }
  }
  if (wx.rain > 0.02) fx.rain.geometry.attributes.position.needsUpdate = !0;
  if (wx.snow > 0.02) fx.snow.geometry.attributes.position.needsUpdate = !0;

  // audio: rain vs wind hiss
  try {
    if (CF_sfx && CF_sfx.ctx) {
      let precip = Math.max(wx.rain, wx.snow * 0.5);
      CF_updateWeatherAudio(
        precip * 1.4 + (wx.kind === "wind" ? 0.05 : 0),
        wx.cover
      );
      if (CF_rest.weatherAudio && wx.kind === "wind" && wx.rain < 0.05) {
        CF_rest.weatherAudio.filter.frequency.value = 450;
        let t = CF_sfx.ctx.currentTime;
        CF_rest.weatherAudio.gain.gain.linearRampToValueAtTime(
          Math.min(0.18, wx.windMs / 40),
          t + 0.3
        );
      }
    }
  } catch (e) {}
}

function CF_weatherFogDensity(baseNight) {
  let wx = CF_rest.wx;
  return (
    0.018 +
    baseNight * 0.03 +
    wx.fog * 0.09 +
    wx.rain * 0.035 +
    wx.snow * 0.04 +
    wx.wet * 0.01
  );
}

function CF_weatherFireMul() {
  let wx = CF_rest.wx;
  // rain suppresses; wind feeds then can starve if too wet
  return Math.max(
    0.25,
    1 - wx.rain * 0.55 - wx.snow * 0.25 + Math.min(0.2, (wx.windMs || 0) / 40)
  );
}

function CF_poseForZone(zone) {
  if (zone === "fire") return CF_sitPose();
  if (zone === "sleep") return CF_sleepPose();
  if (zone === "sky") return CF_stargazePose();
  // explore
  if (CF_rest.explorePose) {
    let s = CF_rest.explorePose;
    return {
      target: s.target.clone(),
      radius: s.radius,
      height: s.height,
      azimuth: s.azimuth,
      pitchAngle: s.pitchAngle,
    };
  }
  return {
    target: new z(0, 0, 0),
    radius: 48 * ld,
    height: 50 * ld,
    azimuth: eE ? eE.azimuth : 0,
    pitchAngle: (Math.PI / 180) * 2,
  };
}

function CF_goZone(zone) {
  if (!zone) zone = "explore";
  if (zone !== "explore" && !(CF_fire && CF_fire.lit)) return;
  if (CF_rest.zone === "explore" && zone !== "explore" && eE) {
    CF_rest.explorePose = CF_snapshotCam();
    CF_rest.saved = CF_rest.explorePose;
  }
  CF_rest.zoneFrom = CF_rest.zone;
  CF_rest.zone = zone;
  CF_rest.zoneBlend = 0;
  CF_rest.transitioning = !0;
  // Recompute sit approach when (re)entering fire so clearance matches current logs
  if (zone === "fire") CF_invalidateSitPose();
  if (typeof CF_journalNoteZone === "function") CF_journalNoteZone(zone);
  CF_rest.mode =
    zone === "fire"
      ? "sit"
      : zone === "sleep"
        ? "sleep"
        : zone === "sky"
          ? "stargaze"
          : null;
  CF_rest.want = zone === "explore" ? 0 : 1;
  // Soft night ramp target — actual nightForce lerps in CF_updateZones
  CF_rest.nightForceWant =
    zone === "sleep" || zone === "sky" ? 1 : zone === "fire" ? 0.3 : 0;
  CF_setRestAudio(CF_rest.mode);
  // Longer ambience crossfade on zone change
  if (typeof CF_fxAmb !== "undefined" && CF_fxAmb && CF_fxAmb.master) {
    try {
      let ctx = CF_fxAmb.ctx;
      if (ctx) {
        let t = ctx.currentTime;
        let g = CF_fxAmb.master.gain;
        let cur = g.value;
        g.cancelScheduledValues(t);
        g.setValueAtTime(cur, t);
        g.linearRampToValueAtTime(Math.max(0.02, cur * 0.55), t + 0.18);
        g.linearRampToValueAtTime(cur, t + 0.85);
      }
    } catch (e) {}
  }
  if (zone === "fire" || zone === "sleep" || zone === "sky") {
    CF_ensureBag().visible = !0;
  } else if (CF_rest.bag) {
    CF_rest.bag.visible = !1;
  }
  if (zone === "sky") {
    let chip = document.getElementById("cf-sky-chip");
    if (chip) chip.textContent = "Locating sky…";
    let runSky = (geo) => {
      if (CF_rest.zone !== "sky") return;
      if (geo) {
        CF_installStarfield(CF_buildAccurateStars(geo.lat, geo.lon));
        CF_fetchWeather(geo.lat, geo.lon);
      } else {
        CF_installStarfield(CF_buildGenericStars());
        CF_applyWeatherToSky();
      }
    };
    if (CF_rest.geo) runSky(CF_rest.geo);
    else CF_requestGeo().then(runSky);
  } else if (zone === "explore") {
    CF_disposeStars();
  }
  CF_setRestCta();
  CF_collapseMenu(!0);
}

function CF_updateZones(dt) {
  // Ease night force toward zone target (sleep/sky darken smoothly)
  let wantNF =
    CF_rest.nightForceWant != null
      ? CF_rest.nightForceWant
      : CF_rest.nightForce || 0;
  CF_rest.nightForce += (wantNF - CF_rest.nightForce) * Math.min(1, dt * 0.85);

  // While lighting focus owns the orbit, skip zone camera writes (UI/audio still fire-zone)
  let focusOwns =
    typeof CF_camFocus !== "undefined" && CF_camFocus && eE;

  if (CF_rest.zoneBlend < 1) {
    // ~1.8–2.2s zone camera ease (was ~0.75s) — continuous, not a hard cut
    CF_rest.zoneBlend = Math.min(1, CF_rest.zoneBlend + dt * 0.52);
    if (!focusOwns) {
      let a = CF_poseForZone(CF_rest.zoneFrom);
      let b = CF_poseForZone(CF_rest.zone);
      let t = CF_rest.zoneBlend;
      // smootherstep for gentler ease-in/out
      t = t * t * t * (t * (t * 6 - 15) + 10);
      if (eE && a && b) {
        if (eE.target.lerpVectors) eE.target.lerpVectors(a.target, b.target, t);
        else {
          eE.target.copy(a.target);
          eE.target.lerp(b.target, t);
        }
        eE.radius = a.radius + (b.radius - a.radius) * t;
        eE.height = a.height + (b.height - a.height) * t;
        eE.pitchAngle = a.pitchAngle + (b.pitchAngle - a.pitchAngle) * t;
        let d = b.azimuth - a.azimuth;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        eE.azimuth = a.azimuth + d * t;
        eE.azimuthVelocity = 0;
      }
    }
    if (CF_rest.zoneBlend >= 1) CF_rest.transitioning = !1;
  } else if (CF_rest.zone !== "explore" && !focusOwns) {
    CF_applyPose(CF_poseForZone(CF_rest.zone), Math.min(1, dt * 1.6));
  }
  CF_rest.blend = CF_rest.zone === "explore" ? 0 : CF_rest.zoneBlend;
}

// Override enter helpers to use zones
function CF_enterSit() {
  CF_goZone("fire");
}
function CF_enterSleep() {
  CF_goZone("sleep");
}
function CF_enterStargaze() {
  CF_goZone("sky");
}
function CF_wake() {
  if (CF_rest.zone !== "sleep" && CF_rest.mode !== "sleep") return;
  CF_goZone("fire");
}
function CF_exitRest(opts) {
  opts = opts || {};
  if (opts.stand) CF_goZone("explore");
  else {
    CF_rest.mode = null;
    CF_rest.want = 0;
    CF_rest.nightForceWant = 0;
    CF_setRestAudio(null);
    CF_setRestCta();
  }
}

function CF_bootWeather() {
  CF_requestGeo().then((geo) => {
    if (!geo) return;
    CF_fetchWeather(geo.lat, geo.lon);
  });
}

// wrap updateRest
var CF_updateRest_core = CF_updateRest;
CF_updateRest = function (dt) {
  CF_updateZones(dt);
  CF_updateWeatherFx(dt);
  // stars / glow from previous body
  if (CF_rest.zone === "sky" && eE) {
    CF_rest.parallax.x +=
      (eE.azimuthVelocity * 8 - CF_rest.parallax.x) * 0.05;
    CF_rest.parallax.y += (eE.pitchAngle * 0.3 - CF_rest.parallax.y) * 0.05;
    let px = CF_rest.parallax.x;
    let py = CF_rest.parallax.y;
    if (CF_rest.stars) CF_rest.stars.position.set(px * 0.15, py * 0.1, 0);
    if (CF_rest.milky) CF_rest.milky.position.set(px * 0.28, py * 0.18, 0);
    if (CF_rest.lines) CF_rest.lines.position.set(px * 0.15, py * 0.1, 0);
    if (CF_rest.moon) CF_rest.moon.lookAt($T.position);
  }
  let t = performance.now() / 1000;
  if (CF_rest.stars && CF_rest.stars.material) {
    CF_rest.stars.material.size =
      0.08 + 0.02 * Math.sin(t * 2.3) + 0.015 * Math.sin(t * 5.1);
  }
  if (CF_rest.faceGlow && CF_fire && CF_fire.lit) {
    let warm =
      CF_fire.intensity *
      (CF_rest.zone === "sleep"
        ? 0.55
        : CF_rest.zone === "sky"
          ? 0.25
          : CF_rest.zone === "fire"
            ? 0.85
            : 0);
    CF_rest.faceGlow.intensity = warm * 1.4;
  }
  if (CF_rest.zone === "sleep" && eE) eE.azimuthVelocity *= 0.5;
};

var CF_setRestCta_core = CF_setRestCta;
CF_setRestCta = function () {
  let sit = document.getElementById("cf-sit");
  let sleep = document.getElementById("cf-sleep");
  let star = document.getElementById("cf-stargaze");
  let stand = document.getElementById("cf-stand");
  let wake = document.getElementById("cf-wake-overlay");
  let bar = document.getElementById("cf-rest-bar");
  let lit = !!(CF_fire && CF_fire.lit && CF_progress.fireLit);
  let zone = CF_rest.zone || "explore";
  if (bar) {
    let showBar = lit && zone !== "sleep";
    bar.classList.toggle("is-visible", showBar);
    bar.setAttribute("aria-hidden", showBar ? "false" : "true");
  }
  if (sit) sit.classList.toggle("is-hidden", zone === "fire" || zone === "sky");
  if (sleep)
    sleep.classList.toggle("is-hidden", !(zone === "fire" || zone === "sky"));
  if (star)
    star.classList.toggle(
      "is-hidden",
      !(zone === "fire" || zone === "sleep" || zone === "sky")
    );
  if (stand)
    stand.classList.toggle("is-hidden", !(zone === "fire" || zone === "sky"));
  if (wake) {
    let show = zone === "sleep";
    wake.classList.toggle("is-visible", show);
    wake.setAttribute("aria-hidden", show ? "false" : "true");
  }
  let sky = document.getElementById("cf-sky-chip");
  if (sky) sky.classList.toggle("is-visible", zone === "sky");
};

var CF_fetchWeather_orig = CF_fetchWeather;
CF_fetchWeather = function (lat, lon) {
  if (typeof CF_isOffline === "function" ? CF_isOffline() : !navigator.onLine) {
    if (typeof CF_syncWeatherState === "function") CF_syncWeatherState();
    return Promise.resolve(CF_rest.weather);
  }
  let url =
    "https://api.open-meteo.com/v1/forecast?latitude=" +
    lat +
    "&longitude=" +
    lon +
    "&current=cloud_cover,precipitation,weather_code,is_day,wind_speed_10m,wind_direction_10m,temperature_2m,relative_humidity_2m";
  return fetch(url)
    .then((r) => r.json())
    .then((j) => {
      CF_rest.weather = j.current || null;
      CF_syncWeatherState();
      return CF_rest.weather;
    })
    .catch(() => {
      if (typeof CF_setOffline === "function") CF_setOffline(!0);
      CF_syncWeatherState();
      return CF_rest.weather;
    });
};

var CF_bindRestUI_orig = CF_bindRestUI;
CF_bindRestUI = function () {
  CF_bindRestUI_orig();
  CF_tap(document.getElementById("cf-stand"), () => CF_goZone("explore"));
  CF_bootWeather();
  if (typeof CF_bindExtrasUI === "function") CF_bindExtrasUI();
};

/* Firekeeper-inspired fire VFX — Three.js reimplementation (no copied shaders/assets) */
var CF_flameAtlas = null,
  CF_bloomPass = null,
  CF_bloomStrength = null,
  CF_camFocus = null;

/** Bake a 4×4 procedural flame flipbook atlas (unique frames, additive-friendly). */
function CF_bakeFlameAtlas() {
  if (CF_flameAtlas) return CF_flameAtlas;
  let cols = 4,
    rows = 4,
    fw = 96,
    fh = 160;
  let c = document.createElement("canvas");
  c.width = fw * cols;
  c.height = fh * rows;
  let ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let fi = row * cols + col;
      let ox = col * fw,
        oy = row * fh;
      ctx.save();
      ctx.translate(ox, oy);
      // base teardrop
      let g = ctx.createRadialGradient(
        fw * 0.5,
        fh * 0.82,
        3,
        fw * 0.5,
        fh * 0.35,
        fw * 0.48
      );
      g.addColorStop(0, "rgba(255,255,245,1)");
      g.addColorStop(0.12, "rgba(255,240,170,1)");
      g.addColorStop(0.32, "rgba(255,170,40,0.98)");
      g.addColorStop(0.55, "rgba(255,78,8,0.82)");
      g.addColorStop(0.78, "rgba(140,18,0,0.35)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      let lean = Math.sin(fi * 1.7) * 10;
      ctx.moveTo(fw * 0.5 + lean * 0.2, fh * 0.95);
      ctx.bezierCurveTo(
        fw * 0.15 + lean,
        fh * 0.7,
        fw * 0.2 + lean * 0.5,
        fh * 0.25,
        fw * 0.5 + lean * 0.3,
        fh * 0.06
      );
      ctx.bezierCurveTo(
        fw * 0.8 - lean * 0.5,
        fh * 0.25,
        fw * 0.85 - lean,
        fh * 0.7,
        fw * 0.5 + lean * 0.2,
        fh * 0.95
      );
      ctx.fill();
      // secondary lick
      ctx.globalCompositeOperation = "lighter";
      for (let k = 0; k < 3; k++) {
        let lx = fw * (0.35 + k * 0.15) + Math.sin(fi + k) * 6;
        let lg = ctx.createLinearGradient(lx, fh * 0.9, lx + lean * 0.4, fh * 0.15);
        lg.addColorStop(0, "rgba(255,255,210,0.55)");
        lg.addColorStop(0.4, "rgba(255,140,30,0.4)");
        lg.addColorStop(1, "rgba(255,40,0,0)");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(lx, fh * 0.9);
        ctx.quadraticCurveTo(
          lx + 10 + Math.sin(fi * 2 + k) * 8,
          fh * 0.5,
          lx + lean * 0.5,
          fh * 0.12 + k * 8
        );
        ctx.quadraticCurveTo(lx - 6, fh * 0.5, lx - 5, fh * 0.9);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  let tex = new rn(c);
  tex.needsUpdate = !0;
  tex.colorSpace = typeof qe !== "undefined" ? qe : tex.colorSpace;
  tex.wrapS = tex.wrapT = 1001; // ClampToEdge
  tex.magFilter = 1006; // Linear
  tex.minFilter = 1006;
  CF_flameAtlas = {
    tex,
    cols,
    rows,
    frames: cols * rows,
    fw,
    fh,
  };
  return CF_flameAtlas;
}

function CF_setFlipFrame(mat, frame) {
  let a = CF_bakeFlameAtlas();
  let f = ((frame % a.frames) + a.frames) % a.frames;
  let col = f % a.cols;
  let row = Math.floor(f / a.cols);
  // Three UV: origin bottom-left; our canvas row0 is top — flip V
  let vRow = a.rows - 1 - row;
  if (mat.map) {
    mat.map.repeat.set(1 / a.cols, 1 / a.rows);
    mat.map.offset.set(col / a.cols, vRow / a.rows);
    mat.map.needsUpdate = !0;
  }
}

function CF_makeFlipFlameMat(seed) {
  let a = CF_bakeFlameAtlas();
  // Each tongue needs its own Texture so flipbook offsets do not fight
  let tex;
  try {
    tex = a.tex.clone();
  } catch (e) {
    tex = a.tex;
  }
  tex.repeat.set(1 / a.cols, 1 / a.rows);
  tex.offset.set(0, 0);
  tex.needsUpdate = !0;
  let mat = new ti({
    map: tex,
    transparent: !0,
    depthWrite: !1,
    depthTest: !1,
    blending: 2,
    side: 2,
    opacity: 1,
  });
  mat.userData.flipSeed = seed || 0;
  mat.userData.flipFrame = seed || 0;
  CF_setFlipFrame(mat, seed || 0);
  return mat;
}

/** Soft circular sprite — Points without a map render as blocky squares. */
function CF_softDiscTex(color) {
  let c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  let ctx = c.getContext("2d");
  let g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, color || "rgba(255,240,180,1)");
  g.addColorStop(0.35, "rgba(255,160,40,0.85)");
  g.addColorStop(0.7, "rgba(255,60,0,0.25)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  let tex = new rn(c);
  tex.needsUpdate = !0;
  return tex;
}

/** Birch-tinted bark variant for kindling / mixed wood. */
function CF_birchMat() {
  let c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  let ctx = c.getContext("2d");
  ctx.fillStyle = "#e8e0d2";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    let y = Math.random() * 256;
    ctx.strokeStyle = "rgba(30,28,26," + (0.35 + Math.random() * 0.45) + ")";
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(80, y + (Math.random() - 0.5) * 8, 180, y + (Math.random() - 0.5) * 8, 256, y);
    ctx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = "rgba(20,18,16,0.55)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 18, 1.5);
  }
  let tex = new rn(c);
  tex.needsUpdate = !0;
  return new Fa({ map: tex, roughness: 0.92, metalness: 0 });
}

function CF_addStoneRing(root, radius) {
  radius = radius || 0.62;
  let stones = [];
  let n = 12;
  let mat = new Fa({ color: 0x5a5854, roughness: 0.94, metalness: 0.04 });
  let mat2 = new Fa({ color: 0x6e6a64, roughness: 0.9, metalness: 0.02 });
  for (let i = 0; i < n; i++) {
    let a = (i / n) * Math.PI * 2 + 0.08;
    let r = radius + (i % 3) * 0.02;
    let s = 0.055 + (i % 4) * 0.012;
    let geo = new wa(s * 0.85, s, s * 1.15, 6);
    let m = new pi(geo, i % 2 ? mat : mat2);
    m.position.set(Math.cos(a) * r, s * 0.35, Math.sin(a) * r);
    m.rotation.set(Math.random() * 0.4, a, Math.random() * 0.5);
    m.castShadow = !0;
    m.receiveShadow = !0;
    root.add(m);
    stones.push(m);
  }
  return stones;
}

function CF_addKindling(root, fox, foz, clearR) {
  let twigs = [];
  let birch = CF_birchMat();
  let dark = CF_woodMat();
  let n = 5;
  for (let i = 0; i < n; i++) {
    let a = (i / n) * Math.PI * 2 + 0.3;
    let len = 0.18 + (i % 3) * 0.04;
    let geo = new wa(0.008, 0.012, len, 5);
    geo.translate(0, len * 0.45, 0);
    let m = new pi(geo, i % 2 ? birch : dark);
    // Keep kindling at the ring edge so it does not occlude the flame pocket
    let dist = Math.max(clearR * 1.15, 0.16) + (i % 3) * 0.02;
    m.position.set(fox + Math.cos(a) * dist, 0.01, foz + Math.sin(a) * dist);
    m.lookAt(fox, 0.08, foz);
    m.castShadow = !0;
    root.add(m);
    twigs.push(m);
  }
  return twigs;
}

function CF_addAirGlow(root, fox, foy, foz, profile) {
  // Soft radial discs only (no solid camera-facing rectangles / blocky sprites)
  let layers = [];
  let soft = CF_softDiscTex("rgba(255,200,120,1)");
  let sizes = [0.42, 0.7];
  let opac = [0.16, 0.08];
  for (let i = 0; i < sizes.length; i++) {
    let mat = new ti({
      map: soft,
      color: i === 0 ? 0xffe0a0 : 0xff8a30,
      transparent: !0,
      opacity: opac[i],
      depthWrite: !1,
      depthTest: !1,
      blending: 2,
      side: 2,
    });
    let mesh = new pi(
      new Ta(sizes[i] * profile.flameW, sizes[i] * profile.flameH * 0.7),
      mat
    );
    mesh.position.set(fox, foy + 0.16 + i * 0.1, foz);
    mesh.frustumCulled = !1;
    mesh.renderOrder = 3;
    root.add(mesh);
    layers.push({ mesh, baseOp: opac[i], baseY: mesh.position.y });
  }
  // Ground bloom disc (wider than ash bounce)
  let ground = new pi(
    new Ta(1.35, 1.35),
    new ti({
      map: CF_softDiscTex("rgba(255,110,30,1)"),
      color: 0xff6020,
      transparent: !0,
      opacity: 0.09,
      depthWrite: !1,
      blending: 2,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(fox, 0.006, foz);
  ground.frustumCulled = !1;
  root.add(ground);
  layers.push({ mesh: ground, baseOp: 0.09, ground: !0 });
  return layers;
}

function CF_makeScorchMat() {
  let c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  let ctx = c.getContext("2d");
  let g = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  g.addColorStop(0, "rgba(12,8,6,0.95)");
  g.addColorStop(0.35, "rgba(28,18,12,0.85)");
  g.addColorStop(0.65, "rgba(40,28,18,0.45)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = "rgba(8,6,4," + (0.15 + Math.random() * 0.35) + ")";
    ctx.beginPath();
    ctx.arc(40 + Math.random() * 176, 40 + Math.random() * 176, 1 + Math.random() * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  let tex = new rn(c);
  tex.needsUpdate = !0;
  return new ti({
    map: tex,
    transparent: !0,
    depthWrite: !1,
    opacity: 0.9,
  });
}

/** Soft multi-scale screen bloom — strength driven by fire intensity. */
function CF_ensureFireBloom() {
  if (CF_bloomPass || typeof oE === "undefined" || !oE || typeof HT === "undefined")
    return;
  try {
    let uStrength = { value: 0 };
    let uRes = { value: typeof R !== "undefined" ? new R(1024, 1024) : { x: 1024, y: 1024 } };
    let mat = new Na({
      name: "CF_FireBloom",
      uniforms: {
        tDiffuse: { value: null },
        uStrength: uStrength,
        uRes: uRes,
      },
      vertexShader:
        "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
      fragmentShader: [
        "precision highp float;",
        "uniform sampler2D tDiffuse;",
        "uniform float uStrength;",
        "uniform vec2 uRes;",
        "varying vec2 vUv;",
        "float luma(vec3 c){return dot(c,vec3(0.2126,0.7152,0.0722));}",
        "void main(){",
        "  vec4 base=texture2D(tDiffuse,vUv);",
        "  if(uStrength<0.001){gl_FragColor=base;return;}",
        "  vec2 px=1.0/max(uRes,vec2(1.0));",
        "  vec3 acc=vec3(0.0); float wsum=0.0;",
        "  for(int i=-2;i<=2;i++){",
        "    for(int j=-2;j<=2;j++){",
        "      float d=float(i*i+j*j);",
        "      float w=exp(-d*0.38);",
        "      vec3 s=texture2D(tDiffuse,vUv+vec2(float(i),float(j))*px*2.4).rgb;",
        "      float l=luma(s);",
        "      float k=smoothstep(0.52,0.92,l)/(1.0+l*0.35);",
        "      acc+=s*k*w; wsum+=w;",
        "    }",
        "  }",
        "  vec3 bloom=acc/max(wsum,0.001);",
        "  vec3 acc2=vec3(0.0); float w2=0.0;",
        "  for(int i=-2;i<=2;i++){",
        "    for(int j=-2;j<=2;j++){",
        "      float d=float(i*i+j*j);",
        "      float w=exp(-d*0.16);",
        "      vec3 s=texture2D(tDiffuse,vUv+vec2(float(i),float(j))*px*6.0).rgb;",
        "      float l=luma(s);",
        "      float k=smoothstep(0.6,1.05,l)/(1.0+l*0.28);",
        "      acc2+=s*k*w; w2+=w;",
        "    }",
        "  }",
        "  bloom+=(acc2/max(w2,0.001))*0.7;",
        "  gl_FragColor=vec4(base.rgb+bloom*uStrength,base.a);",
        "}",
      ].join("\n"),
    });
    let pass = new HT(mat);
    CF_bloomStrength = uStrength;
    CF_bloomPass = pass;
    pass.setSize = function (w, h) {
      uRes.value.x = w;
      uRes.value.y = h;
    };
    // Insert before OutputPass (last)
    let passes = oE.passes;
    if (passes && passes.length) {
      passes.splice(passes.length - 1, 0, pass);
      try {
        let sz = ZT.getSize(typeof R !== "undefined" ? new R() : { x: 0, y: 0 });
        pass.setSize(sz.x * (ZT.getPixelRatio ? ZT.getPixelRatio() : 1), sz.y * (ZT.getPixelRatio ? ZT.getPixelRatio() : 1));
      } catch (e) {}
    }
  } catch (e) {
    console.warn("CF bloom", e);
  }
}

/**
 * Smooth camera ease toward the fire clearing when lighting —
 * leaves the stump/log work view for a watch-the-flame framing.
 */
function CF_focusCamOnFire(opts) {
  opts = opts || {};
  if (!eE || typeof CF_firePos !== "function") return;
  let fp = CF_firePos();
  let from =
    typeof CF_snapshotCam === "function" ? CF_snapshotCam() : null;
  if (!from) {
    from = {
      azimuth: eE.azimuth,
      radius: eE.radius,
      height: eE.height,
      pitchAngle: eE.pitchAngle,
      target: eE.target.clone(),
    };
  }
  // Orbit offset is (sin(az)*r, cos(az)*r). Place the camera on the FAR side
  // of the fire from the stump/origin so the work stump leaves the frame.
  let outward = Math.atan2(fp.x, fp.z);
  let sit =
    typeof CF_sitPose === "function" ? CF_sitPose() : null;
  // Blend sit clearance azimuth toward outward so logs stay clear AND stump is behind
  let az = outward;
  if (sit) {
    let d = sit.azimuth - outward;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    // Keep at most ~35° off the outward radial so stump stays out
    d = Math.max(-0.6, Math.min(0.6, d));
    az = outward + d;
  }
  // Watch framing: far enough to clear log tops and see into the pocket
  let watchR = Math.max(sit && sit.radius > 1.2 ? sit.radius : 0, 1.72);
  let to = {
    target: new z(fp.x, cd + 0.18, fp.z),
    radius: watchR,
    height: cd + 0.78,
    azimuth: az,
    pitchAngle: -0.16,
  };
  // Snapshot from again next frame if orbit was mid-update
  CF_camFocus = {
    from,
    to,
    t: 0,
    dur: opts.dur || 1.6,
  };
  // Snap a first step so the turn is visible immediately
  if (eE.target && to.target) {
    eE.target.lerp(to.target, 0.12);
    eE.radius += (to.radius - eE.radius) * 0.12;
    eE.height += (to.height - eE.height) * 0.12;
  }
  // Soft night nudge while watching the light
  if (typeof CF_rest !== "undefined") {
    if (CF_rest.nightForceWant == null || CF_rest.nightForceWant < 0.25)
      CF_rest.nightForceWant = Math.max(CF_rest.nightForceWant || 0, 0.22);
  }
}

function CF_updateCamFocus(dt) {
  if (!CF_camFocus || !eE) return;
  // Sleep/sky zones own the camera — drop light-fire focus
  if (
    typeof CF_rest !== "undefined" &&
    (CF_rest.zone === "sky" || CF_rest.zone === "sleep")
  ) {
    CF_camFocus = null;
    return;
  }
  CF_camFocus.t += dt;
  let u = Math.min(1, CF_camFocus.t / Math.max(0.05, CF_camFocus.dur));
  let t = u * u * u * (u * (u * 6 - 15) + 10);
  let a = CF_camFocus.from,
    b = CF_camFocus.to;
  // Manual components — avoid relying on lerpVectors identity quirks
  let ax = a.target.x,
    ay = a.target.y,
    az = a.target.z;
  eE.target.set(
    ax + (b.target.x - ax) * t,
    ay + (b.target.y - ay) * t,
    az + (b.target.z - az) * t
  );
  eE.radius = a.radius + (b.radius - a.radius) * t;
  eE.height = a.height + (b.height - a.height) * t;
  eE.pitchAngle = a.pitchAngle + (b.pitchAngle - a.pitchAngle) * t;
  let d = b.azimuth - a.azimuth;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  eE.azimuth = a.azimuth + d * t;
  eE.azimuthVelocity = 0;
  if (u >= 1) {
    eE.target.set(b.target.x, b.target.y, b.target.z);
    eE.radius = b.radius;
    eE.height = b.height;
    eE.pitchAngle = b.pitchAngle;
    eE.azimuth = b.azimuth;
    CF_camFocus = null;
    // Hand off to fire-zone sit hold without replaying explore→fire blend
    if (typeof CF_rest !== "undefined" && CF_rest.zone === "fire") {
      CF_rest.zoneBlend = 1;
      CF_rest.transitioning = !1;
      CF_rest.blend = 1;
    }
  }
}

function CF_enhanceBuiltFire(fire) {
  if (!fire || !fire.root) return fire;
  let root = fire.root;
  let fox = (fire.fireOffset && fire.fireOffset.x) || 0;
  let foy = (fire.fireOffset && fire.fireOffset.y) || 0.12;
  let foz = (fire.fireOffset && fire.fireOffset.z) || 0;
  let clearR = fire.fireClearR || 0.12;
  let profile = fire.profile || CF_BUILDS.teepee;

  // Replace flame materials with flipbook atlas; draw above logs
  if (fire.flames) {
    for (let i = 0; i < fire.flames.length; i++) {
      let f = fire.flames[i];
      let mat = CF_makeFlipFlameMat(i * 3 + (f.core ? 0 : 2));
      f.mesh.material = mat;
      f.mesh.renderOrder = 5;
      // Lift slightly so tongues clear ring logs
      f.baseY = (f.baseY || f.mesh.position.y) + 0.05;
      f.mesh.position.y = f.baseY;
      f.flipSpeed = 9 + (i % 5) * 1.4 + (f.core ? 2 : 0);
      f.flipFrame = i * 2.1;
    }
  }

  // Soft circular sparks instead of default square Points
  if (fire.sparks && fire.sparks.material) {
    let sm = fire.sparks.material;
    sm.map = CF_softDiscTex("rgba(255,235,160,1)");
    sm.transparent = !0;
    sm.depthWrite = !1;
    sm.depthTest = !1;
    sm.blending = 2;
    sm.size = 0.028;
    sm.sizeAttenuation = !0;
    sm.needsUpdate = !0;
    fire.sparks.renderOrder = 6;
  }
  if (fire.haze && fire.haze.material) {
    fire.haze.material.depthTest = !1;
    fire.haze.material.opacity = Math.min(fire.haze.material.opacity || 0.1, 0.1);
    fire.haze.renderOrder = 4;
  }

  // Stone ring + richer scorch + kindling + air glow
  fire.stones = CF_addStoneRing(root, Math.max(0.58, clearR * 2.8 + 0.32));
  let scorch = new pi(
    new Ta(Math.max(0.85, clearR * 3.2), Math.max(0.85, clearR * 3.2)),
    CF_makeScorchMat()
  );
  scorch.rotation.x = -Math.PI / 2;
  scorch.position.set(fox, 0.01, foz);
  scorch.frustumCulled = !1;
  root.add(scorch);
  fire.scorch = scorch;
  fire.kindling = CF_addKindling(root, fox, foz, clearR);
  fire.airGlow = CF_addAirGlow(root, fox, foy, foz, profile);

  // Bloom catches fire without washing the whole frame
  fire.brightMul = Math.max(fire.brightMul || 1.45, 1.55);
  return fire;
}

function CF_updateFireVfx(dt) {
  // Cam focus is advanced in wE() before eE.update — only VFX here
  let fire = CF_fire;
  if (!fire || !fire.lit) {
    if (CF_bloomStrength) CF_bloomStrength.value *= Math.max(0, 1 - dt * 3);
    return;
  }
  let n = performance.now() / 1000;
  let wet = 0,
    rain = 0;
  if (typeof CF_rest !== "undefined" && CF_rest.wx) {
    wet = CF_rest.wx.wet || 0;
    rain = CF_rest.wx.rain || 0;
  }
  // Flipbook advance
  if (fire.flames) {
    for (let f of fire.flames) {
      f.flipFrame = (f.flipFrame || 0) + dt * (f.flipSpeed || 10) * (0.85 + fire.intensity * 0.4);
      if (f.mesh && f.mesh.material)
        CF_setFlipFrame(f.mesh.material, Math.floor(f.flipFrame));
    }
  }
  // Air glow breathes with intensity / night
  let day = typeof CF_state === "function" ? CF_state().day : 0.5;
  if (fire.airGlow) {
    for (let g of fire.airGlow) {
      if (!g.mesh || !g.mesh.material) continue;
      let op =
        g.baseOp *
        (0.35 + fire.intensity * 1.1) *
        (0.55 + (1 - day) * 0.7);
      g.mesh.material.opacity = Math.min(0.55, op);
      if (!g.ground) {
        g.mesh.lookAt($T.position);
        g.mesh.position.y = g.baseY + 0.02 * Math.sin(n * 2.2);
      }
    }
  }
  // Smoke / sparks respond to wetness
  if (fire.smokes) {
    let smokeMul = 1 + wet * 1.4 + rain * 1.1;
    for (let s of fire.smokes) {
      if (!s.mesh || !s.mesh.material) continue;
      s.mesh.material.opacity = Math.min(
        0.55,
        s.mesh.material.opacity * smokeMul
      );
      // sooty tint when wet
      if (s.mesh.material.color)
        s.mesh.material.color.setRGB(
          0.55 - wet * 0.15,
          0.55 - wet * 0.12,
          0.55 - wet * 0.08
        );
    }
  }
  if (fire.sparks && fire.sparks.material) {
    let sparkBoost = Math.max(0.3, 1 - wet * 0.7 - rain * 0.5);
    fire.sparks.material.opacity = Math.min(
      0.85,
      (0.35 + fire.intensity * 0.4) * sparkBoost
    );
    fire.sparks.material.size = 0.022 + fire.intensity * 0.014 * sparkBoost;
  }
  // Bloom strength tracks fire + night (kept modest so flames stay readable)
  if (CF_bloomStrength) {
    let want =
      fire.intensity *
      (0.14 + (1 - day) * 0.18) *
      Math.min(1, fire.brightMul || 1);
    CF_bloomStrength.value += (want - CF_bloomStrength.value) * Math.min(1, dt * 2.5);
  }
}

// —— wrap build / light / update ——
var CF_buildFire_base = CF_buildFire;
CF_buildFire = function (buildId) {
  let fire = CF_buildFire_base(buildId);
  return CF_enhanceBuiltFire(fire);
};

var CF_lightFire_base = CF_lightFire;
CF_lightFire = function (buildId, opts) {
  opts = opts || {};
  CF_ensureFireBloom();
  CF_lightFire_base(buildId, opts);
  // Light flow: smooth focus onto the pit (not the stump), then hold fire-zone sit.
  CF_invalidateSitPose && CF_invalidateSitPose();
  try {
    if (typeof CF_goZone === "function" && CF_fire && CF_fire.lit) {
      // Enter fire zone for sit UI/audio; camera stays with CF_camFocus until done
      if (typeof CF_rest === "undefined" || CF_rest.zone !== "fire") {
        CF_goZone("fire");
      }
    }
  } catch (e) {}
  CF_focusCamOnFire({ dur: opts.instant ? 1.05 : 1.7 });
};

var CF_updateFire_base = CF_updateFire;
CF_updateFire = function (dt) {
  CF_updateFire_base(dt);
  CF_updateFireVfx(dt);
};

var CF_boot_fireVfx = typeof CF_boot === "function" ? CF_boot : null;
if (CF_boot_fireVfx) {
  CF_boot = function (e, t, n, r) {
    CF_boot_fireVfx(e, t, n, r);
    CF_ensureFireBloom();
    CF_bakeFlameAtlas();
  };
}

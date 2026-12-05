import * as THREE from "three";
import { OrbitCamera } from "./camera.js";
import { AudioSystem } from "./audio.js";
import { getDayNightState, lightingFromState } from "./dayNight.js";
import { Headlamp } from "./headlamp.js";
import { createGrassField } from "./grass.js";
import {
  createBarkTexture,
  createEndGrainTexture,
  createInnerGrainTexture,
  createGroundTexture,
} from "./textures.js";
import {
  createMaterials,
  createStump,
  createLog,
  splitLogMesh,
  createAxe,
  AxeAnimator,
} from "./wood.js";

const INCH = 0.0254;
const isMobile = /Mobi|Android|iPhone/i.test(navigator.userAgent);

// --- Loading UI ---
const TOTAL_ASSETS = 8;
let loaded = 0;
const loadingEl = document.getElementById("loading");
const loadingCount = document.getElementById("loading-count");
const loadingBar = document.getElementById("loading-bar");
loadingCount.textContent = `0 / ${TOTAL_ASSETS}`;

function progress() {
  loaded = Math.min(TOTAL_ASSETS, loaded + 1);
  loadingCount.textContent = `${loaded} / ${TOTAL_ASSETS}`;
  loadingBar.style.width = `${(loaded / TOTAL_ASSETS) * 100}%`;
}

function hideLoading() {
  if (!loadingEl) return;
  loadingEl.classList.add("hidden");
  setTimeout(() => loadingEl.remove(), 600);
}

function showHint() {
  const r = document.getElementById("hint-overlay");
  if (!r) return;
  if (isMobile) {
    const action = r.querySelector(".hint-action");
    if (action) action.textContent = "Tap to split";
  }
  r.style.display = "";
  const dismiss = () => {
    r.classList.add("fade-out");
    setTimeout(() => r.remove(), 1000);
    window.removeEventListener("pointerdown", dismiss);
  };
  window.addEventListener("pointerdown", dismiss);
}

document.addEventListener("selectstart", (e) => e.preventDefault());
document.addEventListener("contextmenu", (e) => e.preventDefault());

// --- Renderer / Scene ---
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isMobile
  ? THREE.BasicShadowMap
  : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.05,
  80
);

const orbit = new OrbitCamera(camera, renderer.domElement);

// Lights (day defaults matching reference sun az/el)
const sun = new THREE.DirectionalLight(0xfff2cc, 4);
const az = (120 * Math.PI) / 180;
const el = (30 * Math.PI) / 180;
sun.position.set(
  Math.cos(az) * Math.cos(el) * 8,
  Math.sin(el) * 8,
  Math.sin(az) * Math.cos(el) * 8
);
sun.castShadow = true;
sun.shadow.mapSize.set(isMobile ? 2048 : 4096, isMobile ? 2048 : 4096);
sun.shadow.camera.left = -6;
sun.shadow.camera.right = 6;
sun.shadow.camera.top = 6;
sun.shadow.camera.bottom = -6;
sun.shadow.camera.near = 0.1;
sun.shadow.camera.far = 50;
sun.shadow.bias = 0;
sun.shadow.normalBias = 0.005;
sun.shadow.radius = 4;
scene.add(sun);

const ambient = new THREE.AmbientLight(0xbad8ff, 2);
scene.add(ambient);

const hemi = new THREE.HemisphereLight(0xbad8ff, 0x3a2a18, 0.35);
scene.add(hemi);

const headlamp = new Headlamp(camera, scene);

scene.fog = new THREE.FogExp2(0x1a1207, 0.02);

// Ground
const groundTexCanvas = createGroundTexture(1024);
progress();
const groundMap = new THREE.CanvasTexture(groundTexCanvas);
groundMap.colorSpace = THREE.SRGBColorSpace;
groundMap.wrapS = groundMap.wrapT = THREE.RepeatWrapping;
groundMap.repeat.set(6, 6);
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(7, 64),
  new THREE.MeshStandardMaterial({
    map: groundMap,
    roughness: 1,
    metalness: 0,
  })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.33 * 0 + 0; // stump sits on y=0; reference groundY ~ -0.33 but stump accounts for it
ground.receiveShadow = true;
scene.add(ground);

const grass = createGrassField({ count: isMobile ? 2800 : 5200, radius: 5 });
scene.add(grass);
progress();

// Textures / materials
const bark = createBarkTexture();
progress();
const endGrain = createEndGrainTexture();
progress();
const innerGrain = createInnerGrainTexture();
progress();
const materials = createMaterials({ bark, endGrain, innerGrain });

const stump = createStump(materials);
scene.add(stump);
progress();

const axe = createAxe();
scene.add(axe);
const axeAnim = new AxeAnimator(axe);
progress();

// Soft sky dome (tinted by day/night)
const skyGeo = new THREE.SphereGeometry(40, 32, 16);
const skyMat = new THREE.MeshBasicMaterial({
  color: 0x8eb7e0,
  side: THREE.BackSide,
  depthWrite: false,
});
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);

const audio = new AudioSystem();
await audio.init(progress);

// --- Game state ---
const raycaster = new THREE.Raycaster();
/** @type {{ mesh: THREE.Mesh, vel?: THREE.Vector3, ang?: THREE.Vector3, settling?: boolean }[]} */
let logPieces = [];
/** @type {{ mesh: THREE.Object3D, vel: THREE.Vector3, ang: THREE.Vector3, life: number }[]} */
let flying = [];
let pile = [];
let pendingSplit = null;
let state = "IDLE"; // IDLE | SPLITTING | SETTLING | STACKING
let lastSplitTime = 0;
let candidate = null;
const splitGuide = new THREE.Group();
const guideMat = new THREE.MeshBasicMaterial({
  color: 0xe8d5b0,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});
const guide = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.35, 0.004), guideMat);
splitGuide.add(guide);
splitGuide.visible = false;
scene.add(splitGuide);

function spawnLog() {
  // Clear remaining tiny bits that aren't piled
  for (const p of logPieces) scene.remove(p.mesh);
  logPieces = [];
  const mesh = createLog(materials);
  mesh.position.set(0, stump.userData.topY + mesh.userData.height / 2, 0);
  scene.add(mesh);
  logPieces.push({ mesh });
  audio.playDrop();
  state = "IDLE";
}

function getSplittable() {
  return logPieces.filter(
    (p) => p.mesh.userData.isSplittable && !p.mesh.userData.isFirewood
  );
}

function raycastSplittable(ndc) {
  if (!ndc) return null;
  raycaster.setFromCamera(ndc, camera);
  const roots = getSplittable().map((p) => p.mesh);
  if (!roots.length) return null;
  const hits = raycaster.intersectObjects(roots, true);
  if (!hits.length) return null;
  const hit = hits[0];
  // Walk up to the registered piece root (Group or Mesh)
  let obj = hit.object;
  let piece = null;
  while (obj) {
    piece = logPieces.find((p) => p.mesh === obj);
    if (piece) break;
    obj = obj.parent;
  }
  return piece ? { piece, point: hit.point.clone() } : null;
}

function computeSplit(piece, point) {
  const right = orbit.getCameraRight();
  return { worldPoint: point, sliceNormal: right };
}

function updateGuide(splitInfo, mesh) {
  if (!splitInfo) {
    splitGuide.visible = false;
    return;
  }
  splitGuide.visible = true;
  splitGuide.position.copy(splitInfo.worldPoint);
  const n = splitInfo.sliceNormal;
  splitGuide.lookAt(splitInfo.worldPoint.clone().add(n));
  const h = mesh.userData.height ?? 0.3;
  guide.scale.set(1, h / 0.35, 1);
}

function performSplit(piece, worldPoint, sliceNormal) {
  state = "SPLITTING";
  const results = splitLogMesh(piece.mesh, worldPoint, sliceNormal);
  if (!results || results.length < 2) {
    console.warn("Split failed");
    state = "IDLE";
    return;
  }

  scene.remove(piece.mesh);
  logPieces = logPieces.filter((p) => p !== piece);

  for (const mesh of results) {
    scene.add(mesh);
    const push =
      mesh.userData.pushDir?.clone?.() ||
      sliceNormal
        .clone()
        .normalize()
        .multiplyScalar(mesh.userData.pushSign ?? 1);
    if (push.lengthSq() < 1e-6) push.set(1, 0, 0);
    push.normalize();

    mesh.position.addScaledVector(push, 0.025);

    if (mesh.userData.isFirewood) {
      const vel = push
        .clone()
        .multiplyScalar(1.8 + Math.random() * 0.9)
        .add(new THREE.Vector3(0, 1.4 + Math.random() * 0.7, 0));
      const ang = new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 10
      );
      flying.push({ mesh, vel, ang, life: 2.8, isFirewood: true });
      mesh.userData.isSplittable = false;
    } else {
      logPieces.push({ mesh });
    }
  }

  audio.playSplit();
  orbit.triggerShake(0.2);
  lastSplitTime = performance.now();
  state = "SETTLING";
}

function startStacking() {
  state = "STACKING";
  // Gather firewood on ground / flying done
  const toStack = [...pile];
  pile = [];
  let i = 0;
  const baseX = 0.85;
  const baseZ = -0.15;
  for (const mesh of toStack) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const target = new THREE.Vector3(
      baseX + col * 0.14 + row * 0.02,
      0.06 + row * 0.11,
      baseZ + (col % 2) * 0.05 - row * 0.04
    );
    animateToPile(mesh, target, i * 0.05);
    i++;
  }
  setTimeout(() => {
    spawnLog();
  }, 400 + toStack.length * 60);
}

function animateToPile(mesh, target, delay) {
  const start = mesh.position.clone();
  const startQ = mesh.quaternion.clone();
  const endQ = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(Math.PI / 2, Math.random() * 0.4, Math.random() * Math.PI)
  );
  const startTime = performance.now() + delay * 1000;
  const dur = 380;
  function step() {
    const now = performance.now();
    if (now < startTime) {
      requestAnimationFrame(step);
      return;
    }
    const u = Math.min(1, (now - startTime) / dur);
    const e = 1 - Math.pow(1 - u, 3);
    mesh.position.lerpVectors(start, target, e);
    mesh.quaternion.slerpQuaternions(startQ, endQ, e);
    if (u < 1) requestAnimationFrame(step);
    else audio.playStack();
  }
  requestAnimationFrame(step);
}

// Optional demo override: ?time=night|dusk|day  (clock remains default)
function resolveDayNight() {
  const q = new URLSearchParams(location.search).get("time");
  if (q === "night") {
    return {
      hour: 22,
      day: 0,
      night: 1,
      twilight: 0,
      isNight: true,
      needsHeadlamp: true,
    };
  }
  if (q === "dusk") {
    return {
      hour: 18.5,
      day: 0.35,
      night: 0.65,
      twilight: 0.9,
      isNight: true,
      needsHeadlamp: true,
    };
  }
  if (q === "day") {
    return {
      hour: 12,
      day: 1,
      night: 0,
      twilight: 0,
      isNight: false,
      needsHeadlamp: false,
    };
  }
  return getDayNightState();
}

// Day/night apply
function applyDayNight() {
  const stateDN = resolveDayNight();
  const L = lightingFromState(stateDN);

  scene.background = new THREE.Color(L.sky.r, L.sky.g, L.sky.b);
  skyMat.color.setRGB(L.sky.r, L.sky.g, L.sky.b);
  if (scene.fog) {
    scene.fog.color.setRGB(L.sky.r, L.sky.g, L.sky.b);
    scene.fog.density = L.fogDensity;
  }

  sun.color.setRGB(L.sunColor.r, L.sunColor.g, L.sunColor.b);
  sun.intensity = L.sunIntensity;
  const azR = (L.azDeg * Math.PI) / 180;
  const elR = (L.elevationDeg * Math.PI) / 180;
  sun.position.set(
    Math.cos(azR) * Math.cos(elR) * 8,
    Math.sin(elR) * 8,
    Math.sin(azR) * Math.cos(elR) * 8
  );
  sun.visible = L.elevationDeg > -2;

  ambient.color.setRGB(L.ambientColor.r, L.ambientColor.g, L.ambientColor.b);
  ambient.intensity = L.ambientIntensity;
  hemi.intensity = 0.15 + stateDN.day * 0.35;
  hemi.color.setRGB(L.sky.r, L.sky.g, L.sky.b);

  renderer.toneMappingExposure = L.exposure;

  headlamp.setNight(stateDN.night, stateDN.needsHeadlamp);
  audio.setNightMix(stateDN.night);

  // Dim grass at night via material emissive-ish isn't available; rely on lights
  return stateDN;
}

// Boot
spawnLog();
hideLoading();
showHint();

window.addEventListener(
  "pointerdown",
  () => {
    audio.unlock();
  },
  { once: true }
);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let last = performance.now();
let dnTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  dnTimer += dt;
  if (dnTimer > 0.5) {
    dnTimer = 0;
    applyDayNight();
  }
  headlamp.update();
  orbit.update(dt);
  grass.userData.update?.(now * 0.001);
  axeAnim.update(dt);

  // Hover guide
  if (state === "IDLE" || state === "SETTLING") {
    const hover = orbit.getHoverNDC();
    const hit = raycastSplittable(hover);
    if (hit) {
      candidate = hit.piece;
      updateGuide(computeSplit(hit.piece, hit.point), hit.piece.mesh);
    } else {
      candidate = null;
      splitGuide.visible = false;
    }
  }

  // Click to split
  if (orbit.wasClick) {
    if (pendingSplit || state === "SPLITTING") {
      orbit.consumeClick();
    } else if (state === "IDLE" || state === "SETTLING") {
      const ndc = orbit.lastClickPos;
      const hit = raycastSplittable(ndc);
      orbit.consumeClick();
      if (hit) {
        const split = computeSplit(hit.piece, hit.point);
        axeAnim.playFromImpact(split.worldPoint, split.sliceNormal);
        pendingSplit = {
          piece: hit.piece,
          worldPoint: split.worldPoint,
          sliceNormal: split.sliceNormal,
          timer: 0.12,
        };
        splitGuide.visible = false;
      }
    } else {
      orbit.consumeClick();
    }
  }

  if (pendingSplit) {
    pendingSplit.timer -= dt;
    if (pendingSplit.timer <= 0) {
      const p = pendingSplit;
      pendingSplit = null;
      performSplit(p.piece, p.worldPoint, p.sliceNormal);
    }
  }

  // Integrate flying pieces
  const g = -9.8;
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    f.vel.y += g * dt;
    f.mesh.position.addScaledVector(f.vel, dt);
    f.mesh.rotation.x += f.ang.x * dt;
    f.mesh.rotation.y += f.ang.y * dt;
    f.mesh.rotation.z += f.ang.z * dt;
    f.life -= dt;
    if (f.mesh.position.y < 0.05) {
      f.mesh.position.y = 0.05;
      f.vel.set(0, 0, 0);
      f.ang.multiplyScalar(0.2);
      if (f.isFirewood) {
        pile.push(f.mesh);
        flying.splice(i, 1);
        audio.playDrop();
      }
    } else if (f.life <= 0) {
      pile.push(f.mesh);
      flying.splice(i, 1);
    }
  }

  if (state === "SETTLING") {
    const splittable = getSplittable();
    const flyingDone = flying.length === 0;
    const waited = performance.now() - lastSplitTime >= 450;
    if (flyingDone && waited) {
      if (splittable.length === 0) startStacking();
      else state = "IDLE";
    }
  }

  renderer.render(scene, camera);
}

applyDayNight();
requestAnimationFrame(frame);

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const bundlePath = path.join(root, "public/assets/index.js");
const stagePath = path.join(__dirname, "cf-stage2-save.js");
const restPath = path.join(__dirname, "cf-rest-modes.js");
const extrasPath = path.join(__dirname, "cf-extras.js");
const lightingPath = path.join(__dirname, "cf-lighting.js");
const ambiencePath = path.join(__dirname, "cf-ambience.js");
const fireVfxPath = path.join(__dirname, "cf-fire-vfx.js");

let s = fs.readFileSync(bundlePath, "utf8");
let stage2 = fs.readFileSync(stagePath, "utf8").replace(/^\/\*[\s\S]*?\*\/\n/, "");
let rest = fs.readFileSync(restPath, "utf8").replace(/^\/\*[\s\S]*?\*\/\n/, "");
let extras = fs.readFileSync(extrasPath, "utf8").replace(/^\/\*[\s\S]*?\*\/\n/, "");
let lighting = fs
  .readFileSync(lightingPath, "utf8")
  .replace(/^\/\*[\s\S]*?\*\/\n/, "");
let ambience = fs
  .readFileSync(ambiencePath, "utf8")
  .replace(/^\/\*[\s\S]*?\*\/\n/, "");
let fireVfx = fs
  .readFileSync(fireVfxPath, "utf8")
  .replace(/^\/\*[\s\S]*?\*\/\n/, "");
// Rest + extras + lighting + ambience + fire VFX must load before wE() starts the frame loop.
// Fire VFX wraps CF_buildFire / CF_lightFire / CF_updateFire after they exist.
const weIdx = stage2.indexOf("function wE()");
if (weIdx < 0) {
  console.error("function wE() missing from stage2");
  process.exit(1);
}
const stage =
  stage2.slice(0, weIdx) +
  rest.trim() +
  "\n" +
  extras.trim() +
  "\n" +
  lighting.trim() +
  "\n" +
  ambience.trim() +
  "\n" +
  fireVfx.trim() +
  "\n" +
  stage2.slice(weIdx);

const replacements = [
  [
    "this.state=yT.SETTLING,this.lastSplitTime=performance.now()}",
    "this.state=yT.SETTLING,this.lastSplitTime=performance.now(),CF_onSplit()}",
  ],
  [
    "case yT.STACKING:this.pile.update(),this.pile.isAnimating||this.spawnLog();break}",
    "case yT.STACKING:this.pile.update(),this.pile.isAnimating||(CF_onStackComplete(this),this.spawnLog());break}",
  ],
  [
    "this.pile.startStacking(e,e=>{e.physicsEntry&&=(this.physics.removeBody(e.physicsEntry),null)},()=>{})}",
    "this.pile.startStacking(e,e=>{e.physicsEntry&&=(this.physics.removeBody(e.physicsEntry),null)},()=>{CF_onStackComplete(this)})}",
  ],
  [
    "xE.materials=t,bE(t),xE.spawnLog(),vE.audio=yE,yE.playBg();",
    "xE.materials=t,bE(t),vE.audio=yE,yE.playBg(),CF_boot(xE,vE,t,yE);",
  ],
];

for (const [a, b] of replacements) {
  if (!s.includes(a)) {
    if (s.includes(b)) {
      console.log("already patched:", a.slice(0, 48));
      continue;
    }
    console.error("MISSING ANCHOR:", a);
    process.exit(1);
  }
  s = s.replace(a, b);
}

const start = s.indexOf("function CF_smooth");
const end = s.indexOf("function wE()");
if (start < 0 || end < 0) {
  console.error("CF markers missing", start, end);
  process.exit(1);
}
// Drop old CF block through trailing wE(); inclusive of previous wE
const weEnd = s.indexOf("wE();", end);
if (weEnd < 0) {
  console.error("wE(); terminator missing");
  process.exit(1);
}
s = s.slice(0, start) + stage.trim() + "\n" + s.slice(weEnd + "wE();".length);

fs.writeFileSync(bundlePath, s);
console.log("Applied stage-2 + save to", bundlePath);

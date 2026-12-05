import * as THREE from "three";

const INCH = 0.0254;

function canvasTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

export function createMaterials(textures) {
  const barkMap = canvasTexture(textures.bark, 1.5, 1);
  const topMap = canvasTexture(textures.endGrain, 1, 1);
  const innerMap = canvasTexture(textures.innerGrain, 1.2, 1);

  const side = new THREE.MeshStandardMaterial({
    map: barkMap,
    roughness: 0.9,
    metalness: 0.0,
  });
  const top = new THREE.MeshStandardMaterial({
    map: topMap,
    roughness: 0.75,
    metalness: 0.0,
  });
  const inner = new THREE.MeshStandardMaterial({
    map: innerMap,
    roughness: 0.8,
    metalness: 0.0,
  });
  return { side, top, inner };
}

export function createStump(materials) {
  const group = new THREE.Group();
  const radius = 15 * INCH;
  const height = 16 * INCH;

  const bodyGeo = new THREE.CylinderGeometry(
    radius * 0.92,
    radius,
    height,
    64,
    1,
    false
  );
  // Distort vertices slightly for organic silhouette
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const n =
      Math.sin(a * 5 + y * 8) * 0.008 + Math.sin(a * 2.3) * 0.01;
    const nr = r + n;
    pos.setXYZ(i, Math.cos(a) * nr, y, Math.sin(a) * nr);
  }
  bodyGeo.computeVertexNormals();

  const body = new THREE.Mesh(bodyGeo, [
    materials.side,
    materials.top,
    materials.top,
  ]);
  body.castShadow = true;
  body.receiveShadow = true;
  body.position.y = height / 2;
  group.add(body);

  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    const chip = new THREE.Mesh(
      new THREE.BoxGeometry(2.5 * INCH, 1.8 * INCH, 4 * INCH),
      materials.side
    );
    chip.position.set(
      Math.cos(a) * radius * 0.88,
      height * (0.25 + (i % 4) * 0.12),
      Math.sin(a) * radius * 0.88
    );
    chip.rotation.y = a;
    chip.rotation.z = (Math.random() - 0.5) * 0.4;
    chip.castShadow = true;
    group.add(chip);
  }

  group.userData.topY = height;
  group.userData.radius = radius;
  return group;
}

function assignLogUserData(mesh, radius, height, materials) {
  mesh.userData.radius = radius;
  mesh.userData.height = height;
  mesh.userData.isLog = true;
  mesh.userData.isSplittable = true;
  mesh.userData.isFirewood = false;
  mesh.userData.sideMaterial = materials.side;
  mesh.userData.topMaterial = materials.top;
  mesh.userData.innerMaterial = materials.inner;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
}

export function createLog(materials, opts = {}) {
  const radius = opts.radius ?? 5.2 * INCH;
  const height = opts.height ?? 13 * INCH;
  const geo = new THREE.CylinderGeometry(
    radius,
    radius * 0.97,
    height,
    48,
    1,
    false
  );
  const mesh = new THREE.Mesh(geo, [
    materials.side.clone(),
    materials.top.clone(),
    materials.top.clone(),
  ]);
  assignLogUserData(mesh, radius, height, materials);
  mesh.userData.splitGeneration = 0;
  return mesh;
}

/**
 * Build a half-cylinder piece cut by a vertical plane.
 * thetaStart/thetaLength define the bark arc; a flat inner face shows grain.
 */
function createHalfPiece({
  radius,
  height,
  thetaStart,
  thetaLength,
  materials,
  generation,
}) {
  const group = new THREE.Group();

  const outer = new THREE.Mesh(
    new THREE.CylinderGeometry(
      radius,
      radius * 0.98,
      height,
      36,
      1,
      false,
      thetaStart,
      thetaLength
    ),
    [materials.side.clone(), materials.top.clone(), materials.top.clone()]
  );
  outer.castShadow = true;
  outer.receiveShadow = true;
  group.add(outer);

  // Flat split face (inner grain)
  const chord = 2 * radius * Math.sin(thetaLength / 2);
  // For a half cut, face spans diameter
  const faceW = 2 * radius * Math.sin(Math.min(Math.PI, thetaLength) / 2);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(faceW, radius * 0.2), height),
    materials.inner.clone()
  );
  // Place face along the bisector of the missing wedge… simpler: along cut edges average
  // Orient face so its normal points toward the removed half
  const mid = thetaStart + thetaLength / 2;
  // For nearly-half pieces, put face through axis along the cut plane (edges at thetaStart & end)
  const cutAngle = thetaStart; // one cut edge; for half, opposite is +pi
  // Actually place plane on the chord of the open side:
  // open side faces angle = thetaStart + thetaLength/2 + PI (outward from arc midpoint? )
  // Cut plane is the plane containing axis and... for half-cylinder from 0 to PI,
  // the flat face is the xz plane along x, facing -z or similar.
  const openMid = thetaStart + thetaLength / 2;
  const faceAngle = openMid + Math.PI; // face outward from remaining wood center of mass? 
  // Center of mass of arc is along openMid; flat face should face opposite the arc bulk → along openMid from axis? 
  // Flat face lies on plane through axis at angles thetaStart and thetaStart+thetaLength — for half that's a diameter plane.
  // Normal of that plane (pointing into the empty half):
  const emptyMid = thetaStart + thetaLength / 2 + Math.PI;
  face.rotation.y = -emptyMid + Math.PI / 2;
  face.position.set(
    Math.cos(emptyMid) * 0.001,
    0,
    Math.sin(emptyMid) * 0.001
  );
  face.castShadow = true;
  face.receiveShadow = true;
  group.add(face);

  // Proxy mesh metadata on group
  const approxR = radius * Math.sqrt(thetaLength / (Math.PI * 2) + 0.15);
  assignLogUserData(group, approxR, height, materials);
  group.userData.splitGeneration = generation;
  group.userData.isGroupPiece = true;
  return group;
}

/**
 * Split piece into two along a world-space vertical plane through worldPoint.
 */
export function splitLogMesh(meshOrGroup, worldPoint, sliceNormal) {
  const materials = {
    side: meshOrGroup.userData.sideMaterial,
    top: meshOrGroup.userData.topMaterial,
    inner: meshOrGroup.userData.innerMaterial,
  };
  const radius = meshOrGroup.userData.radius ?? 5 * INCH;
  const height = meshOrGroup.userData.height ?? 12 * INCH;
  const generation = (meshOrGroup.userData.splitGeneration ?? 0) + 1;

  meshOrGroup.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(meshOrGroup.matrixWorld).invert();
  const localPoint = worldPoint.clone().applyMatrix4(inv);

  // Slice normal in world → yaw angle for cut
  const n = sliceNormal.clone();
  n.y = 0;
  if (n.lengthSq() < 1e-6) n.set(1, 0, 0);
  n.normalize();

  // Cut angle: plane normal in XZ
  // Offset cut from center based on click
  const localN = n.clone().transformDirection(inv);
  localN.y = 0;
  if (localN.lengthSq() < 1e-6) localN.set(1, 0, 0);
  localN.normalize();
  const offset = localPoint.x * localN.x + localPoint.z * localN.z;
  const t = Math.max(-0.55, Math.min(0.55, offset / radius));

  // Unequal halves based on cut offset
  const fracA = 0.5 - t * 0.45; // 0.2..0.8
  const fracB = 1 - fracA;
  const thetaA = Math.max(0.45, Math.min(Math.PI * 1.6, fracA * Math.PI * 2));
  const thetaB = Math.max(0.45, Math.min(Math.PI * 1.6, fracB * Math.PI * 2));

  const cutYaw = Math.atan2(localN.x, localN.z);

  const pieceA = createHalfPiece({
    radius,
    height,
    thetaStart: cutYaw - thetaA / 2,
    thetaLength: thetaA,
    materials,
    generation,
  });
  const pieceB = createHalfPiece({
    radius,
    height,
    thetaStart: cutYaw + Math.PI - thetaB / 2,
    thetaLength: thetaB,
    materials,
    generation,
  });

  for (const p of [pieceA, pieceB]) {
    p.quaternion.copy(meshOrGroup.quaternion);
    p.position.copy(meshOrGroup.position);
    p.scale.copy(meshOrGroup.scale);
  }

  // Classify: after enough splits or small enough → firewood
  for (const p of [pieceA, pieceB]) {
    const volFactor = (p.userData.radius / radius) ** 2;
    const small = generation >= 3 || volFactor < 0.28 || p.userData.radius < 2.2 * INCH;
    p.userData.isFirewood = small;
    p.userData.isSplittable = !small;
  }
  pieceA.userData.pushSign = 1;
  pieceB.userData.pushSign = -1;
  pieceA.userData.pushDir = n.clone();
  pieceB.userData.pushDir = n.clone().negate();

  return [pieceA, pieceB];
}

export function createAxe() {
  const group = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.015, 0.72, 10),
    new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.85 })
  );
  handle.position.y = 0.2;
  group.add(handle);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.1, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0x9aa0a6,
      metalness: 0.85,
      roughness: 0.35,
    })
  );
  head.position.set(0.06, 0.52, 0);
  group.add(head);

  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.02, 0.14),
    new THREE.MeshStandardMaterial({
      color: 0xc5ccd3,
      metalness: 0.9,
      roughness: 0.25,
    })
  );
  blade.position.set(0.12, 0.5, 0);
  group.add(blade);

  group.visible = false;
  return group;
}

export class AxeAnimator {
  constructor(axe) {
    this.axe = axe;
    this.playing = false;
    this.t = 0;
    this.duration = 0.28;
    this.impact = new THREE.Vector3();
    this.normal = new THREE.Vector3(1, 0, 0);
  }

  playFromImpact(worldPoint, sliceNormal) {
    this.playing = true;
    this.t = 0;
    this.impact.copy(worldPoint);
    this.normal.copy(sliceNormal).normalize();
    this.axe.visible = true;
  }

  update(dt) {
    if (!this.playing) return false;
    this.t += dt;
    const u = Math.min(1, this.t / this.duration);
    const ease = u < 0.55 ? (u / 0.55) ** 1.6 : 1 - ((u - 0.55) / 0.45) * 0.15;
    const lift = (1 - ease) * 0.55 + 0.05;
    const back = this.normal.clone().multiplyScalar(-0.35 * (1 - ease));
    this.axe.position.copy(this.impact).add(back);
    this.axe.position.y += lift;

    const right = new THREE.Vector3()
      .crossVectors(this.normal, new THREE.Vector3(0, 1, 0))
      .normalize();
    const look = this.impact.clone().add(this.normal);
    this.axe.up.copy(right);
    this.axe.lookAt(look);
    this.axe.rotateX((-Math.PI / 2) * (1 - ease) - 0.2);

    if (u >= 1) {
      this.playing = false;
      this.axe.visible = false;
      return true;
    }
    return false;
  }
}

import * as THREE from "three";

/** Lightweight instanced grass blades with wind (reference-inspired look). */
export function createGrassField({ count = 4500, radius = 4.5 } = {}) {
  const bladeH = 0.12;
  const bladeW = 0.018;
  const geo = new THREE.PlaneGeometry(bladeW, bladeH, 1, 3);
  geo.translate(0, bladeH / 2, 0);

  const mat = new THREE.MeshStandardMaterial({
    color: 0x3a6b28,
    side: THREE.DoubleSide,
    roughness: 0.95,
    metalness: 0,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWindStrength = { value: 0.04 };
    shader.uniforms.uWindSpeed = { value: 1.4 };
    mat.userData.shader = shader;

    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
      attribute vec3 aOffset;
      attribute float aPhase;
      attribute float aColorMix;
      uniform float uTime;
      uniform float uWindStrength;
      uniform float uWindSpeed;
      varying float vGrassHeight;
      varying float vGrassColorMix;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      float windInfluence = uv.y;
      float windX = sin(uTime * uWindSpeed + aPhase + aOffset.x * 3.0) * uWindStrength * windInfluence;
      float windZ = cos(uTime * uWindSpeed * 0.7 + aPhase + aOffset.z * 2.5) * uWindStrength * 0.4 * windInfluence;
      transformed.x += windX;
      transformed.z += windZ;
      transformed += aOffset;
      vGrassHeight = uv.y;
      vGrassColorMix = aColorMix;`
    );
    shader.fragmentShader =
      `
      varying float vGrassHeight;
      varying float vGrassColorMix;
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      vec3 darkGreen = vec3(0.08, 0.15, 0.04);
      vec3 lightGreen = vec3(0.20, 0.40, 0.10);
      vec3 dryGreen = vec3(0.20, 0.30, 0.10);
      vec3 grassBase = mix(darkGreen, lightGreen, vGrassColorMix);
      grassBase = mix(grassBase, dryGreen, vGrassColorMix * 0.3);
      vec3 grassColor = mix(grassBase * 0.7, grassBase * 1.2, vGrassHeight);
      diffuseColor.rgb = grassColor;`
    );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  const offsets = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const mixes = new Float32Array(count);
  const dummy = new THREE.Object3D();

  let i = 0;
  while (i < count) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * radius;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    // Keep clear of stump center
    if (Math.hypot(x, z) < 0.45) continue;
    offsets[i * 3] = x;
    offsets[i * 3 + 1] = 0;
    offsets[i * 3 + 2] = z;
    phases[i] = Math.random() * Math.PI * 2;
    mixes[i] = Math.random();
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, Math.random() * Math.PI, (Math.random() - 0.5) * 0.2);
    const s = 0.7 + Math.random() * 0.7;
    dummy.scale.set(s, s * (0.8 + Math.random() * 0.6), s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    i++;
  }

  geo.setAttribute("aOffset", new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
  geo.setAttribute("aColorMix", new THREE.InstancedBufferAttribute(mixes, 1));

  mesh.userData.update = (t) => {
    const sh = mat.userData.shader;
    if (sh) sh.uniforms.uTime.value = t;
  };

  return mesh;
}

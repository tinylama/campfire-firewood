import * as THREE from "three";

/**
 * Camera-mounted headlamp for night illumination.
 * Fades in with night amount; off during daytime.
 */
export class Headlamp {
  constructor(camera, scene) {
    this.camera = camera;
    this.intensityTarget = 0;
    this.intensity = 0;

    this.spot = new THREE.SpotLight(0xfff2d6, 0, 12, Math.PI / 7, 0.45, 1.2);
    this.spot.castShadow = true;
    this.spot.shadow.mapSize.set(1024, 1024);
    this.spot.shadow.bias = -0.0002;
    this.spot.shadow.normalBias = 0.02;
    this.spot.visible = false;

    this.target = new THREE.Object3D();
    scene.add(this.target);
    this.spot.target = this.target;

    // Mount slightly above/forward of camera
    this.spot.position.set(0.08, 0.06, 0.02);
    camera.add(this.spot);
    scene.add(camera);

    // Subtle fill so shadowed bark stays readable
    this.fill = new THREE.PointLight(0xa8c4ff, 0, 6, 2);
    this.fill.position.set(-0.15, 0.05, 0.1);
    camera.add(this.fill);
  }

  /**
   * @param {number} nightAmount 0..1
   * @param {boolean} enabled whether headlamp should be active (night)
   */
  setNight(nightAmount, enabled) {
    this.intensityTarget = enabled ? Math.min(1, nightAmount * 1.35) * 3.2 : 0;
    this.fill.targetIntensity = enabled ? nightAmount * 0.55 : 0;
  }

  update() {
    this.intensity += (this.intensityTarget - this.intensity) * 0.08;
    const fillTarget = this.fill.targetIntensity ?? 0;
    this.fill.intensity += (fillTarget - this.fill.intensity) * 0.08;

    const on = this.intensity > 0.02;
    this.spot.visible = on;
    this.spot.intensity = this.intensity;
    this.fill.visible = this.fill.intensity > 0.02;

    // Aim spotlight forward from camera
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const origin = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    this.target.position.copy(origin).addScaledVector(dir, 3.5);
    this.target.updateMatrixWorld();
  }
}

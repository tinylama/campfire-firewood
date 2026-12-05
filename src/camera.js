import * as THREE from "three";

const INCH = 0.0254;

/**
 * Orbit camera matching the reference feel:
 * radius ~48", height ~50", slight pitch, drag-to-rotate, click detection.
 */
export class OrbitCamera {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.azimuth = 0.35;
    this.azimuthVelocity = 0;
    this.radius = 48 * INCH;
    this.height = 50 * INCH;
    this.pitchAngle = (Math.PI / 180) * 2;
    this.target = new THREE.Vector3(0, 0.35, 0);

    this._pointerDown = false;
    this._isDragging = false;
    this._totalDrag = 0;
    this._wasClick = false;
    this._lastClickPos = null;
    this._pointerStart = { x: 0, y: 0 };
    this._pointerPrev = { x: 0, y: 0 };
    this._hoverNDC = null;

    this._shakeEndTime = 0;
    this._wobbleTime = Math.random() * 1000;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);

    domElement.addEventListener("pointerdown", this._onPointerDown);
    domElement.addEventListener("pointermove", this._onPointerMove);
    domElement.addEventListener("pointerup", this._onPointerUp);
    domElement.addEventListener("pointercancel", this._onPointerUp);

    this._updateCameraPosition();
  }

  get wasClick() {
    return this._wasClick;
  }

  get lastClickPos() {
    return this._lastClickPos;
  }

  consumeClick() {
    this._wasClick = false;
  }

  getHoverNDC() {
    return this._hoverNDC;
  }

  getCameraRight() {
    const right = new THREE.Vector3();
    this.camera.getWorldDirection(new THREE.Vector3());
    right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    right.y = 0;
    right.normalize();
    return right;
  }

  triggerShake(duration = 0.18) {
    this._shakeEndTime = performance.now() + duration * 1000;
  }

  _toNDC(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
  }

  _onPointerDown(e) {
    this._pointerDown = true;
    this._isDragging = false;
    this._totalDrag = 0;
    this._wasClick = false;
    this._pointerStart.x = e.clientX;
    this._pointerStart.y = e.clientY;
    this._pointerPrev.x = e.clientX;
    this._pointerPrev.y = e.clientY;
    try {
      this.domElement.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }

  _onPointerMove(e) {
    this._hoverNDC = this._toNDC(e.clientX, e.clientY);
    if (!this._pointerDown) return;
    const dx = e.clientX - this._pointerPrev.x;
    this._pointerPrev.x = e.clientX;
    this._pointerPrev.y = e.clientY;
    this._totalDrag += Math.abs(dx) + Math.abs(e.clientY - this._pointerStart.y);
    if (this._totalDrag > 6) this._isDragging = true;
    if (this._isDragging) {
      this.azimuthVelocity = -dx * 0.0055;
      this.azimuth += this.azimuthVelocity;
    }
  }

  _onPointerUp(e) {
    if (!this._pointerDown) return;
    this._pointerDown = false;
    if (!this._isDragging && this._totalDrag < 8) {
      this._wasClick = true;
      this._lastClickPos = this._toNDC(e.clientX, e.clientY);
    }
    this._isDragging = false;
  }

  _updateCameraPosition(dt = 0.016) {
    this._wobbleTime += dt;
    // Inertia
    if (!this._pointerDown) {
      this.azimuth += this.azimuthVelocity;
      this.azimuthVelocity *= 0.92;
      if (Math.abs(this.azimuthVelocity) < 1e-4) this.azimuthVelocity = 0;
    }

    const wobble =
      Math.sin(this._wobbleTime * 0.7) * 0.004 +
      Math.sin(this._wobbleTime * 1.3 + 2) * 0.002;
    let pitch = this.pitchAngle + wobble;
    let height = this.height + Math.sin(this._wobbleTime * 0.55) * 0.008;

    const now = performance.now();
    if (now < this._shakeEndTime) {
      const rem = (this._shakeEndTime - now) / 180;
      pitch += (Math.random() - 0.5) * 0.04 * rem;
      height += (Math.random() - 0.5) * 0.02 * rem;
    }

    const x = Math.sin(this.azimuth) * this.radius;
    const z = Math.cos(this.azimuth) * this.radius;
    this.camera.position.set(
      this.target.x + x,
      this.target.y + height,
      this.target.z + z
    );
    const look = this.target.clone();
    look.y += Math.sin(pitch) * 0.15;
    this.camera.lookAt(look);
  }

  update(dt) {
    this._updateCameraPosition(dt);
  }
}

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { POSE_CONNECTIONS } from "./utils.js";

const COLORS = ["#b99cff", "#55b6ff", "#47e9e3", "#70e0a6"];

export class Skeleton3D {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x080c14, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.append(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    this.camera.position.set(0, 0, 4.5);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 10;
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.8));
    const keyLight = new THREE.PointLight(0x47e9e3, 10, 10);
    keyLight.position.set(2, 2, 4);
    this.scene.add(keyLight);

    this.joints = Array.from({ length: 33 }, (_, index) => {
      const region = index <= 10 ? 0 : index <= 22 ? 1 : index <= 24 ? 2 : 3;
      const material = new THREE.MeshBasicMaterial({ color: COLORS[region] });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(index === 0 ? 0.065 : 0.045, 12, 10), material);
      this.scene.add(mesh);
      mesh.visible = false;
      return mesh;
    });
    this.bones = POSE_CONNECTIONS.map(([start, end]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
      const material = new THREE.LineBasicMaterial({ color: 0x55dfea, transparent: true, opacity: 0.85 });
      const line = new THREE.Line(geometry, material);
      line.userData = { start, end };
      line.visible = false;
      this.scene.add(line);
      return line;
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  update(worldLandmarks = []) {
    const points = worldLandmarks[0] || [];
    if (!points.length) {
      this.joints.forEach((joint) => { joint.visible = false; });
      this.bones.forEach((bone) => { bone.visible = false; });
      return;
    }
    const positions = points.map((point) => new THREE.Vector3(point.x * 2.2, -point.y * 2.2, -point.z * 2.2));
    this.joints.forEach((joint, index) => {
      const point = positions[index];
      joint.visible = Boolean(point);
      if (point) joint.position.copy(point);
    });
    this.bones.forEach((bone) => {
      const { start, end } = bone.userData;
      if (!positions[start] || !positions[end]) {
        bone.visible = false;
        return;
      }
      bone.visible = true;
      const position = bone.geometry.getAttribute("position");
      position.array.set([
        positions[start].x, positions[start].y, positions[start].z,
        positions[end].x, positions[end].y, positions[end].z
      ]);
      position.needsUpdate = true;
      bone.geometry.computeBoundingSphere();
    });
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setActive(active) {
    if (!active) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = 0;
      return;
    }
    if (!this.animationFrame) this.animationFrame = requestAnimationFrame(() => this.render());
  }

  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(() => this.render());
  }

  dispose() {
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.container.replaceChildren();
  }
}

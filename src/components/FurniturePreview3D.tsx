import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RotateCw, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { PRODUCT_CATALOG } from '../game/catalog';
import {
  createCheckoutGroup,
  createManagementDeskGroup,
  createPlaceableDecorGroup,
  createProductMesh,
  createShelfGroup,
  createStoreHubDeskGroup,
  updateBillingMonitorCanvas,
  updateShelfHeaderCanvas,
} from '../engine/models';
import type { FurnitureCatalogDef } from '../game/types';

interface FurniturePreview3DProps {
  item: FurnitureCatalogDef;
  shopName: string;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        disposeMaterial(m);
      }
    } else if (mat) {
      disposeMaterial(mat);
    }
  });
}

function disposeMaterial(mat: THREE.Material): void {
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of ['map', 'bumpMap', 'roughnessMap', 'emissiveMap']) {
    const tex = rec[key];
    if (tex && typeof (tex as THREE.Texture).dispose === 'function') {
      (tex as THREE.Texture).dispose();
    }
  }
  mat.dispose();
}

export const FurniturePreview3D: React.FC<FurniturePreview3DProps> = ({ item, shopName }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [autoRotate, setAutoRotate] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const defaultCamPosRef = useRef(new THREE.Vector3(2.4, 1.8, 2.8));
  const defaultTargetRef = useRef(new THREE.Vector3(0, 0.85, 0));
  const requestRenderRef = useRef<() => void>(() => {});
  const autoRotateRef = useRef(autoRotate);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
    requestRenderRef.current();
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    setWebglUnavailable(false);
    const width = Math.max(240, container.clientWidth || 320);
    const height = Math.max(170, container.clientHeight || 195);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f8fafc');

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    cameraRef.current = camera;

    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.45);
    keyLight.position.set(3.5, 5.2, 4.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#e0f2fe', 0.65);
    rimLight.position.set(-3.5, 3.0, -3.2);
    scene.add(rimLight);

    // Subtle studio turntable plinth + perimeter ring
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.62, 0.04, 36),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72, metalness: 0.05 }),
    );
    plinth.position.y = -0.02;
    scene.add(plinth);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.52, 1.56, 48),
      new THREE.MeshBasicMaterial({ color: '#94a3b8', side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.002;
    scene.add(ring);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.25;
    controls.maxDistance = 6.8;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.8;
    controlsRef.current = controls;

    // Build selected 3D model
    let modelRoot: THREE.Group;
    const sampleTexCache = new Map<string, THREE.CanvasTexture>();

    if (item.kind === 'shelf' || item.kind === 'refrigerator' || item.kind === 'table') {
      const handle = createShelfGroup('preview', 2, item.id);
      const sampleProd = item.allowedCategories
        ? PRODUCT_CATALOG.find((p) => item.allowedCategories!.includes(p.category))
        : PRODUCT_CATALOG[0];
      updateShelfHeaderCanvas(handle, sampleProd, Math.min(6, item.capacity), item.capacity);
      if (sampleProd) {
        const previewItems = Math.min(6, handle.slotPositions.length);
        for (let i = 0; i < previewItems; i++) {
          const prodMesh = createProductMesh(sampleProd, sampleTexCache, 2, handle.slotScale);
          prodMesh.position.copy(handle.slotPositions[i]);
          handle.productSlotsGroup.add(prodMesh);
        }
      }
      modelRoot = handle.group;
    } else if (item.kind === 'checkout') {
      const variant =
        item.variant === 'self_checkout'
          ? 'self_checkout'
          : item.variant === 'express'
            ? 'express'
            : 'classic';
      const ch = createCheckoutGroup(2, 'preview', variant);
      updateBillingMonitorCanvas(ch, null, shopName);
      modelRoot = ch.group;
    } else if (item.kind === 'computer') {
      modelRoot =
        item.variant === 'office'
          ? createManagementDeskGroup(2, 'preview')
          : createStoreHubDeskGroup(2, 'preview');
    } else {
      modelRoot = createPlaceableDecorGroup('preview', item.id, shopName, 2);
    }

    scene.add(modelRoot);

    // Frame camera automatically from bounding box
    const box = new THREE.Box3().setFromObject(modelRoot);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.9);
    const dist = Math.max(1.85, maxDim * 1.62);
    defaultTargetRef.current.set(0, Math.max(0.32, center.y), 0);
    defaultCamPosRef.current.set(dist * 0.72, center.y + dist * 0.44, dist * 0.85);
    camera.position.copy(defaultCamPosRef.current);
    controls.target.copy(defaultTargetRef.current);
    controls.update();

    let rafId = 0;
    let activeUntil = performance.now() + 80;

    const scheduleRender = () => {
      activeUntil = Math.max(activeUntil, performance.now() + 180);
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    requestRenderRef.current = scheduleRender;

    const tick = () => {
      rafId = 0;
      const moved = controls.update();
      renderer.render(scene, camera);
      if (autoRotateRef.current || moved || performance.now() < activeUntil) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onControlChange = () => {
      scheduleRender();
    };
    controls.addEventListener('change', onControlChange);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(240, container.clientWidth || 320);
      const h = Math.max(170, container.clientHeight || 195);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };

    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    // Render initial frame immediately
    renderer.render(scene, camera);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      for (const tex of sampleTexCache.values()) tex.dispose();
      disposeObjectTree(modelRoot);
      disposeObjectTree(plinth);
      disposeObjectTree(ring);
      renderer.dispose();
      container.innerHTML = '';
      controlsRef.current = null;
      cameraRef.current = null;
    };
  }, [item, shopName]);

  const handleZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target);
    const nextLen = Math.max(ctrl.minDistance, Math.min(ctrl.maxDistance, offset.length() * factor));
    offset.setLength(nextLen);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
    requestRenderRef.current();
  };

  const handleResetView = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    cam.position.copy(defaultCamPosRef.current);
    ctrl.target.copy(defaultTargetRef.current);
    ctrl.update();
    requestRenderRef.current();
  };

  return (
    <div
      data-testid="furniture-preview-3d"
      className="relative w-full h-full min-h-[210px] rounded-xl overflow-hidden bg-[var(--ui-surface-muted)] border border-[var(--ui-border)]"
    >
      {webglUnavailable ? (
        <div className="w-full h-full flex items-center justify-center text-xs text-[var(--ui-text-muted)] px-4 text-center">
          3D Preview: {item.name} ({item.width.toFixed(1)}×{item.depth.toFixed(1)}×{item.height.toFixed(1)}m)
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      )}

      <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[var(--ui-hud-bg)] border border-[var(--ui-border)] text-[10px] font-bold text-[var(--ui-text-secondary)] pointer-events-none">
        Drag to Rotate · Scroll to Zoom
      </div>

      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1">
        <button
          type="button"
          title="Zoom in"
          aria-label="Zoom in 3D preview"
          onClick={() => handleZoom(0.82)}
          className="ui-press ui-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Zoom out"
          aria-label="Zoom out 3D preview"
          onClick={() => handleZoom(1.2)}
          className="ui-press ui-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Toggle auto-spin"
          aria-label="Toggle auto-rotate"
          onClick={() => setAutoRotate((v) => !v)}
          className={`ui-press w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
            autoRotate ? 'ui-btn-primary' : 'ui-btn-secondary'
          }`}
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Reset camera angle"
          aria-label="Reset 3D camera"
          onClick={handleResetView}
          className="ui-press ui-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

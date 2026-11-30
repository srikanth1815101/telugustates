// Fit a model's complete bounding box into an actual preview viewport.
// Rendering is on demand, not an extra animation loop competing with the world.
import * as T from '../vendor/three.module.min.js';

export function fitPreview(renderer, camera, scene, container, box, direction, margin = 0.88) {
  const canvas = renderer.domElement;
  const centre = box.getCenter(new T.Vector3());
  const view = direction.clone().normalize();
  const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), view).normalize();
  const up = new T.Vector3().crossVectors(view, right).normalize();
  let lastWidth = 0, lastHeight = 0, lastRatio = 0;
  function draw() {
    // The canvas may be smaller than its container when the latter has a caption.
    const width = Math.round(canvas.clientWidth || container.clientWidth);
    const height = Math.round(canvas.clientHeight || container.clientHeight);
    if (width < 2 || height < 2) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2000000 / (width * height)));
    if (width === lastWidth && height === lastHeight && ratio === lastRatio) return;
    lastWidth = width; lastHeight = height; lastRatio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const tangentY = Math.tan(T.MathUtils.degToRad(camera.fov) / 2) * margin;
    const tangentX = tangentY * camera.aspect;
    let distance = 0.1;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const point = new T.Vector3(x, y, z).sub(centre);
      const depth = point.dot(view);
      distance = Math.max(distance, depth + Math.abs(point.dot(right)) / tangentX, depth + Math.abs(point.dot(up)) / tangentY);
    }
    camera.position.copy(centre).addScaledVector(view, distance);
    camera.near = Math.max(0.001, distance / 1000);
    camera.far = Math.max(100, distance * 10);
    camera.lookAt(centre);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    // Browser regression tests can measure rendered, non-transparent pixels.
    // Readback is intentionally disabled in normal gameplay.
    if ((/** @type {any} */ (window)).__atlasPreviewDiagnostics) {
      const gl = renderer.getContext(), w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
      const pixels=new Uint8Array(w*h*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let total=0, visible=0;
      for (let y=0;y<h;y+=Math.max(1,Math.floor(h/40))) for(let x=0;x<w;x+=Math.max(1,Math.floor(w/40))) { total++; if(pixels[(y*w+x)*4+3]>16) visible++; }
      canvas.dataset.previewCoverage=String(visible/total);
    }
  }
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(draw);
  observer?.observe(canvas);
  window.addEventListener('resize', draw);
  draw();
  return () => { observer?.disconnect(); window.removeEventListener('resize', draw); };
}

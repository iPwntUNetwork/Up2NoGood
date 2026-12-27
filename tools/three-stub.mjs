/* three.js, with only the drawing device replaced.
   Everything that makes the world — geometry, materials, textures, the scene graph, the camera —
   is the real library, so the map can be built and walked in node with no GPU. Only WebGLRenderer
   is swapped for a recorder that accepts the same calls and draws nothing. */
export * from '../node_modules/three/build/three.module.js';

export class WebGLRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    this.shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false, render: () => { } };
    this.info = { render: { calls: 0, triangles: 0, points: 0, lines: 0 }, memory: { geometries: 0, textures: 0 }, programs: [], autoReset: true };
    this.capabilities = { isWebGL2: true, maxTextureSize: 8192, maxAnisotropy: 8, precision: 'highp', logarithmicDepthBuffer: false, getMaxAnisotropy: () => 8 };
    this.coordinateSystem = 2000;   /* THREE.WebGLCoordinateSystem */
    this.outputColorSpace = ''; this.toneMapping = 0; this.toneMappingExposure = 1; this.autoClear = true; this.autoClearColor = true;
    this.xr = { enabled: false, isPresenting: false, addEventListener() { }, removeEventListener() { }, setAnimationLoop() { }, getSession: () => null };
    this._gl = { getParameter: () => 'stub renderer', getExtension: () => null, getContextAttributes: () => ({}), getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }) };
    this._pr = 1; this._size = { w: 1280, h: 720 }; this._loop = null; this._target = null;
  }
  getContext() { return this._gl; }
  getContextAttributes() { return {}; }
  setSize(w, h) { this._size = { w, h }; this.domElement.width = w; this.domElement.height = h; }
  getSize(v) { return v ? v.set(this._size.w, this._size.h) : { ...this._size }; }
  setPixelRatio(v) { if (v !== undefined) this._pr = v; }
  getPixelRatio() { return this._pr; }
  setClearColor() { } getClearColor(v) { return v || { r: 1, g: 1, b: 1 }; } getClearAlpha() { return 1; }
  setViewport() { } getViewport(v) { return v; } setScissor() { } setScissorTest() { } clear() { } clearColor() { } clearDepth() { } clearStencil() { }
  render() { } compile() { } dispose() { } initTexture() { } copyFramebufferToTexture() { } resetState() { }
  setRenderTarget(t) { this._target = t; } getRenderTarget() { return this._target; }
  getActiveCubeFace() { return 0; } getActiveMipmapLevel() { return 0; }
  setAnimationLoop(cb) { this._loop = cb; }
  getAnimationLoop() { return this._loop; }
  forceContextLoss() { } forceContextRestore() { }
  setOpaqueSort() { } setTransparentSort() { }
}

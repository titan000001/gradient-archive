import { LAMPS } from './data.js';
import { getFragmentShader, VERTEX_SHADER } from './shaders.js';

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * A single fullscreen WebGL lamp. One context, one shader at a time, with a
 * simple adaptive-resolution loop so slow GPUs trade pixels for smoothness.
 */
export class LampRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.index = options.index ?? 0;
    this.speed = options.speed ?? 1;
    this.startTime = options.startTime ?? 0;
    this.elapsed = this.startTime;
    this.variation = options.variation ?? 0;
    this.atmosphere = options.atmosphere ?? null;
    this.maxDpr = options.maxDpr ?? 1.3;
    this.maxPixels = options.maxPixels ?? 2400000;
    this.quality = 1;
    this.programs = new Map();
    this.gl = null;
    this.prog = null;
    this.failed = false;
    this.wantRunning = false;
    this.visible = true;
    this.raf = 0;
    this.last = 0;
    this.frames = 0;
    this.perfAccum = 0;
    this.destroyed = false;

    this._boundFrame = this._frame.bind(this);
    this._onResize = () => this.resize();
    this._onVisibility = () => this._updateLoop();
    this._onReduced = () => {
      this.elapsed = REDUCED.matches ? this.startTime : this.elapsed;
      this._updateLoop();
      if (REDUCED.matches) this.draw();
    };

    this._init();
    if (this.failed) return;

    this.resizeObserver = new ResizeObserver(this._onResize);
    this.resizeObserver.observe(this.canvas);
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibility);
    if (REDUCED.addEventListener) REDUCED.addEventListener('change', this._onReduced);

    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.contextLost = true;
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.programs.clear();
      this._setupBuffers();
      this.setLamp(this.index);
      this._updateLoop();
    });

    this._commitLamp();
  }

  _init() {
    const attributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
    };
    try {
      this.gl = this.canvas.getContext('webgl2', attributes) || this.canvas.getContext('webgl', attributes);
    } catch {
      this.gl = null;
    }
    if (!this.gl) {
      this.failed = true;
      this.canvas.style.display = 'none';
      return;
    }
    this._setupBuffers();
  }

  _setupBuffers() {
    const gl = this.gl;
    this.vao = gl.createVertexArray ? gl.createVertexArray() : null;
    if (this.vao) gl.bindVertexArray(this.vao);
    this.buffer = this.buffer || gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  _compile(lamp) {
    const gl = this.gl;
    const makeShader = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(`Shader compile failed for ${lamp.slug}: ${log}`);
      }
      return shader;
    };

    try {
      const vs = makeShader(gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = makeShader(gl.FRAGMENT_SHADER, getFragmentShader(lamp));
      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.bindAttribLocation(program, 0, 'aPos');
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error(`Program link failed for ${lamp.slug}: ${log}`);
      }
      return {
        program,
        uRes: gl.getUniformLocation(program, 'u_res'),
        uTime: gl.getUniformLocation(program, 'u_time'),
        uVariation: gl.getUniformLocation(program, 'u_variation'),
        uPal0: gl.getUniformLocation(program, 'u_pal0'),
        uPal1: gl.getUniformLocation(program, 'u_pal1'),
        uPal2: gl.getUniformLocation(program, 'u_pal2'),
        uPal3: gl.getUniformLocation(program, 'u_pal3'),
        uPal4: gl.getUniformLocation(program, 'u_pal4'),
        uFringe: gl.getUniformLocation(program, 'u_fringe'),
        uFov: gl.getUniformLocation(program, 'u_fov'),
        uViewMode: gl.getUniformLocation(program, 'u_viewMode'),
        uLandscape: gl.getUniformLocation(program, 'u_landscape'),
        uMotion: gl.getUniformLocation(program, 'u_motion'),
        uUseAtmosphere: gl.getUniformLocation(program, 'u_useAtmosphere'),
      };
    } catch (error) {
      console.error('[LampRenderer]', error);
      this.lastError = error;
      return null;
    }
  }

  _commitLamp() {
    if (!this.gl) return false;
    const lamp = LAMPS[this.index];
    if (!lamp) return false;
    let entry = this.programs.get(lamp.slug);
    if (entry === undefined) {
      entry = this._compile(lamp);
      this.programs.set(lamp.slug, entry);
    }
    if (!entry) {
      this.prog = null;
      this.canvas.style.display = 'none';
      return false;
    }
    this.prog = entry;
    this.canvas.style.display = '';
    this.resize();
    return true;
  }

  setLamp(index) {
    const next = ((index % LAMPS.length) + LAMPS.length) % LAMPS.length;
    if (next === this.index && this.prog) return true;
    this.index = next;
    return this._commitLamp();
  }

  /** Compile a lamp in the background without changing what is on screen. */
  warm(index) {
    if (!this.gl || this.failed) return;
    const lamp = LAMPS[index];
    if (!lamp || this.programs.has(lamp.slug)) return;
    this.programs.set(lamp.slug, this._compile(lamp));
  }

  resize(force = false) {
    if (!this.gl) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr) * this.quality;
    let width = Math.max(2, Math.round(rect.width * dpr));
    let height = Math.max(2, Math.round(rect.height * dpr));
    const pixels = width * height;
    if (pixels > this.maxPixels) {
      const scale = Math.sqrt(this.maxPixels / pixels);
      width = Math.max(2, Math.round(width * scale));
      height = Math.max(2, Math.round(height * scale));
    }
    if (force || width !== this.canvas.width || height !== this.canvas.height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.gl.viewport(0, 0, width, height);
    }
    this.draw();
  }

  draw() {
    const gl = this.gl;
    if (!gl || !this.prog || this.contextLost) return;
    gl.useProgram(this.prog.program);
    if (this.vao) gl.bindVertexArray(this.vao);
    gl.uniform2f(this.prog.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.prog.uTime, this.elapsed);
    if (this.prog.uVariation) gl.uniform1f(this.prog.uVariation, this.variation);
    if (this.prog.uUseAtmosphere) {
      const atm = this.atmosphere;
      if (atm) {
        gl.uniform1f(this.prog.uUseAtmosphere, 1);
        const setRgb = (loc, rgb) => {
          if (loc && rgb) gl.uniform3f(loc, rgb[0], rgb[1], rgb[2]);
        };
        setRgb(this.prog.uPal0, atm.pal[0]);
        setRgb(this.prog.uPal1, atm.pal[1]);
        setRgb(this.prog.uPal2, atm.pal[2]);
        setRgb(this.prog.uPal3, atm.pal[3]);
        setRgb(this.prog.uPal4, atm.pal[4]);
        setRgb(this.prog.uFringe, atm.fringe);
        if (this.prog.uFov) gl.uniform1f(this.prog.uFov, atm.fovScale);
        if (this.prog.uViewMode) gl.uniform1f(this.prog.uViewMode, atm.viewMode);
        if (this.prog.uLandscape) gl.uniform1f(this.prog.uLandscape, atm.landscape);
        if (this.prog.uMotion) gl.uniform1f(this.prog.uMotion, atm.motion);
      } else {
        gl.uniform1f(this.prog.uUseAtmosphere, 0);
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Set the scene's Variation value (0..1). Lamps whose shader doesn't use
   * u_variation simply ignore it. Redraws immediately so the slider also
   * responds while the page is paused (reduced motion, hidden tab).
   */
  setVariation(value) {
    const next = Math.min(1, Math.max(0, Number(value) || 0));
    if (next === this.variation) return;
    this.variation = next;
    // Skip redundant synchronous render if the rAF loop is already running
    if (!this.raf) this.draw();
  }

  /**
   * Set optional atmosphere uniforms (palettes, FOV, perspective view,
   * landscape anchor, motion preset). Redraws immediately when paused or
   * under prefers-reduced-motion so controls always give live feedback.
   */
  setAtmosphere(next) {
    this.atmosphere = next || null;
    if (!this.raf) this.draw();
  }

  _shouldRun() {
    return Boolean(this.wantRunning && this.visible && !document.hidden && !REDUCED.matches && !this.failed && !this.contextLost && this.prog);
  }

  _updateLoop() {
    if (this.destroyed) return;
    if (this._shouldRun()) {
      if (!this.raf) {
        this.last = performance.now();
        this.raf = requestAnimationFrame(this._boundFrame);
      }
    } else {
      if (this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
      this.draw();
    }
  }

  _frame(now) {
    this.raf = 0;
    if (!this._shouldRun()) return;
    const rawDt = (now - this.last) / 1000;
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.last = now;
    this.elapsed += dt * this.speed;
    this.draw();

    // Adaptive resolution: if the average frame budget is being missed for a
    // sustained stretch, shed some pixels. Never steps back up mid-session.
    if (rawDt > 0 && rawDt < 0.2) {
      this.perfAccum += rawDt;
      this.frames += 1;
      if (this.frames >= 32) {
        const avg = this.perfAccum / this.frames;
        this.perfAccum = 0;
        this.frames = 0;
        if (avg > 0.030 && this.quality > 0.56) {
          this.quality = Math.max(0.55, this.quality * 0.82);
          this.resize();
        }
      }
    } else {
      this.frames = 0;
      this.perfAccum = 0;
    }

    this.raf = requestAnimationFrame(this._boundFrame);
  }

  start() {
    this.wantRunning = true;
    this._updateLoop();
  }

  stop() {
    this.wantRunning = false;
    this._updateLoop();
  }

  setVisible(visible) {
    if (this.visible === visible) return;
    this.visible = visible;
    this._updateLoop();
  }

  destroy() {
    this.destroyed = true;
    this.stop();
    if (this.resizeObserver) this.resizeObserver.disconnect();
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    if (REDUCED.removeEventListener) REDUCED.removeEventListener('change', this._onReduced);
    if (this.gl) {
      if (this.vao) this.gl.deleteVertexArray(this.vao);
      if (this.buffer) this.gl.deleteBuffer(this.buffer);
      this.programs.forEach((entry) => {
        if (entry) this.gl.deleteProgram(entry.program);
      });
    }
  }
}

export function prefersReducedMotion() {
  return REDUCED.matches;
}

export { LAMPS };

// Pure WebAudio synthesized SFX engine (no spoken voice clips).
// Provides crisp score chimes on eating 大肥鱼 and celebratory fanfares at score milestones.
// Keeps audio alive during active gameplay and auto-resumes after idle suspension/interruption.

const MASTER_GAIN = 0.65;
const SCHEDULE_CUSHION = 0.005;
const MAX_RESUME_WAIT_MS = 450;

export class SoundEngine {
  constructor(options = {}) {
    this.AudioContextCtor = options.AudioContextCtor || null;
    this.ctx = null;
    this.out = null;
    this.on = true;
    this.active = false;
    this.hidden = false;
    this.activeNodes = new Set();
    this.keepAliveNode = null;
    this.keepAliveBuffer = null;
    this.resumePromise = null;
  }

  _getCtor() {
    if (this.AudioContextCtor) return this.AudioContextCtor;
    return globalThis.AudioContext || globalThis.webkitAudioContext || null;
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AC = this._getCtor();
    if (!AC) return null;
    const ctx = new AC();
    const out = ctx.createGain();
    out.gain.value = this.on ? MASTER_GAIN : 0;
    out.connect(ctx.destination);
    this.ctx = ctx;
    this.out = out;

    ctx.onstatechange = () => {
      if (ctx.state === 'running') {
        this._syncKeepAlive();
      } else {
        this._stopKeepAlive();
        if (this.active && this.on && !this.hidden && !this.resumePromise) {
          this._resume().catch(() => {});
        }
      }
    };
    return ctx;
  }

  _resume() {
    if (!this.ctx) return Promise.resolve();
    if (this.ctx.state === 'running') return Promise.resolve();
    if (this.resumePromise) return this.resumePromise;

    let res;
    try {
      res = this.ctx.resume();
    } catch {
      return Promise.resolve();
    }
    const p = Promise.resolve(res).finally(() => {
      if (this.resumePromise === p) this.resumePromise = null;
    });
    this.resumePromise = p;
    return p;
  }

  _unlockPulse() {
    if (!this.ctx || !this.out) return;
    if (typeof this.ctx.createBuffer !== 'function' || typeof this.ctx.createBufferSource !== 'function') {
      return;
    }
    try {
      const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 44100);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.out);
      src.start(0);
    } catch {
      // Non-fatal on browsers disallowing pre-gesture buffer start
    }
  }

  _stopKeepAlive() {
    if (!this.keepAliveNode) return;
    try {
      this.keepAliveNode.stop();
    } catch {
      // Already stopped
    }
    try {
      this.keepAliveNode.disconnect();
    } catch {
      // Already disconnected
    }
    this.keepAliveNode = null;
  }

  _syncKeepAlive() {
    const shouldRun =
      this.active &&
      this.on &&
      !this.hidden &&
      this.ctx &&
      this.out &&
      this.ctx.state === 'running';

    if (!shouldRun) {
      this._stopKeepAlive();
      return;
    }
    if (this.keepAliveNode) return;
    if (typeof this.ctx.createBuffer !== 'function' || typeof this.ctx.createBufferSource !== 'function') {
      return;
    }

    try {
      if (!this.keepAliveBuffer) {
        const sr = this.ctx.sampleRate || 44100;
        // 1 second of pure digital silence keeps iOS/WeChat/Bluetooth DAC awake mid-round
        this.keepAliveBuffer = this.ctx.createBuffer(1, sr, sr);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = this.keepAliveBuffer;
      src.loop = true;
      src.connect(this.out);
      src.start(0);
      this.keepAliveNode = src;
    } catch {
      this.keepAliveNode = null;
    }
  }

  init() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      this._unlockPulse();
      this._resume().then(
        () => this._syncKeepAlive(),
        () => {}
      );
    } else {
      this._syncKeepAlive();
    }
  }

  setActive(active) {
    this.active = Boolean(active);
    if (this.active && this.on && !this.hidden && this.ctx && this.ctx.state !== 'running') {
      this._resume().then(
        () => this._syncKeepAlive(),
        () => {}
      );
    } else {
      this._syncKeepAlive();
    }
  }

  handleVisibilityChange(hidden) {
    this.hidden = Boolean(hidden);
    if (this.hidden) {
      this._stopKeepAlive();
    } else if (this.active && this.on && this.ctx) {
      if (this.ctx.state !== 'running') {
        this._resume().then(
          () => this._syncKeepAlive(),
          () => {}
        );
      } else {
        this._syncKeepAlive();
      }
    }
  }

  setEnabled(value) {
    this.on = Boolean(value);
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    this.out.gain.setValueAtTime(this.on ? MASTER_GAIN : 0, now);
    if (!this.on) {
      this._stopKeepAlive();
      for (const node of this.activeNodes) {
        try {
          node.stop();
        } catch {
          // Already stopped
        }
      }
      this.activeNodes.clear();
    } else {
      if (this.ctx.state !== 'running') {
        this._resume().then(
          () => this._syncKeepAlive(),
          () => {}
        );
      } else {
        this._syncKeepAlive();
      }
    }
  }

  _canPlay() {
    return Boolean(this.on && this.ctx && this.ctx.state === 'running');
  }

  _play(fn) {
    if (!this.on) return;
    this.init();
    if (!this.ctx) return;

    if (this.ctx.state === 'running') {
      this._syncKeepAlive();
      fn();
      return;
    }

    const requestedAt = Date.now();
    this._resume().then(
      () => {
        if (
          Date.now() - requestedAt <= MAX_RESUME_WAIT_MS &&
          this.on &&
          this.ctx &&
          this.ctx.state === 'running'
        ) {
          this._syncKeepAlive();
          fn();
        }
      },
      () => {}
    );
  }

  _tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
    if (!this._canPlay()) return;
    const start = this.ctx.currentTime + SCHEDULE_CUSHION + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(this.out);
    this.activeNodes.add(osc);
    osc.onended = () => this.activeNodes.delete(osc);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  _note(freq, delay, dur, vol, type = 'triangle') {
    if (!this._canPlay()) return;
    const start = this.ctx.currentTime + SCHEDULE_CUSHION + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(this.out);
    this.activeNodes.add(osc);
    osc.onended = () => this.activeNodes.delete(osc);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  // Crisp rising arcade chime for scoring when eating 大肥鱼
  scoreChime(boosted = false) {
    this._play(() => {
      this._note(659.25, 0.0, 0.11, 0.18, 'triangle'); // E5
      this._note(987.77, 0.065, 0.16, 0.2, 'sine'); // B5
      if (boosted) {
        this._note(1318.51, 0.13, 0.19, 0.16, 'sine'); // E6 sparkle
      }
    });
  }

  // Celebratory rising arpeggio fanfare when crossing a score milestone
  celebrate(milestone = 50) {
    this._play(() => {
      const isMajor = milestone > 0 && milestone % 100 === 0;
      if (isMajor) {
        // Grand 5-note victory fanfare (C5-E5-G5-B5-C6) + warm chord tail
        const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
        notes.forEach((f, idx) => {
          const d = idx * 0.075;
          this._note(f, d, 0.22, 0.18, 'triangle');
          this._note(f * 2, d, 0.16, 0.06, 'sine');
        });
        const tailDelay = notes.length * 0.075;
        this._note(659.25, tailDelay, 0.45, 0.11, 'sine'); // E5
        this._note(783.99, tailDelay, 0.45, 0.11, 'sine'); // G5
        this._note(1046.5, tailDelay, 0.52, 0.15, 'triangle'); // C6
        return;
      }

      // Joyful 4-note arpeggio (C5-E5-G5-C6) with soft shimmer
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const d = idx * 0.07;
        const isLast = idx === notes.length - 1;
        this._note(f, d, isLast ? 0.34 : 0.17, isLast ? 0.2 : 0.17, 'triangle');
        this._note(f * 2, d, isLast ? 0.24 : 0.12, 0.055, 'sine');
      });
    });
  }

  hop() {
    this._play(() => {
      this._tone(340, 480, 0.07, 0.05, 'sine');
    });
  }

  zip() {
    this._play(() => {
      this._tone(320, 1420, 0.24, 0.08, 'triangle');
    });
  }

  boing() {
    this._play(() => {
      this._tone(680, 165, 0.26, 0.15, 'triangle', 0);
      this._tone(185, 315, 0.15, 0.09, 'triangle', 0.14);
    });
  }

  onStart() {
    this.init();
    this.zip();
  }

  onFishLand() {
    this.hop();
  }

  onEat({ boosted = false, milestone = null } = {}) {
    if (milestone) {
      this.celebrate(milestone);
    } else {
      this.scoreChime(boosted);
    }
  }

  onCrash() {
    this.boing();
  }
}

export const sound = new SoundEngine();

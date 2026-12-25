// Pure WebAudio synthesized SFX engine (no spoken voice clips).
// Provides crisp score chimes on eating 大肥鱼 and celebratory fanfares at score milestones.

const MASTER_GAIN = 0.65;

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.out = null;
    this.on = true;
    this.activeNodes = new Set();
  }

  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.on ? MASTER_GAIN : 0;
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(value) {
    this.on = Boolean(value);
    if (!this.ctx || !this.out) return;
    const now = this.ctx.currentTime;
    this.out.gain.setValueAtTime(this.on ? MASTER_GAIN : 0, now);
    if (!this.on) {
      for (const node of this.activeNodes) {
        try {
          node.stop();
        } catch {
          // Already stopped
        }
      }
      this.activeNodes.clear();
    }
  }

  _canPlay() {
    return this.on && this.ctx && this.ctx.state === 'running';
  }

  _tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
    if (!this._canPlay()) return;
    const start = this.ctx.currentTime + delay;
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
    const start = this.ctx.currentTime + delay;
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
    this._note(659.25, 0.0, 0.11, 0.18, 'triangle'); // E5
    this._note(987.77, 0.065, 0.16, 0.2, 'sine'); // B5
    if (boosted) {
      this._note(1318.51, 0.13, 0.19, 0.16, 'sine'); // E6 sparkle
    }
  }

  // Celebratory rising arpeggio fanfare when crossing a score milestone
  celebrate(milestone = 50) {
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
  }

  hop() {
    this._tone(340, 480, 0.07, 0.05, 'sine');
  }

  zip() {
    this._tone(320, 1420, 0.24, 0.08, 'triangle');
  }

  boing() {
    this._tone(680, 165, 0.26, 0.15, 'triangle', 0);
    this._tone(185, 315, 0.15, 0.09, 'triangle', 0.14);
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

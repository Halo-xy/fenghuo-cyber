// 《烽火部落：赛博之城》2.0 纯 Web Audio API 赛博电子合成音效引擎
// 零音频文件依赖、支持 24 种清脆高级电子合成音色、带限频防爆音与软动态压缩

const AUDIO_PREF_KEY = 'clash_pocket_audio_v1';

function readEnabledPref() {
  try {
    if (typeof localStorage !== 'undefined') {
      const v = localStorage.getItem(AUDIO_PREF_KEY);
      if (v === '0' || v === 'false') return false;
    }
  } catch {
    // 忽略无存储权限环境
  }
  return true;
}

function writeEnabledPref(val) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUDIO_PREF_KEY, val ? '1' : '0');
    }
  } catch {
    // 忽略存储不可用环境
  }
}

class SoundEngine {
  constructor() {
    this.enabled = readEnabledPref();
    this._ctx = null;
    this._master = null;
    this._noiseBuffer = null;
    this._lastPlayTime = Object.create(null);
  }

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this._ctx) {
      try {
        const ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.value = 0.54;

        if (typeof ctx.createDynamicsCompressor === 'function') {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -16;
          comp.knee.value = 18;
          comp.ratio.value = 6;
          comp.attack.value = 0.004;
          comp.release.value = 0.14;
          master.connect(comp);
          comp.connect(ctx.destination);
        } else {
          master.connect(ctx.destination);
        }

        this._ctx = ctx;
        this._master = master;
      } catch {
        return null;
      }
    }
    return this._ctx;
  }

  _getNoiseBuffer(ctx) {
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
      return this._noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.65);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buffer;
    return buffer;
  }

  unlock() {
    if (!this.enabled) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {
      // 忽略自动播放策略异常
    }
  }

  setEnabled(flag) {
    this.enabled = !!flag;
    writeEnabledPref(this.enabled);
    if (this._ctx) {
      try {
        if (this.enabled && (this._ctx.state === 'suspended' || this._ctx.state === 'interrupted')) {
          const p = this._ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (!this.enabled && this._ctx.state === 'running') {
          const p = this._ctx.suspend();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      } catch {
        // 忽略上下文切换异常
      }
    }
  }

  _tone(ctx, { type = 'sine', f0 = 440, f1 = null, start = 0, dur = 0.12, gain = 0.2, attack = 0.005, filterFreq = null }) {
    const t = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== null && f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(attack, dur * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    if (filterFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterFreq, t);
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }

    g.connect(this._master);
    osc.start(t);
    osc.stop(t + dur + 0.025);
  }

  _noise(ctx, { start = 0, dur = 0.15, gain = 0.18, filterType = 'lowpass', freq = 900, freqEnd = null, q = 1 }) {
    const t = ctx.currentTime + start;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t);
    if (freqEnd !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    }
    filter.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this._master);
    src.start(t);
    src.stop(t + dur + 0.025);
  }

  play(sfxName) {
    if (!this.enabled || !sfxName) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }

      const now = Date.now();
      const throttleMs =
        sfxName === 'cannon' || sfxName === 'arrow' || sfxName === 'wizard' || sfxName === 'deploy' || sfxName === 'laser' || sfxName === 'lightning'
          ? 45
          : sfxName === 'explosion' || sfxName === 'wallBreak' || sfxName === 'skillCast'
          ? 65
          : 25;
      if (now - (this._lastPlayTime[sfxName] || 0) < throttleMs) return;
      this._lastPlayTime[sfxName] = now;

      switch (sfxName) {
        // ---- 基础交互与建造（赛博玻璃触感） ----
        case 'tap':
          this._tone(ctx, { type: 'sine', f0: 960, f1: 620, dur: 0.042, gain: 0.13, attack: 0.002 });
          this._tone(ctx, { type: 'triangle', f0: 420, f1: 280, dur: 0.035, gain: 0.08, attack: 0.002 });
          break;

        case 'collect':
          this._tone(ctx, { type: 'sine', f0: 784, f1: 1046.5, start: 0, dur: 0.11, gain: 0.17 });
          this._tone(ctx, { type: 'triangle', f0: 1174.66, f1: 1567.98, start: 0.055, dur: 0.17, gain: 0.15 });
          break;

        case 'build':
          this._tone(ctx, { type: 'triangle', f0: 260, f1: 140, start: 0, dur: 0.08, gain: 0.2 });
          this._tone(ctx, { type: 'sine', f0: 680, f1: 920, start: 0.05, dur: 0.09, gain: 0.12 });
          this._noise(ctx, { start: 0, dur: 0.055, gain: 0.1, filterType: 'bandpass', freq: 1400, q: 1.8 });
          break;

        case 'upgradeComplete':
          this._tone(ctx, { type: 'triangle', f0: 523.25, start: 0, dur: 0.15, gain: 0.17 });
          this._tone(ctx, { type: 'triangle', f0: 659.25, start: 0.08, dur: 0.16, gain: 0.18 });
          this._tone(ctx, { type: 'triangle', f0: 783.99, start: 0.16, dur: 0.2, gain: 0.19 });
          this._tone(ctx, { type: 'sine', f0: 1046.5, start: 0.24, dur: 0.36, gain: 0.21 });
          break;

        case 'deploy':
          this._tone(ctx, { type: 'sine', f0: 380, f1: 720, dur: 0.08, gain: 0.15 });
          this._tone(ctx, { type: 'triangle', f0: 620, f1: 880, start: 0.025, dur: 0.06, gain: 0.08 });
          break;

        // ---- 赛博武器与炮火音效 ----
        case 'cannon':
          this._tone(ctx, { type: 'sine', f0: 185, f1: 46, dur: 0.17, gain: 0.27, attack: 0.003 });
          this._tone(ctx, { type: 'sawtooth', f0: 520, f1: 120, dur: 0.09, gain: 0.08, filterFreq: 1400 });
          this._noise(ctx, { dur: 0.11, gain: 0.16, filterType: 'lowpass', freq: 820, freqEnd: 160 });
          break;

        case 'arrow':
          this._tone(ctx, { type: 'sine', f0: 1450, f1: 680, dur: 0.065, gain: 0.11 });
          this._noise(ctx, { dur: 0.065, gain: 0.09, filterType: 'bandpass', freq: 2800, freqEnd: 1400, q: 2.5 });
          break;

        case 'mortar':
          this._tone(ctx, { type: 'sine', f0: 210, f1: 68, dur: 0.26, gain: 0.28, attack: 0.006 });
          this._tone(ctx, { type: 'triangle', f0: 360, f1: 95, start: 0.015, dur: 0.19, gain: 0.12 });
          break;

        case 'wizard':
          this._tone(ctx, { type: 'sine', f0: 620, f1: 1320, dur: 0.13, gain: 0.14 });
          this._tone(ctx, { type: 'sawtooth', f0: 960, f1: 440, start: 0.03, dur: 0.14, gain: 0.08, filterFreq: 2200 });
          break;

        case 'explosion':
          this._tone(ctx, { type: 'sine', f0: 125, f1: 32, dur: 0.34, gain: 0.3, attack: 0.004 });
          this._noise(ctx, { dur: 0.32, gain: 0.23, filterType: 'lowpass', freq: 620, freqEnd: 95 });
          break;

        case 'wallBreak':
          this._noise(ctx, { start: 0, dur: 0.14, gain: 0.2, filterType: 'bandpass', freq: 1500, freqEnd: 360, q: 1.4 });
          this._tone(ctx, { type: 'sawtooth', f0: 420, f1: 90, start: 0, dur: 0.18, gain: 0.14, filterFreq: 1200 });
          this._tone(ctx, { type: 'sine', f0: 160, f1: 52, start: 0.02, dur: 0.2, gain: 0.2 });
          break;

        case 'spell':
          this._tone(ctx, { type: 'sine', f0: 523.25, f1: 783.99, start: 0, dur: 0.24, gain: 0.16 });
          this._tone(ctx, { type: 'sine', f0: 783.99, f1: 1174.66, start: 0.06, dur: 0.28, gain: 0.15 });
          this._tone(ctx, { type: 'triangle', f0: 1046.5, f1: 1567.98, start: 0.12, dur: 0.34, gain: 0.12 });
          break;

        case 'star':
          this._tone(ctx, { type: 'sine', f0: 880, start: 0, dur: 0.22, gain: 0.2 });
          this._tone(ctx, { type: 'triangle', f0: 1318.5, start: 0.065, dur: 0.32, gain: 0.2 });
          break;

        case 'victory':
          this._tone(ctx, { type: 'triangle', f0: 523.25, start: 0, dur: 0.14, gain: 0.19 });
          this._tone(ctx, { type: 'triangle', f0: 659.25, start: 0.11, dur: 0.14, gain: 0.19 });
          this._tone(ctx, { type: 'triangle', f0: 783.99, start: 0.22, dur: 0.18, gain: 0.21 });
          this._tone(ctx, { type: 'triangle', f0: 1046.5, start: 0.36, dur: 0.46, gain: 0.23 });
          this._tone(ctx, { type: 'sine', f0: 523.25, start: 0.36, dur: 0.46, gain: 0.15 });
          break;

        case 'defeat':
          this._tone(ctx, { type: 'triangle', f0: 392, f1: 349.23, start: 0, dur: 0.23, gain: 0.17 });
          this._tone(ctx, { type: 'triangle', f0: 349.23, f1: 311.13, start: 0.21, dur: 0.25, gain: 0.17 });
          this._tone(ctx, { type: 'sine', f0: 293.66, f1: 220, start: 0.44, dur: 0.44, gain: 0.19 });
          break;

        case 'error':
          this._tone(ctx, { type: 'sawtooth', f0: 210, f1: 165, start: 0, dur: 0.075, gain: 0.09, filterFreq: 900 });
          this._tone(ctx, { type: 'sawtooth', f0: 165, f1: 125, start: 0.085, dur: 0.1, gain: 0.09, filterFreq: 800 });
          break;

        // ---- 2.0 新增赛博之城专属音效 ----
        case 'shopRoll':
          // 全息刷牌流光声
          this._noise(ctx, { start: 0, dur: 0.1, gain: 0.11, filterType: 'bandpass', freq: 1800, freqEnd: 3600, q: 2.0 });
          this._tone(ctx, { type: 'sine', f0: 640, f1: 980, start: 0.02, dur: 0.06, gain: 0.12 });
          this._tone(ctx, { type: 'sine', f0: 880, f1: 1320, start: 0.07, dur: 0.07, gain: 0.11 });
          break;

        case 'heroBuy':
          // 弈子入队清脆霓虹锁定和弦
          this._tone(ctx, { type: 'triangle', f0: 587.33, start: 0, dur: 0.11, gain: 0.16 });
          this._tone(ctx, { type: 'sine', f0: 880, start: 0.045, dur: 0.15, gain: 0.17 });
          this._tone(ctx, { type: 'sine', f0: 1174.66, start: 0.09, dur: 0.22, gain: 0.15 });
          break;

        case 'starUp':
          // 华丽三连升星和弦（金铲铲三合一高燃爽感）
          this._tone(ctx, { type: 'triangle', f0: 523.25, start: 0, dur: 0.16, gain: 0.18 });
          this._tone(ctx, { type: 'triangle', f0: 659.25, start: 0.075, dur: 0.18, gain: 0.19 });
          this._tone(ctx, { type: 'triangle', f0: 783.99, start: 0.15, dur: 0.22, gain: 0.2 });
          this._tone(ctx, { type: 'sine', f0: 1046.5, start: 0.23, dur: 0.42, gain: 0.23 });
          this._tone(ctx, { type: 'sine', f0: 1318.5, start: 0.27, dur: 0.4, gain: 0.16 });
          this._tone(ctx, { type: 'sine', f0: 1567.98, start: 0.31, dur: 0.44, gain: 0.13 });
          break;

        case 'hackGlitch':
          // 黑客入侵电子故障音（可控响度，炫酷不刺耳）
          this._tone(ctx, { type: 'square', f0: 1240, f1: 310, start: 0, dur: 0.045, gain: 0.09, filterFreq: 2400 });
          this._noise(ctx, { start: 0.03, dur: 0.08, gain: 0.13, filterType: 'bandpass', freq: 2600, freqEnd: 900, q: 3.0 });
          this._tone(ctx, { type: 'sawtooth', f0: 480, f1: 1520, start: 0.06, dur: 0.06, gain: 0.09, filterFreq: 2800 });
          this._tone(ctx, { type: 'square', f0: 920, f1: 1840, start: 0.12, dur: 0.05, gain: 0.08, filterFreq: 2600 });
          break;

        case 'skillCast':
          // 高能大招释放音（蓄能跃升 + 重击落音）
          this._tone(ctx, { type: 'sine', f0: 280, f1: 1120, start: 0, dur: 0.15, gain: 0.17 });
          this._tone(ctx, { type: 'triangle', f0: 560, f1: 1480, start: 0.02, dur: 0.14, gain: 0.13 });
          this._tone(ctx, { type: 'sine', f0: 170, f1: 52, start: 0.12, dur: 0.24, gain: 0.25 });
          this._noise(ctx, { start: 0.11, dur: 0.16, gain: 0.15, filterType: 'bandpass', freq: 1800, freqEnd: 520, q: 1.5 });
          break;

        case 'laser':
          // 锐利圣银/轨道激光扫频
          this._tone(ctx, { type: 'sawtooth', f0: 1950, f1: 420, start: 0, dur: 0.12, gain: 0.11, filterFreq: 3200 });
          this._tone(ctx, { type: 'sine', f0: 1320, f1: 360, start: 0, dur: 0.13, gain: 0.13 });
          break;

        case 'lightning':
          // 高压电弧连锁噼啪声
          this._noise(ctx, { start: 0, dur: 0.11, gain: 0.16, filterType: 'highpass', freq: 2400 });
          this._tone(ctx, { type: 'sawtooth', f0: 1480, f1: 620, start: 0, dur: 0.07, gain: 0.09, filterFreq: 3400 });
          this._tone(ctx, { type: 'triangle', f0: 980, f1: 1860, start: 0.045, dur: 0.08, gain: 0.09 });
          break;

        case 'arenaWin':
          // 赛博弈战竞技场合成波胜利号角
          this._tone(ctx, { type: 'sine', f0: 130.81, f1: 98, start: 0, dur: 0.28, gain: 0.22 });
          this._tone(ctx, { type: 'triangle', f0: 523.25, start: 0.02, dur: 0.14, gain: 0.18 });
          this._tone(ctx, { type: 'triangle', f0: 659.25, start: 0.12, dur: 0.14, gain: 0.19 });
          this._tone(ctx, { type: 'triangle', f0: 783.99, start: 0.22, dur: 0.16, gain: 0.2 });
          this._tone(ctx, { type: 'triangle', f0: 987.77, start: 0.32, dur: 0.18, gain: 0.2 });
          this._tone(ctx, { type: 'sine', f0: 1046.5, start: 0.44, dur: 0.52, gain: 0.24 });
          this._tone(ctx, { type: 'sine', f0: 1567.98, start: 0.48, dur: 0.48, gain: 0.14 });
          break;

        case 'horn':
          // 经典部落出征号角（云雾散开露出敌方城堡时吹响：清脆铜管五度上行）
          this._tone(ctx, { type: 'sawtooth', f0: 293.66, f1: 293.66, start: 0, dur: 0.17, gain: 0.12, attack: 0.015, filterFreq: 1650 });
          this._tone(ctx, { type: 'triangle', f0: 293.66, start: 0, dur: 0.18, gain: 0.16, attack: 0.012 });
          this._tone(ctx, { type: 'sawtooth', f0: 440, f1: 440, start: 0.14, dur: 0.18, gain: 0.13, attack: 0.015, filterFreq: 2100 });
          this._tone(ctx, { type: 'triangle', f0: 440, start: 0.14, dur: 0.2, gain: 0.17, attack: 0.012 });
          this._tone(ctx, { type: 'sawtooth', f0: 587.33, f1: 587.33, start: 0.29, dur: 0.44, gain: 0.14, attack: 0.018, filterFreq: 2500 });
          this._tone(ctx, { type: 'triangle', f0: 587.33, start: 0.29, dur: 0.46, gain: 0.19, attack: 0.015 });
          this._tone(ctx, { type: 'sine', f0: 880, start: 0.31, dur: 0.38, gain: 0.09, attack: 0.02 });
          break;

        case 'cloudWhoosh':
          // 柔和白云合拢/散开微风声
          this._noise(ctx, { start: 0, dur: 0.34, gain: 0.11, filterType: 'bandpass', freq: 520, freqEnd: 1180, q: 0.9 });
          this._tone(ctx, { type: 'sine', f0: 220, f1: 340, start: 0, dur: 0.26, gain: 0.05, attack: 0.06 });
          break;

        case 'alarm':
          // 第 1 幕敌军侦察小怪来袭战术警报双响（醒目不刺耳）
          this._tone(ctx, { type: 'sawtooth', f0: 540, f1: 760, start: 0, dur: 0.18, gain: 0.12, attack: 0.01, filterFreq: 1900 });
          this._tone(ctx, { type: 'triangle', f0: 540, f1: 760, start: 0, dur: 0.18, gain: 0.14, attack: 0.01 });
          this._tone(ctx, { type: 'sawtooth', f0: 540, f1: 820, start: 0.24, dur: 0.22, gain: 0.13, attack: 0.01, filterFreq: 2100 });
          this._tone(ctx, { type: 'triangle', f0: 540, f1: 820, start: 0.24, dur: 0.22, gain: 0.15, attack: 0.01 });
          break;

        case 'clearObstacle':
          // 清理草坪障碍物：木石拆解 + 宝石叮当三连音
          this._noise(ctx, { start: 0, dur: 0.09, gain: 0.13, filterType: 'bandpass', freq: 1100, freqEnd: 480, q: 1.5 });
          this._tone(ctx, { type: 'triangle', f0: 240, f1: 130, start: 0, dur: 0.09, gain: 0.16 });
          this._tone(ctx, { type: 'sine', f0: 1046.5, start: 0.07, dur: 0.14, gain: 0.15 });
          this._tone(ctx, { type: 'sine', f0: 1318.5, start: 0.14, dur: 0.17, gain: 0.16 });
          this._tone(ctx, { type: 'triangle', f0: 1567.98, start: 0.21, dur: 0.24, gain: 0.15 });
          break;

        default:
          this._tone(ctx, { type: 'sine', f0: 440, dur: 0.06, gain: 0.1 });
      }
    } catch {
      // 任何音频播放异常均静默降级，不影响主流程
    }
  }
}

export const audio = new SoundEngine();

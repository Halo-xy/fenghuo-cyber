// 《烽火部落：赛博之城》纯 Web Audio API 双曲目自适应 BGM + 24 种赛博电子合成音效引擎
// 零音频文件流量开销、主城晴天建城曲 / 攻城战斗曲 0.5s 平滑交叉淡入、独立音乐/音效开关与手机切后台自动静音礼仪

const AUDIO_PREF_KEY = 'clash_pocket_audio_v1';
const BGM_PREF_KEY = 'fenghuo_bgm_enabled_v1';
const SFX_PREF_KEY = 'fenghuo_sfx_enabled_v1';

function readBoolPref(key, fallback = true) {
  try {
    if (typeof localStorage !== 'undefined') {
      const v = localStorage.getItem(key);
      if (v === '0' || v === 'false') return false;
      if (v === '1' || v === 'true') return true;
    }
  } catch {
    // 忽略无存储权限环境
  }
  return fallback;
}

function writeBoolPref(key, val) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, val ? '1' : '0');
    }
  } catch {
    // 忽略存储不可用环境
  }
}

// MIDI 音高转频率
function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// 主城晴天建城曲（104 BPM，32 步 = 2 小节×2 乐句，轻快清脆拨弦 + 温暖赛博垫音 + 轻缓律动）
// 和弦进行：Fmaj7 -> G6 -> Em7 -> Am7 (阳光治愈循环)
const VILLAGE_MELODY = [
  72, 0, 76, 79,  81, 0, 79, 76,   74, 0, 79, 76,  74, 0, 72, 0,
  71, 0, 76, 79,  83, 0, 79, 76,   72, 74, 76, 0,  74, 0, 72, 0,
];
const VILLAGE_ARP = [
  60, 65, 69, 72,  60, 65, 69, 65,  62, 67, 71, 74,  62, 67, 71, 67,
  59, 64, 67, 71,  59, 64, 67, 64,  57, 60, 64, 69,  60, 64, 67, 64,
];
const VILLAGE_BASS = [
  41, 0, 0, 0,  41, 0, 48, 0,   43, 0, 0, 0,  43, 0, 50, 0,
  40, 0, 0, 0,  40, 0, 47, 0,   45, 0, 0, 0,  45, 0, 43, 0,
];
const VILLAGE_CHORDS = [
  [53, 57, 60, 64], // Fmaj7
  [55, 59, 62, 64], // G6
  [52, 55, 59, 62], // Em7
  [57, 60, 64, 67], // Am7
];

// 攻城 / 守城战斗曲（134 BPM，32 步，激昂赛博鼓点 + 脉冲低音 + 铜管合成器冲锋主旋律，D 小调）
// 和弦进行：Dm -> Bb -> C -> A7/Dm
const BATTLE_LEAD = [
  62, 0, 62, 65,  69, 0, 67, 65,   62, 0, 65, 69,  70, 0, 69, 0,
  67, 0, 67, 70,  72, 0, 70, 67,   69, 0, 67, 65,  64, 0, 62, 0,
];
const BATTLE_BASS = [
  38, 38, 50, 38,  38, 38, 45, 38,  34, 34, 46, 34,  34, 34, 41, 34,
  36, 36, 48, 36,  36, 36, 43, 36,  33, 33, 45, 33,  38, 38, 45, 50,
];
const BATTLE_CHORDS = [
  [50, 53, 57], // Dm
  [46, 50, 53], // Bb
  [48, 52, 55], // C
  [45, 49, 52], // A
];

class SoundEngine {
  constructor() {
    this.enabled = readBoolPref(AUDIO_PREF_KEY, true);
    this.bgmEnabled = readBoolPref(BGM_PREF_KEY, true);
    this.sfxEnabled = readBoolPref(SFX_PREF_KEY, true);

    this._ctx = null;
    this._master = null;
    this._sfxBus = null;
    this._bgmBus = null;
    this._trackGains = { village: null, battle: null };
    this._noiseBuffer = null;
    this._lastPlayTime = Object.create(null);

    // BGM 调度状态
    this._targetBgmScene = null; // 'village' | 'battle' | null
    this._activeBgmScene = null;
    this._bgmUnlocked = false;
    this._bgmHidden = false;
    this._bgmTimer = null;
    this._bgmStep = { village: 0, battle: 0 };
    this._bgmNextTime = { village: 0, battle: 0 };
    this._bgmFadeStopTimers = { village: null, battle: null };
    this._lifecycleBound = false;

    this._bindMobileLifecycle();
  }

  _bindMobileLifecycle() {
    if (this._lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this._lifecycleBound = true;

    const pauseForBg = () => {
      this._bgmHidden = true;
      this._stopBgmScheduler();
      if (this._ctx && this._bgmBus) {
        try {
          const now = this._ctx.currentTime;
          this._bgmBus.gain.cancelScheduledValues(now);
          this._bgmBus.gain.setTargetAtTime(0.0001, now, 0.03);
        } catch {}
      }
      if (this._ctx && this._ctx.state === 'running') {
        try {
          const p = this._ctx.suspend();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {}
      }
    };

    const resumeFromBg = () => {
      this._bgmHidden = false;
      if (!this.enabled) return;
      if (this._ctx && (this._ctx.state === 'suspended' || this._ctx.state === 'interrupted')) {
        try {
          const p = this._ctx.resume();
          if (p && typeof p.then === 'function') {
            p.then(() => this._syncBgmPlayback(0.35)).catch(() => {});
          }
        } catch {}
      } else {
        this._syncBgmPlayback(0.35);
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseForBg();
      else resumeFromBg();
    });
    window.addEventListener('pagehide', pauseForBg);
    window.addEventListener('pageshow', () => {
      if (!document.hidden) resumeFromBg();
    });

    // 手机 Safari / 微信浏览器：首次触摸/点击任意位置立刻解锁音频上下文并平滑淡入当前 BGM
    const onFirstGesture = () => {
      this.unlock();
      if (this._ctx && this._ctx.state === 'running') {
        window.removeEventListener('pointerdown', onFirstGesture, true);
        window.removeEventListener('touchstart', onFirstGesture, true);
        window.removeEventListener('keydown', onFirstGesture, true);
      }
    };
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
  }

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this._ctx) {
      try {
        const ctx = new AudioCtx();

        // 防爆音总线压缩器：确保炮火、大招与 BGM 叠加时清脆通透、绝不削波炸音
        const comp = typeof ctx.createDynamicsCompressor === 'function' ? ctx.createDynamicsCompressor() : null;
        if (comp) {
          comp.threshold.value = -15;
          comp.knee.value = 18;
          comp.ratio.value = 5.5;
          comp.attack.value = 0.004;
          comp.release.value = 0.16;
          comp.connect(ctx.destination);
        }
        const sink = comp || ctx.destination;

        // 音效主线（清晰响亮）
        const sfxBus = ctx.createGain();
        sfxBus.gain.value = 0.58;
        sfxBus.connect(sink);

        // BGM 总线（明显低于战斗音效与大招，让位炮火/建造/号角）
        const bgmBus = ctx.createGain();
        bgmBus.gain.value = 0.0001;
        bgmBus.connect(sink);

        const villageGain = ctx.createGain();
        villageGain.gain.value = 0.0001;
        villageGain.connect(bgmBus);

        const battleGain = ctx.createGain();
        battleGain.gain.value = 0.0001;
        battleGain.connect(bgmBus);

        this._ctx = ctx;
        this._master = sfxBus;
        this._sfxBus = sfxBus;
        this._bgmBus = bgmBus;
        this._trackGains = { village: villageGain, battle: battleGain };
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

  _canPlayBgm() {
    return Boolean(this.enabled && this.bgmEnabled && !this._bgmHidden && this._targetBgmScene);
  }

  unlock() {
    this._bgmUnlocked = true;
    if (!this.enabled) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        const p = ctx.resume();
        if (p && typeof p.then === 'function') {
          p.then(() => this._syncBgmPlayback(0.5)).catch(() => {});
        }
      } else {
        this._syncBgmPlayback(0.5);
      }
    } catch {
      // 忽略自动播放策略异常
    }
  }

  // 顶部总静音一键开关
  setEnabled(flag) {
    this.enabled = !!flag;
    writeBoolPref(AUDIO_PREF_KEY, this.enabled);
    if (this._ctx) {
      try {
        if (this.enabled) {
          if (this._ctx.state === 'suspended' || this._ctx.state === 'interrupted') {
            const p = this._ctx.resume();
            if (p && typeof p.then === 'function') {
              p.then(() => this._syncBgmPlayback(0.45)).catch(() => {});
            }
          } else {
            this._syncBgmPlayback(0.45);
          }
        } else {
          this._stopBgmScheduler();
          if (this._bgmBus) {
            const now = this._ctx.currentTime;
            this._bgmBus.gain.cancelScheduledValues(now);
            this._bgmBus.gain.setTargetAtTime(0.0001, now, 0.05);
          }
          if (this._ctx.state === 'running') {
            const p = this._ctx.suspend();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
        }
      } catch {
        // 忽略上下文切换异常
      }
    }
  }

  // 独立背景音乐开关
  setBgmEnabled(flag) {
    this.bgmEnabled = !!flag;
    writeBoolPref(BGM_PREF_KEY, this.bgmEnabled);
    if (this.bgmEnabled && !this.enabled) {
      this.setEnabled(true);
      return;
    }
    this._syncBgmPlayback(0.4);
  }

  // 独立游戏音效开关
  setSfxEnabled(flag) {
    this.sfxEnabled = !!flag;
    writeBoolPref(SFX_PREF_KEY, this.sfxEnabled);
    if (this.sfxEnabled && !this.enabled) {
      this.setEnabled(true);
    }
  }

  isBgmActive() {
    return Boolean(this.enabled && this.bgmEnabled);
  }

  isSfxActive() {
    return Boolean(this.enabled && this.sfxEnabled);
  }

  // 场景切换自适应 BGM（0.5s 平滑交叉淡入淡出）
  setBgmScene(scene, fadeSec = 0.5) {
    const next = scene === 'battle' ? 'battle' : scene === 'village' ? 'village' : null;
    this._targetBgmScene = next;
    if (this._bgmUnlocked) {
      this._syncBgmPlayback(fadeSec);
    }
  }

  getBgmScene() {
    return this._targetBgmScene;
  }

  _syncBgmPlayback(fadeSec = 0.5) {
    const ctx = this._ctx;
    if (!ctx || !this._bgmBus) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.08, Number(fadeSec) || 0.5);

    if (!this._canPlayBgm() || ctx.state !== 'running') {
      try {
        this._bgmBus.gain.cancelScheduledValues(now);
        this._bgmBus.gain.setValueAtTime(Math.max(0.0001, this._bgmBus.gain.value), now);
        this._bgmBus.gain.linearRampToValueAtTime(0.0001, now + Math.min(0.28, dur));
      } catch {}
      this._stopBgmScheduler();
      return;
    }

    // 拉起 BGM 总线音量（明显低于战斗音效 0.58，保持舒适背景层次）
    const BGM_LEVEL = 0.24;
    try {
      this._bgmBus.gain.cancelScheduledValues(now);
      this._bgmBus.gain.setValueAtTime(Math.max(0.0001, this._bgmBus.gain.value), now);
      this._bgmBus.gain.linearRampToValueAtTime(BGM_LEVEL, now + dur);
    } catch {}

    const target = this._targetBgmScene;
    const other = target === 'village' ? 'battle' : 'village';

    // 取消对方待执行的停表
    if (this._bgmFadeStopTimers[target]) {
      clearTimeout(this._bgmFadeStopTimers[target]);
      this._bgmFadeStopTimers[target] = null;
    }

    // 如果新轨道尚未激活，初始化其节拍起点
    if (this._activeBgmScene !== target) {
      this._bgmNextTime[target] = now + 0.04;
      this._bgmStep[target] = 0;
    }

    // 0.5 秒平滑交叉淡入淡出
    const tGain = this._trackGains[target];
    const oGain = this._trackGains[other];
    if (tGain) {
      tGain.gain.cancelScheduledValues(now);
      tGain.gain.setValueAtTime(Math.max(0.0001, tGain.gain.value), now);
      tGain.gain.linearRampToValueAtTime(1.0, now + dur);
    }
    if (oGain) {
      oGain.gain.cancelScheduledValues(now);
      oGain.gain.setValueAtTime(Math.max(0.0001, oGain.gain.value), now);
      oGain.gain.linearRampToValueAtTime(0.0001, now + dur);
    }

    this._activeBgmScene = target;
    this._startBgmScheduler();
  }

  _startBgmScheduler() {
    if (this._bgmTimer || typeof setInterval === 'undefined') return;
    this._bgmTimer = setInterval(() => this._pumpBgmNotes(), 65);
    this._pumpBgmNotes();
  }

  _stopBgmScheduler() {
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _pumpBgmNotes() {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || !this._canPlayBgm()) {
      this._stopBgmScheduler();
      return;
    }
    const lookAhead = 0.22;
    const now = ctx.currentTime;
    const active = this._activeBgmScene;
    if (!active) return;

    if (active === 'village') {
      const stepDur = 60 / 104 / 2; // 八分音符 ≈ 0.288s，轻快舒缓
      if (this._bgmNextTime.village < now - 0.1) this._bgmNextTime.village = now + 0.03;
      while (this._bgmNextTime.village < now + lookAhead) {
        this._scheduleVillageStep(ctx, this._bgmStep.village, this._bgmNextTime.village, stepDur);
        this._bgmStep.village = (this._bgmStep.village + 1) % 32;
        this._bgmNextTime.village += stepDur;
      }
    } else if (active === 'battle') {
      const stepDur = 60 / 134 / 2; // 紧凑八分音符 ≈ 0.224s，热血冲锋
      if (this._bgmNextTime.battle < now - 0.1) this._bgmNextTime.battle = now + 0.03;
      while (this._bgmNextTime.battle < now + lookAhead) {
        this._scheduleBattleStep(ctx, this._bgmStep.battle, this._bgmNextTime.battle, stepDur);
        this._bgmStep.battle = (this._bgmStep.battle + 1) % 32;
        this._bgmNextTime.battle += stepDur;
      }
    }
  }

  _bgmNote(ctx, dest, { type = 'triangle', freq = 440, t = 0, dur = 0.2, gain = 0.12, attack = 0.01, filterFreq = 2200, filterEnd = null, detune = 0 }) {
    if (!dest || !Number.isFinite(freq) || freq <= 20) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (detune) osc.detune.setValueAtTime(detune, t);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(attack, dur * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    if (filterFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterFreq, t);
      if (filterEnd) f.frequency.exponentialRampToValueAtTime(Math.max(120, filterEnd), t + dur);
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }

    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  _bgmPerc(ctx, dest, kind, t) {
    if (!dest) return;
    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.18);
    } else if (kind === 'snare') {
      const src = ctx.createBufferSource();
      src.buffer = this._getNoiseBuffer(ctx);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1850, t);
      f.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      src.connect(f);
      f.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + 0.13);
    } else if (kind === 'hat') {
      const src = ctx.createBufferSource();
      src.buffer = this._getNoiseBuffer(ctx);
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.setValueAtTime(6200, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      src.connect(f);
      f.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + 0.06);
    } else if (kind === 'softTick') {
      const src = ctx.createBufferSource();
      src.buffer = this._getNoiseBuffer(ctx);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(3400, t);
      f.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.032, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);
      src.connect(f);
      f.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + 0.05);
    }
  }

  // 主城晴天建城曲节拍调度：轻快阳光拨弦 + 温暖赛博合成垫音 + 轻缓律动
  _scheduleVillageStep(ctx, step, t, stepDur) {
    const dest = this._trackGains.village;
    if (!dest) return;

    // 1) 每 8 步铺一层温暖柔和赛博合成垫音（双音微失谐，不吵耐听）
    if (step % 8 === 0) {
      const chord = VILLAGE_CHORDS[(step / 8) | 0];
      const padDur = stepDur * 7.8;
      for (const note of chord) {
        this._bgmNote(ctx, dest, {
          type: 'sine',
          freq: midiToFreq(note),
          t,
          dur: padDur,
          gain: 0.045,
          attack: 0.18,
          filterFreq: 1350,
        });
      }
    }

    // 2) 清脆阳光拨弦分解（木吉他 / 电子马林巴感）
    const arpMidi = VILLAGE_ARP[step];
    if (arpMidi) {
      this._bgmNote(ctx, dest, {
        type: 'triangle',
        freq: midiToFreq(arpMidi),
        t,
        dur: stepDur * 1.15,
        gain: 0.072,
        attack: 0.006,
        filterFreq: 2600,
        filterEnd: 950,
      });
    }

    // 3) 晴天主旋律拨弦（温暖带轻微铃音泛音）
    const melMidi = VILLAGE_MELODY[step];
    if (melMidi) {
      this._bgmNote(ctx, dest, {
        type: 'triangle',
        freq: midiToFreq(melMidi),
        t,
        dur: stepDur * 1.75,
        gain: 0.135,
        attack: 0.008,
        filterFreq: 3100,
        filterEnd: 1100,
      });
      this._bgmNote(ctx, dest, {
        type: 'sine',
        freq: midiToFreq(melMidi + 12),
        t,
        dur: stepDur * 0.9,
        gain: 0.032,
        attack: 0.005,
        filterFreq: 3600,
      });
    }

    // 4) 轻柔弹性低音 + 极轻节拍律动
    const bassMidi = VILLAGE_BASS[step];
    if (bassMidi) {
      this._bgmNote(ctx, dest, {
        type: 'sine',
        freq: midiToFreq(bassMidi),
        t,
        dur: stepDur * 1.9,
        gain: 0.145,
        attack: 0.012,
        filterFreq: 420,
      });
    }
    if (step % 4 === 2) {
      this._bgmPerc(ctx, dest, 'softTick', t);
    }
  }

  // 攻城 / 守城战斗曲节拍调度：紧凑赛博鼓点 + 驱动贝斯 + 铜管合成器冲锋主旋律
  _scheduleBattleStep(ctx, step, t, stepDur) {
    const dest = this._trackGains.battle;
    if (!dest) return;

    // 1) 赛博战鼓律动（Kick + Snare + 紧凑闭镲）
    if (step % 4 === 0 || step % 8 === 6) {
      this._bgmPerc(ctx, dest, 'kick', t);
    }
    if (step % 4 === 2) {
      this._bgmPerc(ctx, dest, 'snare', t);
    }
    if (step % 2 === 1) {
      this._bgmPerc(ctx, dest, 'hat', t);
    }

    // 2) 紧凑驱动脉冲合成贝斯
    const bassMidi = BATTLE_BASS[step];
    if (bassMidi) {
      this._bgmNote(ctx, dest, {
        type: 'sawtooth',
        freq: midiToFreq(bassMidi),
        t,
        dur: stepDur * 0.86,
        gain: 0.115,
        attack: 0.006,
        filterFreq: 680,
        filterEnd: 240,
      });
    }

    // 3) 铜管合成器垫和弦（每小节强拍推进）
    if (step % 8 === 0) {
      const chord = BATTLE_CHORDS[(step / 8) | 0];
      for (const note of chord) {
        this._bgmNote(ctx, dest, {
          type: 'sawtooth',
          freq: midiToFreq(note),
          t,
          dur: stepDur * 6.5,
          gain: 0.042,
          attack: 0.05,
          filterFreq: 1450,
          filterEnd: 820,
        });
      }
    }

    // 4) 激昂赛博铜管主旋律（双层失谐锯齿+三角，冲锋感十足但不刺耳）
    const leadMidi = BATTLE_LEAD[step];
    if (leadMidi) {
      const f = midiToFreq(leadMidi);
      this._bgmNote(ctx, dest, {
        type: 'sawtooth',
        freq: f,
        t,
        dur: stepDur * 1.45,
        gain: 0.085,
        attack: 0.015,
        filterFreq: 2100,
        filterEnd: 1150,
        detune: -5,
      });
      this._bgmNote(ctx, dest, {
        type: 'triangle',
        freq: f,
        t,
        dur: stepDur * 1.55,
        gain: 0.105,
        attack: 0.012,
        filterFreq: 2400,
        detune: 5,
      });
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
    if (!this.enabled || !this.sfxEnabled || !sfxName) return;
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

        // ---- v17 增厚打击与爆发音效（Sub-bass 48~95Hz + 金属泛音 + 短延迟空间回响） ----
        case 'cannon':
          this._tone(ctx, { type: 'sine', f0: 92, f1: 42, dur: 0.24, gain: 0.26, attack: 0.002 });
          this._tone(ctx, { type: 'sine', f0: 195, f1: 52, dur: 0.17, gain: 0.24, attack: 0.003 });
          this._tone(ctx, { type: 'sawtooth', f0: 560, f1: 125, dur: 0.085, gain: 0.09, filterFreq: 1650 });
          this._noise(ctx, { dur: 0.12, gain: 0.17, filterType: 'lowpass', freq: 920, freqEnd: 170 });
          this._tone(ctx, { type: 'triangle', f0: 110, f1: 52, start: 0.09, dur: 0.16, gain: 0.08, attack: 0.01 });
          break;

        case 'arrow':
          this._tone(ctx, { type: 'sine', f0: 1550, f1: 720, dur: 0.065, gain: 0.11 });
          this._noise(ctx, { dur: 0.065, gain: 0.09, filterType: 'bandpass', freq: 3000, freqEnd: 1450, q: 2.4 });
          break;

        case 'mortar':
          this._tone(ctx, { type: 'sine', f0: 78, f1: 38, dur: 0.34, gain: 0.28, attack: 0.004 });
          this._tone(ctx, { type: 'sine', f0: 215, f1: 68, dur: 0.26, gain: 0.24, attack: 0.006 });
          this._tone(ctx, { type: 'triangle', f0: 380, f1: 98, start: 0.015, dur: 0.19, gain: 0.13 });
          this._noise(ctx, { start: 0.01, dur: 0.18, gain: 0.12, filterType: 'lowpass', freq: 580, freqEnd: 130 });
          break;

        case 'wizard':
          this._tone(ctx, { type: 'sine', f0: 620, f1: 1380, dur: 0.13, gain: 0.14 });
          this._tone(ctx, { type: 'sawtooth', f0: 980, f1: 460, start: 0.03, dur: 0.14, gain: 0.08, filterFreq: 2350 });
          this._tone(ctx, { type: 'sine', f0: 88, f1: 62, start: 0.02, dur: 0.14, gain: 0.09 });
          break;

        case 'explosion':
          this._tone(ctx, { type: 'sine', f0: 68, f1: 28, dur: 0.44, gain: 0.34, attack: 0.003 });
          this._tone(ctx, { type: 'sine', f0: 140, f1: 36, dur: 0.34, gain: 0.24, attack: 0.004 });
          this._noise(ctx, { dur: 0.36, gain: 0.24, filterType: 'lowpass', freq: 720, freqEnd: 90 });
          this._noise(ctx, { start: 0.02, dur: 0.09, gain: 0.12, filterType: 'bandpass', freq: 2400, freqEnd: 900, q: 1.8 });
          this._noise(ctx, { start: 0.14, dur: 0.28, gain: 0.09, filterType: 'lowpass', freq: 380, freqEnd: 85 });
          break;

        case 'wallBreak':
          this._tone(ctx, { type: 'sine', f0: 82, f1: 36, dur: 0.28, gain: 0.26, attack: 0.003 });
          this._noise(ctx, { start: 0, dur: 0.16, gain: 0.22, filterType: 'bandpass', freq: 1650, freqEnd: 340, q: 1.5 });
          this._tone(ctx, { type: 'sawtooth', f0: 440, f1: 92, start: 0, dur: 0.18, gain: 0.14, filterFreq: 1350 });
          this._tone(ctx, { type: 'triangle', f0: 1200, f1: 420, start: 0.01, dur: 0.08, gain: 0.07 });
          this._noise(ctx, { start: 0.11, dur: 0.18, gain: 0.08, filterType: 'lowpass', freq: 480, freqEnd: 110 });
          break;

        case 'spell':
          this._tone(ctx, { type: 'sine', f0: 523.25, f1: 783.99, start: 0, dur: 0.24, gain: 0.16 });
          this._tone(ctx, { type: 'sine', f0: 783.99, f1: 1174.66, start: 0.06, dur: 0.28, gain: 0.15 });
          this._tone(ctx, { type: 'triangle', f0: 1046.5, f1: 1567.98, start: 0.12, dur: 0.34, gain: 0.12 });
          this._tone(ctx, { type: 'sine', f0: 130.81, f1: 98, start: 0, dur: 0.32, gain: 0.12 });
          break;

        case 'star':
          this._tone(ctx, { type: 'sine', f0: 880, start: 0, dur: 0.22, gain: 0.2 });
          this._tone(ctx, { type: 'triangle', f0: 1318.5, start: 0.065, dur: 0.32, gain: 0.2 });
          this._tone(ctx, { type: 'sine', f0: 1760, start: 0.12, dur: 0.24, gain: 0.08 });
          break;

        case 'victory':
          this._tone(ctx, { type: 'sine', f0: 65.41, f1: 65.41, start: 0, dur: 0.55, gain: 0.20, attack: 0.01 });
          this._tone(ctx, { type: 'triangle', f0: 523.25, start: 0, dur: 0.16, gain: 0.20 });
          this._tone(ctx, { type: 'triangle', f0: 659.25, start: 0.11, dur: 0.16, gain: 0.20 });
          this._tone(ctx, { type: 'triangle', f0: 783.99, start: 0.22, dur: 0.20, gain: 0.22 });
          this._tone(ctx, { type: 'sawtooth', f0: 1046.5, start: 0.36, dur: 0.48, gain: 0.09, filterFreq: 2600 });
          this._tone(ctx, { type: 'triangle', f0: 1046.5, start: 0.36, dur: 0.52, gain: 0.24 });
          this._tone(ctx, { type: 'sine', f0: 1567.98, start: 0.40, dur: 0.56, gain: 0.13 });
          this._tone(ctx, { type: 'sine', f0: 1046.5, start: 0.54, dur: 0.42, gain: 0.07 });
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
          this._noise(ctx, { start: 0, dur: 0.1, gain: 0.11, filterType: 'bandpass', freq: 1800, freqEnd: 3600, q: 2.0 });
          this._tone(ctx, { type: 'sine', f0: 640, f1: 980, start: 0.02, dur: 0.06, gain: 0.12 });
          this._tone(ctx, { type: 'sine', f0: 880, f1: 1320, start: 0.07, dur: 0.07, gain: 0.11 });
          break;

        case 'heroBuy':
          this._tone(ctx, { type: 'triangle', f0: 587.33, start: 0, dur: 0.11, gain: 0.16 });
          this._tone(ctx, { type: 'sine', f0: 880, start: 0.045, dur: 0.15, gain: 0.17 });
          this._tone(ctx, { type: 'sine', f0: 1174.66, start: 0.09, dur: 0.22, gain: 0.15 });
          break;

        case 'starUp':
          this._tone(ctx, { type: 'sine', f0: 74, f1: 48, start: 0, dur: 0.28, gain: 0.24, attack: 0.004 });
          this._tone(ctx, { type: 'triangle', f0: 523.25, start: 0, dur: 0.16, gain: 0.19 });
          this._tone(ctx, { type: 'triangle', f0: 659.25, start: 0.075, dur: 0.18, gain: 0.20 });
          this._tone(ctx, { type: 'triangle', f0: 783.99, start: 0.15, dur: 0.22, gain: 0.21 });
          this._tone(ctx, { type: 'sine', f0: 96, f1: 60, start: 0.22, dur: 0.34, gain: 0.22, attack: 0.005 });
          this._tone(ctx, { type: 'sine', f0: 1046.5, start: 0.23, dur: 0.48, gain: 0.25 });
          this._tone(ctx, { type: 'sine', f0: 1318.5, start: 0.27, dur: 0.46, gain: 0.18 });
          this._tone(ctx, { type: 'sine', f0: 1567.98, start: 0.31, dur: 0.50, gain: 0.15 });
          this._tone(ctx, { type: 'sine', f0: 2093, start: 0.36, dur: 0.34, gain: 0.09 });
          this._tone(ctx, { type: 'sine', f0: 1046.5, start: 0.44, dur: 0.36, gain: 0.08 });
          break;

        case 'hackGlitch':
          this._tone(ctx, { type: 'square', f0: 1240, f1: 310, start: 0, dur: 0.045, gain: 0.09, filterFreq: 2400 });
          this._noise(ctx, { start: 0.03, dur: 0.08, gain: 0.13, filterType: 'bandpass', freq: 2600, freqEnd: 900, q: 3.0 });
          this._tone(ctx, { type: 'sawtooth', f0: 480, f1: 1520, start: 0.06, dur: 0.06, gain: 0.09, filterFreq: 2800 });
          this._tone(ctx, { type: 'square', f0: 920, f1: 1840, start: 0.12, dur: 0.05, gain: 0.08, filterFreq: 2600 });
          break;

        case 'skillCast':
          this._tone(ctx, { type: 'sine', f0: 76, f1: 44, start: 0.04, dur: 0.30, gain: 0.28, attack: 0.004 });
          this._tone(ctx, { type: 'sine', f0: 280, f1: 1180, start: 0, dur: 0.15, gain: 0.18 });
          this._tone(ctx, { type: 'triangle', f0: 560, f1: 1560, start: 0.02, dur: 0.14, gain: 0.14 });
          this._tone(ctx, { type: 'sine', f0: 170, f1: 52, start: 0.12, dur: 0.26, gain: 0.24 });
          this._noise(ctx, { start: 0.11, dur: 0.18, gain: 0.16, filterType: 'bandpass', freq: 1950, freqEnd: 520, q: 1.5 });
          this._tone(ctx, { type: 'sine', f0: 880, f1: 1320, start: 0.18, dur: 0.16, gain: 0.06 });
          break;

        // ---- v17 新增专属音效 ----
        case 'bossRoar':
          this._tone(ctx, { type: 'sawtooth', f0: 92, f1: 48, start: 0, dur: 0.65, gain: 0.22, attack: 0.04, filterFreq: 380 });
          this._tone(ctx, { type: 'sine', f0: 58, f1: 38, start: 0, dur: 0.72, gain: 0.32, attack: 0.02 });
          this._tone(ctx, { type: 'triangle', f0: 184, f1: 146, start: 0.14, dur: 0.42, gain: 0.14 });
          this._noise(ctx, { start: 0.05, dur: 0.36, gain: 0.12, filterType: 'lowpass', freq: 420, freqEnd: 110 });
          break;

        case 'ultImpact':
          this._tone(ctx, { type: 'sine', f0: 88, f1: 32, start: 0, dur: 0.36, gain: 0.32, attack: 0.003 });
          this._noise(ctx, { start: 0, dur: 0.22, gain: 0.20, filterType: 'bandpass', freq: 1800, freqEnd: 240, q: 1.2 });
          this._tone(ctx, { type: 'sawtooth', f0: 1320, f1: 220, start: 0, dur: 0.16, gain: 0.10, filterFreq: 2800 });
          this._tone(ctx, { type: 'sine', f0: 110, f1: 48, start: 0.14, dur: 0.24, gain: 0.10 });
          break;

        case 'overclock':
          this._tone(ctx, { type: 'sawtooth', f0: 320, f1: 1480, start: 0, dur: 0.26, gain: 0.13, filterFreq: 3200 });
          this._tone(ctx, { type: 'sine', f0: 640, f1: 1920, start: 0.05, dur: 0.28, gain: 0.14 });
          this._tone(ctx, { type: 'sine', f0: 88, f1: 140, start: 0, dur: 0.24, gain: 0.16 });
          this._noise(ctx, { start: 0.02, dur: 0.14, gain: 0.09, filterType: 'highpass', freq: 2800 });
          break;

        case 'empBlast':
          this._tone(ctx, { type: 'sine', f0: 95, f1: 34, start: 0, dur: 0.42, gain: 0.32, attack: 0.003 });
          this._tone(ctx, { type: 'sawtooth', f0: 1850, f1: 120, start: 0, dur: 0.32, gain: 0.14, filterFreq: 3600 });
          this._noise(ctx, { start: 0, dur: 0.28, gain: 0.18, filterType: 'bandpass', freq: 2200, freqEnd: 280, q: 1.8 });
          this._tone(ctx, { type: 'square', f0: 720, f1: 180, start: 0.12, dur: 0.14, gain: 0.07, filterFreq: 1600 });
          break;

        case 'nanoRepair':
          this._tone(ctx, { type: 'sine', f0: 440, f1: 880, start: 0, dur: 0.18, gain: 0.14 });
          this._tone(ctx, { type: 'triangle', f0: 659.25, f1: 1318.5, start: 0.07, dur: 0.24, gain: 0.13 });
          this._tone(ctx, { type: 'sine', f0: 987.77, f1: 1479.98, start: 0.15, dur: 0.28, gain: 0.11 });
          break;

        case 'laser':
          this._tone(ctx, { type: 'sawtooth', f0: 1950, f1: 420, start: 0, dur: 0.12, gain: 0.11, filterFreq: 3200 });
          this._tone(ctx, { type: 'sine', f0: 1320, f1: 360, start: 0, dur: 0.13, gain: 0.13 });
          break;

        case 'lightning':
          this._noise(ctx, { start: 0, dur: 0.11, gain: 0.16, filterType: 'highpass', freq: 2400 });
          this._tone(ctx, { type: 'sawtooth', f0: 1480, f1: 620, start: 0, dur: 0.07, gain: 0.09, filterFreq: 3400 });
          this._tone(ctx, { type: 'triangle', f0: 980, f1: 1860, start: 0.045, dur: 0.08, gain: 0.09 });
          break;

        case 'arenaWin':
          this._tone(ctx, { type: 'sine', f0: 130.81, f1: 98, start: 0, dur: 0.28, gain: 0.22 });
          this._tone(ctx, { type: 'triangle', f0: 523.25, start: 0.02, dur: 0.14, gain: 0.18 });
          this._tone(ctx, { type: 'triangle', f0: 659.25, start: 0.12, dur: 0.14, gain: 0.19 });
          this._tone(ctx, { type: 'triangle', f0: 783.99, start: 0.22, dur: 0.16, gain: 0.2 });
          this._tone(ctx, { type: 'triangle', f0: 987.77, start: 0.32, dur: 0.18, gain: 0.2 });
          this._tone(ctx, { type: 'sine', f0: 1046.5, start: 0.44, dur: 0.52, gain: 0.24 });
          this._tone(ctx, { type: 'sine', f0: 1567.98, start: 0.48, dur: 0.48, gain: 0.14 });
          break;

        case 'horn':
          this._tone(ctx, { type: 'sawtooth', f0: 293.66, f1: 293.66, start: 0, dur: 0.17, gain: 0.12, attack: 0.015, filterFreq: 1650 });
          this._tone(ctx, { type: 'triangle', f0: 293.66, start: 0, dur: 0.18, gain: 0.16, attack: 0.012 });
          this._tone(ctx, { type: 'sawtooth', f0: 440, f1: 440, start: 0.14, dur: 0.18, gain: 0.13, attack: 0.015, filterFreq: 2100 });
          this._tone(ctx, { type: 'triangle', f0: 440, start: 0.14, dur: 0.2, gain: 0.17, attack: 0.012 });
          this._tone(ctx, { type: 'sawtooth', f0: 587.33, f1: 587.33, start: 0.29, dur: 0.44, gain: 0.14, attack: 0.018, filterFreq: 2500 });
          this._tone(ctx, { type: 'triangle', f0: 587.33, start: 0.29, dur: 0.46, gain: 0.19, attack: 0.015 });
          this._tone(ctx, { type: 'sine', f0: 880, start: 0.31, dur: 0.38, gain: 0.09, attack: 0.02 });
          break;

        case 'cloudWhoosh':
          this._noise(ctx, { start: 0, dur: 0.34, gain: 0.11, filterType: 'bandpass', freq: 520, freqEnd: 1180, q: 0.9 });
          this._tone(ctx, { type: 'sine', f0: 220, f1: 340, start: 0, dur: 0.26, gain: 0.05, attack: 0.06 });
          break;

        case 'alarm':
          this._tone(ctx, { type: 'sawtooth', f0: 540, f1: 760, start: 0, dur: 0.18, gain: 0.12, attack: 0.01, filterFreq: 1900 });
          this._tone(ctx, { type: 'triangle', f0: 540, f1: 760, start: 0, dur: 0.18, gain: 0.14, attack: 0.01 });
          this._tone(ctx, { type: 'sawtooth', f0: 540, f1: 820, start: 0.24, dur: 0.22, gain: 0.13, attack: 0.01, filterFreq: 2100 });
          this._tone(ctx, { type: 'triangle', f0: 540, f1: 820, start: 0.24, dur: 0.22, gain: 0.15, attack: 0.01 });
          break;

        case 'clearObstacle':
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

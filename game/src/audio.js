// Procedural sound: every noise the game makes is synthesised with WebAudio,
// so the game ships no audio files and loads nothing from the network.
(function () {
  'use strict';

  var ctx = null;
  var muted = false;
  var engineOsc = null, engineOsc2 = null, engineGain = null, engineFilter = null;
  var windSrc = null, windGain = null, windFilter = null;

  function ensureContext() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    // Engine: two detuned sawtooths through a low-pass, pitch follows RPM.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sawtooth';
    engineOsc2.frequency.value = 82;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    // Wind: looped white noise through a band-pass, loudness follows speed.
    var len = ctx.sampleRate;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    windSrc.start();
    return true;
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  var AudioEngine = {
    // Call from the first user gesture (start button / keypress).
    unlock: function () { ensureContext(); },
    setMuted: function (m) {
      muted = !!m;
      if (engineGain) engineGain.gain.value = muted ? 0 : engineGain.gain.value;
      if (windGain) windGain.gain.value = 0;
    },
    isMuted: function () { return muted; },
    // Continuous engine + wind, called every frame with 0..1 throttle and
    // 0..1 airspeed so the sound tracks the plane.
    update: function (throttle, speedNorm, airborne) {
      if (!ctx || muted) return;
      var rpm = 42 + throttle * 95;
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engineOsc2.frequency.setTargetAtTime(rpm * 1.494, ctx.currentTime, 0.08);
      engineFilter.frequency.setTargetAtTime(300 + throttle * 900, ctx.currentTime, 0.1);
      engineGain.gain.setTargetAtTime(airborne ? 0.045 + throttle * 0.075 : 0.02 + throttle * 0.05, ctx.currentTime, 0.1);
      windFilter.frequency.setTargetAtTime(420 + speedNorm * 1400, ctx.currentTime, 0.12);
      windGain.gain.setTargetAtTime(airborne ? speedNorm * speedNorm * 0.14 : 0, ctx.currentTime, 0.12);
    },
    ring: function () {
      tone(660, 0.22, 'sine', 0.22, 0);
      tone(880, 0.28, 'sine', 0.22, 0.09);
      tone(1320, 0.4, 'sine', 0.18, 0.18);
    },
    click: function () { tone(1200, 0.06, 'square', 0.08, 0); },
    stallWarn: function () { tone(440, 0.14, 'square', 0.07, 0); tone(440, 0.14, 'square', 0.07, 0.2); },
    crash: function () {
      if (!ctx || muted) return;
      var t0 = ctx.currentTime;
      var len = ctx.sampleRate * 0.5;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      var g = ctx.createGain();
      g.gain.value = 0.5;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start(t0);
      tone(90, 0.5, 'sine', 0.3, 0, 40);
    },
    land: function () {
      tone(523, 0.2, 'sine', 0.2, 0);
      tone(659, 0.2, 'sine', 0.2, 0.14);
      tone(784, 0.35, 'sine', 0.22, 0.28);
    },
    fanfare: function () {
      var notes = [523, 659, 784, 1047];
      for (var i = 0; i < notes.length; i++) tone(notes[i], 0.32, 'triangle', 0.2, i * 0.16);
    },
  };

  window.MERPATI_AUDIO = AudioEngine;
})();

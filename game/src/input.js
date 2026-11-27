// Keyboard and mouse input: one small state object the flight model reads
// every frame, so no other file touches the DOM events directly.
(function () {
  'use strict';

  var keys = {};
  var mouse = { x: 0, y: 0, active: false };
  var pressed = {}; // edge-triggered keys, consumed once by the game loop

  function codeOf(e) { return e.code || e.key || ''; }

  window.addEventListener('keydown', function (e) {
    var c = codeOf(e);
    if (!keys[c]) pressed[c] = true;
    keys[c] = true;
    // Keep the game from scrolling the page while it is played.
    if (c === 'Space' || c === 'ArrowUp' || c === 'ArrowDown' ||
        c === 'ArrowLeft' || c === 'ArrowRight') e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { keys[codeOf(e)] = false; });
  window.addEventListener('blur', function () { keys = {}; mouse.active = false; });

  window.addEventListener('mousemove', function (e) {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
    mouse.active = true;
  });

  // Read helpers: pitch/roll are -1..1 stick deflections, throttle is a
  // held-key nudge the flight model integrates.
  var Input = {
    pitch: function () {
      var p = 0;
      if (keys.KeyW || keys.ArrowUp) p -= 1;
      if (keys.KeyS || keys.ArrowDown) p += 1;
      if (mouse.active) p += mouse.y * 0.35;
      return Math.max(-1, Math.min(1, p));
    },
    roll: function () {
      var r = 0;
      if (keys.KeyA || keys.ArrowLeft) r -= 1;
      if (keys.KeyD || keys.ArrowRight) r += 1;
      if (mouse.active) r += mouse.x * 0.45;
      return Math.max(-1, Math.min(1, r));
    },
    throttleUp: function () { return !!(keys.ShiftLeft || keys.ShiftRight); },
    throttleDown: function () { return !!(keys.ControlLeft || keys.ControlRight); },
    brake: function () { return !!keys.Space; },
    // wasPressed consumes the edge, so a single tap fires exactly once.
    wasPressed: function (code) {
      if (pressed[code]) { pressed[code] = false; return true; }
      return false;
    },
    clearPressed: function () { pressed = {}; },
    anyKey: function () { return Object.keys(keys).some(function (k) { return keys[k]; }); },
  };

  window.MERPATI_INPUT = Input;
})();

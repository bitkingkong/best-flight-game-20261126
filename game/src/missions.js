// Missions: the rally itself — six rings in order, then a landing on runway
// 09. Scores, messages and the game state machine live here.
(function () {
  'use strict';

  var CFG = window.MERPATI_CONFIG;

  function createMissions(flight, terrain) {
    var S = CFG.scoring;
    var state = {
      phase: 'title', // title | flying | done | crashed
      ringIndex: 0,
      score: 0,
      ringsPassed: 0,
      startTime: 0,
      endTime: 0,
      message: '',
      messageSub: '',
      ringTimes: [],
    };

    function reset() {
      state.phase = 'title';
      state.ringIndex = 0;
      state.score = 0;
      state.ringsPassed = 0;
      state.startTime = 0;
      state.endTime = 0;
      state.ringTimes = [];
      for (var i = 0; i < terrain.rings.length; i++) {
        terrain.rings[i].passed = false;
        terrain.rings[i].torus.material.emissive.setHex(CFG.palette.ring);
        terrain.rings[i].torus.material.color.setHex(CFG.palette.ring);
      }
      state.message = 'Fly through the glowing rings';
      state.messageSub = 'Ring 1 of 6 · then land on runway 09';
    }

    function start() {
      state.phase = 'flying';
      state.startTime = flight.state.time;
    }

    function nextRing() {
      if (state.ringIndex >= CFG.rings.length) return null;
      return CFG.rings[state.ringIndex];
    }

    // Returns events for the frame: ring passed, all rings done, landed, crashed.
    function update(dt) {
      var events = [];
      if (state.phase !== 'flying') return events;
      var fl = flight.state;
      var ring = nextRing();
      if (ring) {
        var dx = fl.pos.x - ring.x, dy = fl.pos.y - ring.y, dz = fl.pos.z - ring.z;
        var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        // Passed through the hoop when close to its centre plane.
        if (dist < ring.r * 0.85) {
          var elapsed = fl.time - state.startTime;
          var bonus = Math.max(0, S.ringTimeBonus - Math.floor(elapsed / 10));
          state.score += S.ring + bonus;
          state.ringsPassed++;
          state.ringTimes.push(elapsed);
          var entry = terrain.rings[state.ringIndex];
          entry.passed = true;
          entry.torus.material.emissive.setHex(CFG.palette.ringDone);
          entry.torus.material.color.setHex(CFG.palette.ringDone);
          state.ringIndex++;
          events.push({ type: 'ring', index: state.ringsPassed, score: state.score, bonus: bonus });
          if (state.ringIndex >= CFG.rings.length) {
            state.message = 'All rings clear — bring her home';
            state.messageSub = 'Land on runway 09 · gentle and slow';
            events.push({ type: 'allRings' });
          } else {
            state.message = 'Fly through the glowing rings';
            state.messageSub = 'Ring ' + (state.ringIndex + 1) + ' of 6 · then land on runway 09';
          }
        }
      }
      return events;
    }

    function onLanded(soft, speed) {
      if (state.phase !== 'flying') return 0;
      var gained = S.landing + (soft ? S.landingSoftBonus : 0) +
        Math.round(flight.state.fuel * S.fuelBonusPerPct);
      state.score += gained;
      state.phase = 'done';
      state.endTime = flight.state.time;
      return gained;
    }

    function onCrash(reason) {
      state.phase = 'crashed';
      state.endTime = flight.state.time;
      state.message = 'Crashed — ' + reason;
      state.messageSub = 'Press R to fly the rally again';
    }

    function flightTime() {
      if (state.phase === 'flying') return flight.state.time - state.startTime;
      if (state.endTime) return state.endTime - state.startTime;
      return 0;
    }

    return {
      state: state,
      reset: reset,
      start: start,
      nextRing: nextRing,
      update: update,
      onLanded: onLanded,
      onCrash: onCrash,
      flightTime: flightTime,
    };
  }

  window.MERPATI_MISSIONS = { createMissions: createMissions };
})();

// Flight model: a forgiving arcade model with real trade-offs — throttle and
// bank discipline matter, a slow wing stalls, and fuel always runs out.
(function () {
  'use strict';

  var THREE = window.THREE;
  var CFG = window.MERPATI_CONFIG;

  var GEAR_HEIGHT = 1.6; // meters from the ground to the plane's origin

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function createFlight(terrain) {
    var P = CFG.plane;
    var state = {
      pos: new THREE.Vector3(-300, CFG.runway.height + GEAR_HEIGHT, 0),
      heading: Math.PI / 2, // 90 deg: east, down runway 09
      pitch: 0,
      roll: 0,
      speed: 0,
      throttle: 0,
      fuel: P.maxFuel,
      vs: 0,
      airborne: false,
      onGround: true,
      crashed: false,
      landed: false,
      crashReason: '',
      stalled: false,
      time: 0,
    };

    function reset(shot) {
      var rw = CFG.runway;
      state.pos.set(-300, rw.height + GEAR_HEIGHT, 0);
      state.heading = Math.PI / 2;
      state.pitch = 0;
      state.roll = 0;
      state.speed = 0;
      state.throttle = 0;
      state.fuel = P.maxFuel;
      state.vs = 0;
      state.airborne = false;
      state.onGround = true;
      state.crashed = false;
      state.landed = false;
      state.stalled = false;
      state.time = 0;
      if (shot) {
        state.pos.set(shot.pos[0], shot.pos[1], shot.pos[2]);
        state.heading = shot.headingDeg * Math.PI / 180;
        state.throttle = shot.throttle;
        state.speed = shot.throttle * P.maxSpeed * 0.8;
        state.airborne = true;
        state.onGround = false;
      }
    }

    // stick: { pitch: -1..1, roll: -1..1, throttleDelta: -1..1, brake: bool }
    // Returns an array of events for this frame.
    function update(dt, stick) {
      var events = [];
      if (state.crashed || state.landed) return events;
      state.time += dt;

      // Throttle integrates the held keys; empty tanks mean a glider.
      if (state.fuel <= 0) {
        state.throttle = Math.max(0, state.throttle - dt * 0.4);
        if (state.fuel <= 0 && !state._fuelWarned) { state._fuelWarned = true; events.push({ type: 'fuelEmpty' }); }
      } else {
        state.throttle = clamp(state.throttle + stick.throttleDelta * 0.55 * dt, 0, 1);
        var burn = 0.15 + 0.5 * state.throttle; // fuel % per second
        state.fuel = Math.max(0, state.fuel - burn * dt);
      }

      // Stick response softens as the wing unloads near the stall.
      var authority = state.airborne ? clamp(state.speed / P.minFlySpeed, 0.35, 1) : 0;
      var targetRoll = stick.roll * 0.85;
      state.roll += (targetRoll - state.roll) * Math.min(1, dt * 3.2);
      if (state.airborne) {
        state.pitch = clamp(state.pitch + stick.pitch * P.pitchRate * authority * dt, -0.55, 0.6);
      } else {
        state.pitch = 0;
      }
      // Bank turns the nose; a level wing flies straight.
      var turnRate = P.turnFromBank * Math.sin(state.roll) * clamp(state.speed / P.cruiseSpeed, 0, 1.4);
      state.heading += turnRate * dt;

      // Energy: thrust fights drag and gravity along the flight path.
      var thrust = state.throttle * P.accel;
      var drag = 0.00165 * state.speed * state.speed;
      var gravity = 9.81 * Math.sin(state.pitch) * 0.55;
      var brake = stick.brake ? P.brake : 0;
      var rolling = state.onGround ? 2.2 : 0;
      state.speed = Math.max(0, state.speed + (thrust - drag - gravity - brake - rolling) * dt);

      // Stall: below flying speed the nose drops and the wing stops answering.
      state.stalled = state.airborne && state.speed < P.minFlySpeed;
      if (state.stalled) {
        state.pitch = Math.max(state.pitch - dt * 0.5, -0.45);
        if (!state._stallWarned || state.time - state._stallWarned > 2.5) {
          state._stallWarned = state.time;
          events.push({ type: 'stall' });
        }
      }

      // Move along the nose.
      var fwdX = Math.sin(state.heading), fwdZ = -Math.cos(state.heading);
      var climb = Math.sin(state.pitch);
      state.vs = state.airborne ? state.speed * climb : 0;
      state.pos.x += fwdX * state.speed * Math.cos(state.pitch) * dt;
      state.pos.z += fwdZ * state.speed * Math.cos(state.pitch) * dt;
      if (state.airborne) state.pos.y += state.vs * dt;

      // Take-off: fast enough and pulling up lifts off the ground. The bump
      // clears the ground-contact plane, or the same frame would re-land.
      if (!state.airborne && state.speed > P.minFlySpeed + 4 && stick.pitch > 0.2) {
        state.airborne = true;
        state.onGround = false;
        state.pitch = 0.12;
        state.pos.y += 0.6;
        events.push({ type: 'takeoff' });
      }

      // Ground and water contact.
      var groundH = terrain.heightAt(state.pos.x, state.pos.z);
      var overWater = groundH < 0;
      var floorY = overWater ? CFG.seaLevel : groundH;
      if (state.airborne && state.pos.y <= floorY + GEAR_HEIGHT) {
        var rw = CFG.runway;
        var onRunway = Math.abs(state.pos.x - rw.centerX) <= rw.length / 2 &&
          Math.abs(state.pos.z - rw.centerZ) <= rw.width / 2 + 4;
        if (overWater) {
          state.crashed = true;
          state.crashReason = 'ditched in the sea';
          events.push({ type: 'crash', reason: 'ditched in the sea' });
        } else if (state.vs < P.hardLandingVs || state.speed > 82) {
          state.crashed = true;
          state.crashReason = state.vs < P.hardLandingVs ? 'hard landing' : 'too fast on touchdown';
          events.push({ type: 'crash', reason: state.crashReason });
        } else if (onRunway && state.speed < 62) {
          state.landed = true;
          state.pos.y = floorY + GEAR_HEIGHT;
          events.push({ type: 'landed', soft: state.vs > -3.5, speed: state.speed });
        } else {
          // A rough-field touchdown: roll it out, take off again if you can.
          state.airborne = false;
          state.onGround = true;
          state.pos.y = floorY + GEAR_HEIGHT;
          state.pitch = 0;
          state.roll *= 0.3;
          events.push({ type: 'touchdown' });
        }
      }
      if (!state.airborne) {
        state.pos.y = terrain.heightAt(state.pos.x, state.pos.z) + GEAR_HEIGHT;
        if (state.pos.y < CFG.seaLevel + GEAR_HEIGHT && terrain.heightAt(state.pos.x, state.pos.z) < 0) {
          state.crashed = true;
          state.crashReason = 'rolled into the sea';
          events.push({ type: 'crash', reason: 'rolled into the sea' });
        }
      }

      // Keep the rally inside the charted area.
      var limit = CFG.worldSize / 2 - 60;
      state.pos.x = clamp(state.pos.x, -limit, limit);
      state.pos.z = clamp(state.pos.z, -limit, limit);
      return events;
    }

    function forward() {
      return { x: Math.sin(state.heading), z: -Math.cos(state.heading) };
    }

    return {
      state: state,
      reset: reset,
      update: update,
      forward: forward,
      headingDeg: function () {
        var d = state.heading * 180 / Math.PI % 360;
        return (d + 360) % 360;
      },
    };
  }

  window.MERPATI_FLIGHT = { createFlight: createFlight };
})();

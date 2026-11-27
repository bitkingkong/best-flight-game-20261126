// Main: boots the renderer, the chase camera and the game loop, and wires
// every key the help screen promises — F fullscreen, Q render quality.
(function () {
  'use strict';

  var THREE = window.THREE;
  var CFG = window.MERPATI_CONFIG;
  var Input = window.MERPATI_INPUT;
  var AudioEngine = window.MERPATI_AUDIO;
  var HUD = window.MERPATI_HUD;

  var canvas = document.getElementById('game');

  // Renderer: antialiased, and never sharper than the screen needs — the
  // pixel ratio is capped at 2, and Q drops it to 1 for a faster frame.
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  var qualityHigh = true;
  function applyQuality() {
    renderer.setPixelRatio(qualityHigh ? Math.min(window.devicePixelRatio || 1, CFG.quality.high) : CFG.quality.low);
  }
  applyQuality();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(CFG.palette.sky);
  scene.fog = new THREE.Fog(CFG.palette.horizon, 900, 4200);

  var camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.5, 9000);
  camera.position.set(-330, 30, 40);

  // One warm late-afternoon sun plus sky fill, so the whole scene shares a light.
  var sun = new THREE.DirectionalLight(0xfff2d0, 1.9);
  sun.position.set(800, 900, 400);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x4a7a52, 0.95));

  var terrain = window.MERPATI_TERRAIN.buildTerrain(scene);
  var aircraft = window.MERPATI_AIRCRAFT.buildAircraft();
  scene.add(aircraft.group);

  var flight = window.MERPATI_FLIGHT.createFlight(terrain);
  var missions = window.MERPATI_MISSIONS.createMissions(flight, terrain);

  // Screenshot staging (?shot=cover|rings|landing|title): the plane is placed
  // mid-flight and an autopilot flies it, so a still frame already shows the
  // game at its best. This is a real render of the game, not a still image.
  var params = new URLSearchParams(window.location.search);
  var shotName = params.get('shot');
  var shotMode = !!shotName && !!CFG.shots[shotName];
  var autopilot = false;
  var paused = false;

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);

  function startFlight() {
    AudioEngine.unlock();
    AudioEngine.click();
    flight.reset();
    missions.reset();
    missions.start();
    HUD.resetOverlay();
    HUD.setOverlay(false);
    HUD.hideBanner();
    HUD.showBanner('RUNWAY 09 — CLEARED FOR TAKEOFF', 'Full throttle, pull up gently past 110 km/h', 3);
    HUD.setStatus('Flying. Ring 1 of 6.');
  }

  function endFlight(title, body, button) {
    HUD.setOverlayEnd(title, body, button);
    HUD.setStatus(title + '. ' + body);
  }

  // Autopilot: steer toward a point with bank and pitch, hold a target speed.
  // Pitch is a rate in the flight model, so the autopilot returns a pitch
  // correction toward the altitude it wants, not an absolute pitch.
  function autopilotStick(target, targetSpeed, landing) {
    var fl = flight.state;
    var dx = target.x - fl.pos.x, dz = target.z - fl.pos.z;
    var desiredHeading = Math.atan2(dx, -dz);
    var err = desiredHeading - fl.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    var roll = Math.max(-0.8, Math.min(0.8, err * 1.6));
    var dy = target.y - fl.pos.y;
    // Landing approaches track the glide slope with a stronger gain so the
    // plane stays on it instead of drifting high past the runway.
    var desiredPitch = landing
      ? Math.max(-0.35, Math.min(0.15, dy * 0.008))
      : Math.max(-0.28, Math.min(0.32, dy * 0.004));
    var pitch = Math.max(-1, Math.min(1, (desiredPitch - fl.pitch) * 2.5));
    var throttleDelta = fl.speed < targetSpeed - 3 ? 1 : (fl.speed > targetSpeed + 3 ? -1 : 0);
    return { pitch: pitch, roll: roll, throttleDelta: throttleDelta, brake: false };
  }

  function playerStick() {
    return {
      pitch: Input.pitch(),
      roll: Input.roll(),
      throttleDelta: (Input.throttleUp() ? 1 : 0) - (Input.throttleDown() ? 1 : 0),
      brake: Input.brake(),
    };
  }

  function handleKeys() {
    if (Input.wasPressed('KeyF')) {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    }
    if (Input.wasPressed('KeyQ')) {
      qualityHigh = !qualityHigh;
      applyQuality();
      HUD.showBanner(qualityHigh ? 'RENDER QUALITY: HIGH' : 'RENDER QUALITY: FAST',
        qualityHigh ? 'Pixel ratio up to 2 — sharpest image' : 'Pixel ratio 1 — smoothest frame rate', 2);
    }
    if (Input.wasPressed('KeyM')) {
      AudioEngine.setMuted(!AudioEngine.isMuted());
      HUD.showBanner(AudioEngine.isMuted() ? 'SOUND OFF' : 'SOUND ON', '', 1.2);
    }
    if (Input.wasPressed('KeyP') && missions.state.phase === 'flying') {
      paused = !paused;
      HUD.showBanner(paused ? 'PAUSED' : 'FLYING', paused ? 'Press P to resume' : '', 1.4);
    }
    if (Input.wasPressed('KeyR') && missions.state.phase !== 'title') {
      paused = false;
      startFlight();
    }
    if (Input.wasPressed('Enter') && missions.state.phase !== 'flying') {
      startFlight();
    }
  }

  document.getElementById('startBtn').addEventListener('click', startFlight);

  // Title orbit: while the title card is up, the camera slowly circles the
  // parked plane so the menu sits over a living scene.
  var camPos = new THREE.Vector3(-330, 30, 40);
  var camLook = new THREE.Vector3();
  var titleAngle = 0;

  function updateCamera(dt, t) {
    var fl = flight.state;
    var desired = new THREE.Vector3();
    var look = new THREE.Vector3();
    if (missions.state.phase === 'title' && !shotMode) {
      titleAngle += dt * 0.09;
      desired.set(fl.pos.x + Math.cos(titleAngle) * 26, fl.pos.y + 9, fl.pos.z + Math.sin(titleAngle) * 26);
      look.copy(fl.pos);
    } else {
      var fwd = flight.forward();
      var fwd3 = new THREE.Vector3(fwd.x * Math.cos(fl.pitch), Math.sin(fl.pitch), fwd.z * Math.cos(fl.pitch));
      desired.copy(fl.pos).addScaledVector(fwd3, -13.5);
      desired.y += 3.6;
      var groundH = terrain.heightAt(desired.x, desired.z);
      if (desired.y < groundH + 4) desired.y = groundH + 4;
      if (desired.y < 2.5) desired.y = 2.5;
      look.copy(fl.pos).addScaledVector(fwd3, 16);
      look.y += 1.2;
    }
    var k = 1 - Math.exp(-dt * 4.2);
    // Snap when far away (boot, reset, or a slow frame rate): the camera must
    // never swoop across the map while the pilot is already flying.
    if (camPos.distanceTo(desired) > 40) {
      camPos.copy(desired);
      camLook.copy(look);
    } else {
      camPos.lerp(desired, k);
      camLook.lerp(look, 1 - Math.exp(-dt * 6));
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    var speedNorm = Math.max(0, Math.min(1, fl.speed / CFG.plane.maxSpeed));
    var targetFov = 68 + speedNorm * 12;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 2);
      camera.updateProjectionMatrix();
    }
  }

  function updatePlaneMesh() {
    var fl = flight.state;
    var g = aircraft.group;
    g.position.copy(fl.pos);
    g.rotation.order = 'YZX';
    g.rotation.y = Math.PI / 2 - fl.heading;
    g.rotation.z = fl.pitch;
    g.rotation.x = fl.roll;
    aircraft.spinPropeller(1 / 60, fl.throttle);
  }

  var last = performance.now();
  var elapsed = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    // Clamp both ways: a negative step (first frame's timestamp can predate
    // the module's clock) would run the flight model backwards.
    var dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    elapsed += dt;
    handleKeys();

    var phase = missions.state.phase;
    if (!paused && phase !== 'title') {
      var stick;
      if (autopilot) {
        var target;
        if (shotName === 'landing' || missions.state.ringIndex >= CFG.rings.length) {
          // Final approach: aim at a point 200 m ahead on the runway
          // centreline, on a steady glide down to the touchdown point — a
          // fixed point target would make the pilot turn back once past it.
          var touchdownX = -100;
          var tx = flight.state.pos.x + 200;
          var glideY = CFG.runway.height + Math.max(0, (touchdownX - tx)) * 0.12;
          target = { x: tx, y: glideY, z: 0 };
          stick = autopilotStick(target, 34, true);
        } else {
          var ring = missions.nextRing();
          if (ring) stick = autopilotStick({ x: ring.x, y: ring.y, z: ring.z }, 58);
          else {
            // All rings done: same centreline glide as the landing shot.
            var tx2 = flight.state.pos.x + 200;
            var gy2 = CFG.runway.height + Math.max(0, (-100 - tx2)) * 0.12;
            stick = autopilotStick({ x: tx2, y: gy2, z: 0 }, 34, true);
          }
        }
      } else {
        stick = playerStick();
      }
      var flightEvents = flight.update(dt, stick);
      var missionEvents = missions.update(dt);
      for (var i = 0; i < flightEvents.length; i++) {
        var ev = flightEvents[i];
        if (ev.type === 'takeoff') HUD.showBanner('AIRBORNE', 'Gear up in your head — she flies now', 2);
        if (ev.type === 'stall') AudioEngine.stallWarn();
        if (ev.type === 'fuelEmpty') HUD.showBanner('FUEL EMPTY', 'Glide her to the runway', 3);
        if (ev.type === 'touchdown') HUD.showBanner('TOUCHDOWN', 'Rolling — throttle up to go again', 2);
        if (ev.type === 'landed') {
          if (missions.state.ringsPassed === 6) {
            var gained = missions.onLanded(ev.soft, ev.speed);
            AudioEngine.land();
            endFlight('LANDED — RALLY COMPLETE',
              'Score ' + missions.state.score + ' · +' + gained + ' for the landing · ' +
              Math.round(missions.flightTime()) + ' s in the air · fuel ' + Math.round(flight.state.fuel) + '% left. ' +
              'All six rings threaded.', 'FLY AGAIN');
          } else {
            // A runway touchdown with rings still to fly is not the end: roll
            // out and take off again for the rings that are left.
            flight.state.landed = false;
            flight.state.airborne = false;
            flight.state.onGround = true;
            AudioEngine.land();
            HUD.showBanner('TOUCHDOWN ON RUNWAY 09',
              missions.state.ringsPassed + ' of 6 rings — throttle up and go again', 3);
          }
        }
        if (ev.type === 'crash') {
          missions.onCrash(ev.reason);
          AudioEngine.crash();
          endFlight('CRASHED',
            'Score ' + missions.state.score + ' · ' + ev.reason + ' · ' + missions.state.ringsPassed + ' of 6 rings. ' +
            'The rally is still there — fly it again.', 'FLY AGAIN');
        }
      }
      for (var j = 0; j < missionEvents.length; j++) {
        var mev = missionEvents[j];
        if (mev.type === 'ring') {
          AudioEngine.ring();
          HUD.showBanner('RING ' + mev.index + ' OF 6  ·  +' + (CFG.scoring.ring + mev.bonus),
            mev.index === 6 ? 'All rings clear — land on runway 09' : 'Next ring is ahead — follow the light column', 2.2);
          HUD.setStatus('Ring ' + mev.index + ' of 6. Score ' + mev.score + '.');
        }
        if (mev.type === 'allRings') AudioEngine.fanfare();
      }
      AudioEngine.update(flight.state.throttle, Math.max(0, Math.min(1, flight.state.speed / CFG.plane.maxSpeed)), flight.state.airborne);
    } else if (phase === 'title') {
      AudioEngine.update(0, 0, false);
    }

    terrain.update(dt, elapsed);
    updatePlaneMesh();
    updateCamera(dt, elapsed);
    HUD.update(flight, missions);
    renderer.render(scene, camera);
  }

  // Boot: fresh rally on the runway, title card up. In shot mode the game
  // starts itself so the frame is already flying when the screenshot lands.
  // A read-only handle for local play-testing and verification.
  window.MERPATI_DEBUG = { scene: scene, camera: camera, flight: flight, aircraft: aircraft, terrain: terrain, missions: missions, renderer: renderer };
  flight.reset();
  missions.reset();
  if (shotMode) {
    var shot = CFG.shots[shotName];
    flight.reset(shot);
    missions.start();
    autopilot = true;
    HUD.setOverlay(shotName === 'title');
    if (shotName === 'landing') { missions.state.ringIndex = 6; missions.state.ringsPassed = 6; }
  } else {
    HUD.setOverlay(true);
  }
  resize();
  requestAnimationFrame(frame);
})();

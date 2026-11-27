// Terrain and world dressing: procedural islands, sea, runway, target rings
// and clouds. Nothing is loaded from a file — every shape is built here.
(function () {
  'use strict';

  var THREE = window.THREE;
  var CFG = window.MERPATI_CONFIG;

  // --- Deterministic value noise (seeded, no library) ----------------------
  function hash2(ix, iz) {
    var h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }
  function fade(t) { return t * t * (3 - 2 * t); }
  function noise2(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var a = hash2(ix, iz), b = hash2(ix + 1, iz);
    var c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    var ux = fade(fx), uz = fade(fz);
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uz;
  }
  function fbm(x, z) {
    var v = 0, amp = 0.5, f = 1;
    for (var o = 0; o < 4; o++) {
      v += amp * noise2(x * f, z * f);
      amp *= 0.5; f *= 2.03;
    }
    return v; // roughly 0..1
  }

  // --- Island layout -------------------------------------------------------
  // Smaller, separated islands with real sea channels between them, so the
  // rally circuit has open airspace and the runway has a clear approach.
  var ISLANDS = [
    { cx: 0,     cz: 0,     r: 800,  h: 150 },
    { cx: 1150,  cz: -650,  r: 420,  h: 120 },
    { cx: -950,  cz: 750,   r: 500,  h: 140 },
    { cx: 450,   cz: 1150,  r: 380,  h: 100 },
    { cx: -1250, cz: -850,  r: 350,  h: 90 },
    { cx: 1500,  cz: 900,   r: 300,  h: 80 },
  ];

  function smoothstep(a, b, x) {
    var t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  // Ground height at any (x, z). The flight model and the mesh both use it.
  function heightAt(x, z) {
    var total = 0;
    for (var i = 0; i < ISLANDS.length; i++) {
      var is = ISLANDS[i];
      var dx = (x - is.cx) / is.r, dz = (z - is.cz) / is.r;
      var d2 = dx * dx + dz * dz;
      if (d2 < 4) {
        var rough = 0.55 + 0.45 * fbm(x * 0.004 + 11, z * 0.004 + 7);
        total += is.h * Math.exp(-d2 * 1.15) * rough;
      }
    }
    // Rolling hills only where land already rises; the sea floor stays flat.
    var land = Math.max(0, Math.min(1, total / 40));
    total += (fbm(x * 0.002 + 3, z * 0.002 + 9) - 0.5) * 34 * land;
    if (total < 2) total = -8; // sea floor
    // Flatten a shelf for the runway on the home island, extended along the
    // runway axis so take-off and the landing approach stay clear.
    var rw = CFG.runway;
    var halfL = rw.length / 2 + 100;
    var halfW = rw.width / 2 + 25;
    var ox = Math.max(0, Math.abs(x - rw.centerX) - halfL);
    var oz = Math.max(0, Math.abs(z - rw.centerZ) - halfW);
    var outside = Math.max(ox, oz);
    var blend = smoothstep(0, 250, outside);
    return rw.height + (total - rw.height) * blend;
  }

  function buildTerrain(scene) {
    var P = CFG.palette;
    var size = CFG.worldSize;
    var seg = 150;
    var geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var sand = new THREE.Color(P.sand), grass = new THREE.Color(P.grass);
    var forest = new THREE.Color(P.forest), rock = new THREE.Color(P.rock);
    var snow = new THREE.Color(P.snow);
    var tmp = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var h = heightAt(x, z);
      pos.setY(i, h);
      if (h < 3) tmp.copy(sand);
      else if (h < 70) tmp.copy(grass).lerp(forest, fbm(x * 0.01, z * 0.01) * 0.7);
      else if (h < 150) tmp.copy(forest).lerp(rock, smoothstep(70, 150, h));
      else if (h < 215) tmp.copy(rock);
      else tmp.copy(rock).lerp(snow, smoothstep(215, 250, h));
      // Slight brightness variation so the land reads as one style, not flat.
      var v = 0.92 + fbm(x * 0.02 + 5, z * 0.02) * 0.16;
      colors[i * 3] = tmp.r * v;
      colors[i * 3 + 1] = tmp.g * v;
      colors[i * 3 + 2] = tmp.b * v;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    ground.name = 'islands';
    scene.add(ground);

    // Sea: one big calm plane, slightly transparent so the shelf shows.
    var sea = new THREE.Mesh(
      new THREE.PlaneGeometry(size * 2.4, size * 2.4),
      new THREE.MeshPhongMaterial({ color: P.sea, transparent: true, opacity: 0.93, shininess: 90, specular: 0x99ccdd })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = CFG.seaLevel;
    sea.name = 'sea';
    scene.add(sea);

    buildRunway(scene);
    var rings = buildRings(scene);
    var clouds = buildClouds(scene);
    buildTrees(scene);

    return {
      heightAt: heightAt,
      rings: rings,
      update: function (dt, t) {
        for (var i = 0; i < clouds.length; i++) {
          var c = clouds[i];
          c.position.x += c.userData.speed * dt;
          if (c.position.x > size) c.position.x = -size;
        }
        for (var j = 0; j < rings.length; j++) {
          var ring = rings[j];
          var pulse = 1 + Math.sin(t * 2.4 + j) * 0.045;
          ring.mesh.scale.set(pulse, pulse, 1);
        }
      },
    };
  }

  function buildRunway(scene) {
    var P = CFG.palette;
    var rw = CFG.runway;
    var group = new THREE.Group();
    group.name = 'runway';
    var top = rw.height + 0.25;
    var strip = new THREE.Mesh(
      new THREE.PlaneGeometry(rw.length, rw.width),
      new THREE.MeshLambertMaterial({ color: P.runway })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = 0;
    strip.position.set(rw.centerX, top, rw.centerZ);
    group.add(strip);
    // Centreline dashes and threshold bars, painted as thin white slabs.
    var dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (var x = -rw.length / 2 + 40; x < rw.length / 2 - 20; x += 60) {
      var dash = new THREE.Mesh(new THREE.PlaneGeometry(30, 2.4), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(rw.centerX + x, top + 0.05, rw.centerZ);
      group.add(dash);
    }
    for (var s = -1; s <= 1; s += 2) {
      for (var k = -2; k <= 2; k++) {
        var bar = new THREE.Mesh(new THREE.PlaneGeometry(14, 3), dashMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(rw.centerX + s * (rw.length / 2 - 22), top + 0.05, rw.centerZ + k * 7);
        group.add(bar);
      }
    }
    // Edge lights: small warm lamps that read at dusk and in screenshots.
    var lampGeo = new THREE.SphereGeometry(1.1, 8, 6);
    var lampMat = new THREE.MeshBasicMaterial({ color: 0xffd75e });
    for (var e = -rw.length / 2 + 10; e <= rw.length / 2 - 10; e += 70) {
      for (var side = -1; side <= 1; side += 2) {
        var lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(rw.centerX + e, top + 1.2, rw.centerZ + side * (rw.width / 2 + 2));
        group.add(lamp);
      }
    }
    // Windsock near the threshold so the wind direction reads in the scene.
    var pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 12, 8),
      new THREE.MeshLambertMaterial({ color: 0xdddddd })
    );
    pole.position.set(rw.centerX - rw.length / 2 + 30, top + 6, rw.centerZ + rw.width / 2 + 12);
    group.add(pole);
    var sock = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 7, 10),
      new THREE.MeshLambertMaterial({ color: 0xff7a1a })
    );
    sock.rotation.z = Math.PI / 2.4;
    sock.position.set(rw.centerX - rw.length / 2 + 33, top + 11.5, rw.centerZ + rw.width / 2 + 12);
    group.add(sock);
    scene.add(group);
  }

  function buildRings(scene) {
    var P = CFG.palette;
    var rings = [];
    for (var i = 0; i < CFG.rings.length; i++) {
      var def = CFG.rings[i];
      var group = new THREE.Group();
      group.position.set(def.x, def.y, def.z);
      // Face the ring toward the previous waypoint so it reads as a gate.
      var prev = i === 0 ? { x: -300, y: 20, z: 0 } : CFG.rings[i - 1];
      group.lookAt(prev.x, prev.y, prev.z);
      var torus = new THREE.Mesh(
        new THREE.TorusGeometry(def.r, 1.7, 12, 42),
        new THREE.MeshStandardMaterial({
          color: P.ring, emissive: P.ring, emissiveIntensity: 0.9,
          metalness: 0.2, roughness: 0.35,
        })
      );
      torus.name = 'ring-' + (i + 1);
      group.add(torus);
      var inner = new THREE.Mesh(
        new THREE.TorusGeometry(def.r - 3, 0.5, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0xfff2c0 })
      );
      group.add(inner);
      // A faint light column under the ring so it can be spotted from afar.
      var beam = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.2, def.y, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: P.ring, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.y = -def.y / 2;
      group.add(beam);
      scene.add(group);
      rings.push({ mesh: group, def: def, passed: false, torus: torus });
    }
    return rings;
  }

  function buildClouds(scene) {
    var clouds = [];
    // Unlit white: a cloud lit only by bounce light reads grey from below,
    // and these must read as bright puffs against the sky.
    var mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    var geo = new THREE.SphereGeometry(1, 10, 8);
    for (var i = 0; i < 34; i++) {
      var cloud = new THREE.Group();
      var puffs = 3 + Math.floor(hash2(i, 7) * 3);
      for (var p = 0; p < puffs; p++) {
        var m = new THREE.Mesh(geo, mat);
        m.position.set((hash2(i * 5 + p, 1) - 0.5) * 90, (hash2(i * 5 + p, 2) - 0.5) * 14, (hash2(i * 5 + p, 3) - 0.5) * 40);
        var s = 16 + hash2(i * 5 + p, 4) * 26;
        m.scale.set(s, s * 0.42, s * 0.8);
        cloud.add(m);
      }
      cloud.position.set((hash2(i, 11) - 0.5) * CFG.worldSize, 300 + hash2(i, 13) * 190, (hash2(i, 17) - 0.5) * CFG.worldSize);
      cloud.userData.speed = 2 + hash2(i, 19) * 3;
      scene.add(cloud);
      clouds.push(cloud);
    }
    return clouds;
  }

  function buildTrees(scene) {
    // Two instanced meshes: trunks and canopies, scattered on the grass.
    var trunkGeo = new THREE.CylinderGeometry(0.7, 1.1, 7, 6);
    var canopyGeo = new THREE.ConeGeometry(5.5, 16, 8);
    var trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
    var canopyMat = new THREE.MeshLambertMaterial({ color: CFG.palette.forest });
    var spots = [];
    var tries = 0;
    while (spots.length < 130 && tries < 3000) {
      tries++;
      var x = (hash2(tries, 31) - 0.5) * 3400;
      var z = (hash2(tries, 37) - 0.5) * 3400;
      var h = heightAt(x, z);
      var rw = CFG.runway;
      var nearRunway = Math.abs(x - rw.centerX) < rw.length / 2 + 120 && Math.abs(z - rw.centerZ) < rw.width / 2 + 120;
      if (h > 9 && h < 120 && !nearRunway) spots.push({ x: x, z: z, h: h, s: 0.8 + hash2(tries, 41) * 0.9 });
    }
    var trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    var canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, spots.length);
    var m4 = new THREE.Matrix4();
    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      m4.makeScale(sp.s, sp.s, sp.s);
      m4.setPosition(sp.x, sp.h + 3.5 * sp.s, sp.z);
      trunks.setMatrixAt(i, m4);
      m4.makeScale(sp.s, sp.s, sp.s);
      m4.setPosition(sp.x, sp.h + (7 + 8) * sp.s, sp.z);
      canopies.setMatrixAt(i, m4);
    }
    trunks.name = 'trees-trunks';
    canopies.name = 'trees-canopies';
    scene.add(trunks);
    scene.add(canopies);
  }

  window.MERPATI_TERRAIN = { buildTerrain: buildTerrain, heightAt: heightAt };
})();

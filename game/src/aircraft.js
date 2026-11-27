// The aircraft: a single original prop plane, "Merpati", built from simple
// primitives in one warm livery so it reads as a built machine, not a box.
(function () {
  'use strict';

  var THREE = window.THREE;
  var CFG = window.MERPATI_CONFIG;

  function buildAircraft() {
    var P = CFG.palette;
    var plane = new THREE.Group();
    plane.name = 'merpati-plane';

    var bodyMat = new THREE.MeshStandardMaterial({ color: P.planeBody, metalness: 0.35, roughness: 0.45 });
    var trimMat = new THREE.MeshStandardMaterial({ color: P.planeTrim, metalness: 0.3, roughness: 0.5 });
    var glassMat = new THREE.MeshStandardMaterial({ color: P.planeGlass, metalness: 0.7, roughness: 0.15 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x22262b, metalness: 0.4, roughness: 0.6 });

    // Fuselage: a tapered cylinder pointing +X, nose cone, tail cone.
    var fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.62, 5.6, 14), bodyMat);
    fuselage.rotation.z = Math.PI / 2;
    fuselage.name = 'fuselage';
    plane.add(fuselage);
    var nose = new THREE.Mesh(new THREE.ConeGeometry(1.02, 1.7, 14), trimMat);
    nose.rotation.z = -Math.PI / 2;
    nose.position.x = 3.6;
    nose.name = 'nose-cone';
    plane.add(nose);
    var tail = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.8, 12), bodyMat);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -3.6;
    tail.name = 'tail-cone';
    plane.add(tail);

    // Canopy: a dark glass bubble over the cockpit, plus a lit panel inside.
    var canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), glassMat);
    canopy.scale.set(1.7, 0.75, 0.9);
    canopy.position.set(1.15, 0.85, 0);
    canopy.name = 'canopy';
    plane.add(canopy);
    var panelGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.22, 0.9),
      new THREE.MeshBasicMaterial({ color: 0x7ee0a8 })
    );
    panelGlow.position.set(1.7, 0.55, 0);
    panelGlow.name = 'instrument-glow';
    plane.add(panelGlow);

    // Main wing: one wide slab with rounded tips, plus a trim stripe.
    var wing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 10.4), bodyMat);
    wing.position.set(0.35, -0.15, 0);
    wing.name = 'main-wing';
    plane.add(wing);
    var stripe = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.05, 10.45), trimMat);
    stripe.position.set(0.35, -0.05, 0);
    stripe.name = 'wing-stripe';
    plane.add(stripe);
    var tipL = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), trimMat);
    tipL.position.set(0.35, -0.15, 5.2);
    plane.add(tipL);
    var tipR = tipL.clone();
    tipR.position.z = -5.2;
    plane.add(tipR);

    // Tail: vertical fin and horizontal stabiliser.
    var fin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.0, 0.18), trimMat);
    fin.position.set(-3.4, 0.85, 0);
    fin.rotation.z = 0.35;
    fin.name = 'tail-fin';
    plane.add(fin);
    var stab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 3.6), bodyMat);
    stab.position.set(-3.4, 0.15, 0);
    stab.name = 'stabiliser';
    plane.add(stab);

    // Propeller: a spinner plus two blades that spin in the loop.
    var spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 12), darkMat);
    spinner.rotation.z = -Math.PI / 2;
    spinner.position.x = 4.8;
    spinner.name = 'spinner';
    plane.add(spinner);
    var prop = new THREE.Group();
    prop.name = 'propeller';
    prop.position.x = 4.55;
    var bladeGeo = new THREE.BoxGeometry(0.12, 4.4, 0.5);
    var blade1 = new THREE.Mesh(bladeGeo, darkMat);
    prop.add(blade1);
    var blade2 = new THREE.Mesh(bladeGeo, darkMat);
    blade2.rotation.x = Math.PI / 2;
    prop.add(blade2);
    plane.add(prop);

    // Landing gear: two fixed wheels and a tail wheel.
    var wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.35, 12);
    wheelGeo.rotateX(Math.PI / 2);
    for (var s = -1; s <= 1; s += 2) {
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.3, 6), darkMat);
      strut.position.set(1.0, -0.85, s * 1.5);
      plane.add(strut);
      var wheel = new THREE.Mesh(wheelGeo, darkMat);
      wheel.position.set(1.0, -1.45, s * 1.5);
      wheel.name = s > 0 ? 'wheel-left' : 'wheel-right';
      plane.add(wheel);
    }

    // Navigation lights: red port, green starboard, white tail — lit, so the
    // aircraft reads as flown even from behind.
    var navMat = function (c) { return new THREE.MeshBasicMaterial({ color: c }); };
    var navL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), navMat(0xff2e2e));
    navL.position.set(0.35, -0.15, 5.25);
    plane.add(navL);
    var navR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), navMat(0x2eff5e));
    navR.position.set(0.35, -0.15, -5.25);
    plane.add(navR);
    var navT = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), navMat(0xffffff));
    navT.position.set(-4.5, 0.2, 0);
    plane.add(navT);

    return {
      group: plane,
      propeller: prop,
      spinPropeller: function (dt, throttle) {
        prop.rotation.x += dt * (6 + throttle * 46);
      },
    };
  }

  window.MERPATI_AIRCRAFT = { buildAircraft: buildAircraft };
})();

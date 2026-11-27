// HUD: every number and warning on screen. DOM text stays crisp at any
// window size, which is what makes the screenshots readable when shrunk.
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var bannerTimer = null;

  function pad3(n) {
    n = Math.round(n) % 360;
    return (n < 100 ? (n < 10 ? '00' : '0') : '') + n;
  }
  function cardinal(deg) {
    var names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return names[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  }

  function compassStrip(headingDeg) {
    var parts = [];
    for (var off = -60; off <= 60; off += 30) {
      var d = Math.round((headingDeg + off + 360) % 360);
      var label = (d % 90 === 0) ? cardinal(d) : pad3(d);
      parts.push(off === 0 ? '[' + label + ']' : label);
    }
    return parts.join('  ');
  }

  var HUD = {
    showBanner: function (big, small, seconds) {
      $('bannerBig').textContent = big;
      $('bannerSmall').textContent = small || '';
      $('banner').style.display = 'block';
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(function () { $('banner').style.display = 'none'; }, (seconds || 2.6) * 1000);
    },
    hideBanner: function () { $('banner').style.display = 'none'; },
    showWarning: function (text, amber) {
      var w = $('warnText');
      w.textContent = text;
      w.className = 'w' + (amber ? ' amber' : '');
      $('warn').style.display = text ? 'block' : 'none';
    },
    hideWarning: function () { $('warn').style.display = 'none'; },
    setOverlay: function (visible) { $('overlay').style.display = visible ? 'flex' : 'none'; },
    setOverlayEnd: function (title, body, button) {
      var card = document.querySelector('#overlay .card');
      card.querySelector('h1').textContent = title;
      card.querySelector('h2').textContent = '';
      card.querySelector('p').textContent = body;
      card.querySelector('.keys').style.display = 'none';
      card.querySelector('.fine').style.display = 'none';
      $('startBtn').textContent = button || 'FLY AGAIN';
      $('overlay').style.display = 'flex';
    },
    resetOverlay: function () {
      var card = document.querySelector('#overlay .card');
      card.querySelector('h1').textContent = 'MERPATI';
      card.querySelector('h2').textContent = 'ISLAND AIR RALLY';
      card.querySelector('p').textContent = 'Sun, sea and six glowing rings. Fly the rally circuit around the islands, thread every ring, then bring her home on runway 09. Watch your fuel — a greedy throttle leaves you gliding.';
      card.querySelector('.keys').style.display = 'inline-block';
      card.querySelector('.fine').style.display = 'block';
      $('startBtn').textContent = 'TAKE OFF';
    },
    // Called every frame with the live flight and mission state.
    update: function (flight, missions) {
      var fl = flight.state;
      var ms = missions.state;
      $('altVal').textContent = Math.max(0, Math.round(fl.pos.y));
      $('spdVal').textContent = Math.round(fl.speed * 3.6);
      var vs = fl.airborne ? fl.vs : 0;
      $('vsVal').textContent = (vs >= 0 ? '+' : '') + vs.toFixed(1);
      var hdg = flight.headingDeg();
      $('compassStrip').textContent = compassStrip(hdg);
      $('hdgVal').innerHTML = 'HEADING ' + pad3(hdg) + '&deg; &middot; ' + cardinal(hdg);
      $('thrVal').textContent = Math.round(fl.throttle * 100) + '%';
      $('thrFill').style.width = Math.round(fl.throttle * 100) + '%';
      $('scoreVal').textContent = ms.score;
      $('fuelFill').style.width = Math.max(0, fl.fuel) + '%';
      $('fuelText').textContent = 'FUEL ' + Math.round(fl.fuel) + '%';
      $('fuelFill').style.background = fl.fuel < 25
        ? 'linear-gradient(90deg, #e0483e, #ff7a5e)'
        : 'linear-gradient(90deg, #37d67a, #a8e635)';
      $('missionLine').textContent = ms.message;
      $('missionSub').textContent = ms.messageSub;
      $('gearVal').textContent = fl.airborne ? 'GEAR DOWN · IN FLIGHT' : 'GEAR DOWN · ON GROUND';
      // Warnings, worst first.
      if (fl.crashed) HUD.showWarning('');
      else if (fl.stalled) HUD.showWarning('STALL — NOSE DOWN, POWER UP');
      else if (fl.fuel <= 0) HUD.showWarning('FUEL EMPTY — GLIDING', true);
      else if (fl.fuel < 20) HUD.showWarning('LOW FUEL', true);
      else if (fl.airborne && fl.vs < -9) HUD.showWarning('PULL UP', true);
      else HUD.hideWarning();
    },
    setStatus: function (text) { $('status').textContent = text; },
  };

  window.MERPATI_HUD = HUD;
})();

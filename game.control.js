/* ═══════════════════════════════════════════════════════════════
   LV666 — GAME CONTROL HELPERS
   Standalone file. Load AFTER app.js in index.html.
   Reads admin-set values from Firebase. Returns game outcomes.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  if (typeof firebase === 'undefined' || !firebase.database) {
    console.warn('[LVGC] Firebase not loaded — game control disabled');
    return;
  }

  var DB = firebase.database();

  /* ─── AVIATOR ─── Get crash multiplier for next round */
  window.getAviatorCrashPoint = async function () {
    try {
      var snap = await DB.ref('gameControl/aviator').once('value');
      var ctrl = snap.val() || {};
      var crash;

      if (ctrl.mode === 'manual' && ctrl.nextRoundForced != null) {
        crash = parseFloat(ctrl.nextRoundForced);
      } else {
        var min = parseFloat(ctrl.minCrash) || 1.0;
        var max = parseFloat(ctrl.maxCrash) || 100.0;
        var r = Math.pow(Math.random(), 2.5);
        crash = min + (max - min) * r;
      }

      var finalCrash = Math.max(1.0, parseFloat(crash.toFixed(2)));

      DB.ref('gameControl/aviator').update({
        lastCrash: finalCrash,
        lastCrashTime: Date.now()
      });
      DB.ref('gameControl/aviator/history').push({
        crash: finalCrash,
        time: Date.now()
      });

      DB.ref('gameControl/aviator/history').once('value').then(function (s) {
        var items = Object.entries(s.val() || {}).sort(function (a, b) {
          return a[1].time - b[1].time;
        });
        if (items.length > 100) {
          items.slice(0, items.length - 100).forEach(function (pair) {
            DB.ref('gameControl/aviator/history/' + pair[0]).remove();
          });
        }
      });

      return finalCrash;
    } catch (e) {
      console.warn('[LVGC] Aviator fallback:', e);
      return parseFloat((1 + Math.random() * 3).toFixed(2));
    }
  };

  /* ─── WINGO ─── Get result number (0-9) */
  window.getWingoResult = async function () {
    try {
      var snap = await DB.ref('gameControl/wingo').once('value');
      var ctrl = snap.val() || {};
      var num;

      if (ctrl.mode === 'manual' && ctrl.nextRoundForced != null) {
        num = parseInt(ctrl.nextRoundForced) % 10;
      } else if (ctrl.mode === 'manual' && ctrl.nextColorForced) {
        var pools = {
          green: [1, 3, 7, 9],
          red: [2, 4, 6, 8],
          violet: [0, 5]
        };
        var arr = pools[ctrl.nextColorForced] || [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
        num = arr[Math.floor(Math.random() * arr.length)];
      } else {
        num = Math.floor(Math.random() * 10);
      }

      DB.ref('gameControl/wingo').update({
        lastResult: num,
        lastResultTime: Date.now()
      });

      return num;
    } catch (e) {
      console.warn('[LVGC] Wingo fallback:', e);
      return Math.floor(Math.random() * 10);
    }
  };

  /* ─── CHICKEN ROAD ─── Get bomb lane positions */
  window.getChickenRoadBombs = async function (totalLanes) {
    totalLanes = totalLanes || 15;
    try {
      var snap = await DB.ref('gameControl/chickenroad').once('value');
      var ctrl = snap.val() || {};
      var bombs = null;

      if (ctrl.mode === 'manual' && Array.isArray(ctrl.nextBombs) && ctrl.nextBombs.length) {
        bombs = ctrl.nextBombs.filter(function (x) {
          return x >= 1 && x <= totalLanes;
        });
        if (!bombs.length) bombs = null;
      }
      if (!bombs) {
        var count = Math.max(1, Math.floor(totalLanes / 3));
        bombs = [];
        var pool = [];
        for (var i = 1; i <= totalLanes; i++) pool.push(i);
        while (bombs.length < count && pool.length) {
          bombs.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        }
      }
      return bombs;
    } catch (e) {
      return [3, 7, 11];
    }
  };

  /* ─── MINES ─── Get mine grid positions */
  window.getMinesPositions = async function (totalCells, mineCount) {
    totalCells = totalCells || 25;
    mineCount = mineCount || 3;
    try {
      var snap = await DB.ref('gameControl/mines').once('value');
      var ctrl = snap.val() || {};
      var pos = null;

      if (ctrl.mode === 'manual' && Array.isArray(ctrl.nextMines) && ctrl.nextMines.length) {
        pos = ctrl.nextMines.filter(function (x) {
          return x >= 1 && x <= totalCells;
        });
        if (!pos.length) pos = null;
      }
      if (!pos) {
        pos = [];
        var pool = [];
        for (var i = 1; i <= totalCells; i++) pool.push(i);
        while (pos.length < mineCount && pool.length) {
          pos.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        }
      }
      return pos;
    } catch (e) {
      return [];
    }
  };

  /* ─── SLOTS ─── Get RTP percentage */
  window.getSlotsRTP = async function () {
    try {
      var snap = await DB.ref('gameControl/slots/rtp').once('value');
      return parseInt(snap.val()) || 95;
    } catch (e) {
      return 95;
    }
  };

  /* ─── DEBUG ─── Run LVGC.test() in console to verify */
  window.LVGC = {
    test: async function () {
      console.log('🎮 LVGC Test:');
      console.log('Aviator crash:', await getAviatorCrashPoint());
      console.log('Wingo result:', await getWingoResult());
      console.log('Chicken bombs (15 lanes):', await getChickenRoadBombs(15));
      console.log('Mines (25 cells, 3 mines):', await getMinesPositions(25, 3));
      console.log('Slots RTP:', (await getSlotsRTP()) + '%');
    }
  };

  console.log('✅ LV666 Game Control helpers loaded. Run LVGC.test() to verify.');
})();
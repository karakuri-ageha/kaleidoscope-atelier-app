"use strict";
        /* ================= 音（合成チリン） ================= */
        var audioCtx = null, masterGain = null, lastNoteAt = 0;
        var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
        function updateMasterVolume() {
          if (masterGain) masterGain.gain.value = state.sound && !titleActive ? 0.14 * state.volume / 100 : 0;
        }
        function ensureAudio() {
          if (!state.sound || state.volume <= 0) return;
          if (audioCtx && audioCtx.state !== "closed") { if (audioCtx.state !== "running") audioCtx.resume().catch(function () {}); return; }
          audioCtx = null; masterGain = null;
          try {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            audioCtx = new AC();
            masterGain = audioCtx.createGain();
            updateMasterVolume();
            masterGain.connect(audioCtx.destination);
            if (audioCtx.state !== "running") audioCtx.resume().catch(function () {});
          } catch (e) { audioCtx = null; masterGain = null; }
        }
        function hexRGB(hex) {
          var m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
          if (!m) return null;
          var v = parseInt(m[1], 16);
          return [v >> 16 & 255, v >> 8 & 255, v & 255];
        }
        function dyeBlend(p1, p2, amt, layer) {
          var a = hexRGB(p1.color), b = hexRGB(p2.color);
          if (!a || !b) return;
          function mix(x, y) { return Math.round(x + (y - x) * amt); }
          function toHex(r, g, bl) { return "#" + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1); }
          var c1 = toHex(mix(a[0], b[0]), mix(a[1], b[1]), mix(a[2], b[2]));
          var c2 = toHex(mix(b[0], a[0]), mix(b[1], a[1]), mix(b[2], a[2]));
          if(fragmentDyeAllowed(p1.shape,layer))p1.color=c1;if(fragmentDyeAllowed(p2.shape,layer))p2.color=c2;
        }
        function chime(noteIdx, strength, palette) {
          if (titleActive || !state.sound || state.volume <= 0 || !audioCtx || audioCtx.state !== "running" || state.paused) return;
          var now = performance.now();
          if (now - lastNoteAt < 50) return;
          lastNoteAt = now;
          var t = audioCtx.currentTime;
          var snd = PALETTE_SOUND[(palette || state.palette).name] || { scale: SCALE, wave: "sine" };
          var shell = SHELLS[state.shell] || SHELLS.brass;
          var osc = audioCtx.createOscillator();
          var g = audioCtx.createGain();
          osc.type = shell.wave || snd.wave;
          osc.frequency.value = snd.scale[noteIdx % snd.scale.length] * shell.freqMul * (Math.random() < 0.25 ? 2 : 1);
          var vol = Math.min(0.5, 0.12 + strength * 0.5) * shell.volMul;
          var decay = shell.decay;
          g.gain.setValueAtTime(vol, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
          osc.connect(g); g.connect(masterGain);
          osc.onended = function () { osc.disconnect(); g.disconnect(); };
          osc.start(t); osc.stop(t + decay + 0.05);
          // 倍音のきらめき
          var osc2 = audioCtx.createOscillator();
          var g2 = audioCtx.createGain();
          osc2.type = "triangle";
          osc2.frequency.value = osc.frequency.value * 3.01;
          g2.gain.setValueAtTime(vol * 0.25, t);
          g2.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.18, decay));
          osc2.connect(g2); g2.connect(masterGain);
          osc2.onended = function () { osc2.disconnect(); g2.disconnect(); };
          osc2.start(t); osc2.stop(t + 0.2);
        }


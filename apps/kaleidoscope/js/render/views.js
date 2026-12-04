"use strict";
        /* ================= 光源・分割表示・内部ビュー・二の筒 ================= */
        var canvas2 = document.getElementById("scope2");
        var ctx2 = canvas2.getContext("2d");
        var viewRot2 = 0;
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(function () { if (typeof frameDirty !== "undefined") frameDirty = true; }).observe(canvas2);
        function applyLight(c, w, h) {
          if (state.light === "day") return;
          c.save();
          if (state.light === "morning") {
            var g1 = c.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
            g1.addColorStop(0, "rgba(255,196,110,0.16)"); g1.addColorStop(1, "rgba(255,150,60,0.05)");
            c.fillStyle = g1; c.fillRect(0, 0, w, h);
          } else if (state.light === "evening") {
            var g2 = c.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
            g2.addColorStop(0, "rgba(255,130,50,0.20)"); g2.addColorStop(1, "rgba(120,30,60,0.12)");
            c.fillStyle = g2; c.fillRect(0, 0, w, h);
          } else if (state.light === "candle") {
            var fl = state.paused ? 0.16 : 0.16 + Math.sin(performance.now() * 0.006) * 0.035 + Math.sin(performance.now() * 0.017) * 0.02;
            var g3 = c.createRadialGradient(w * 0.5, h * 0.48, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
            g3.addColorStop(0, "rgba(255,178,84," + fl.toFixed(3) + ")");
            g3.addColorStop(0.7, "rgba(160,70,20,0.08)");
            g3.addColorStop(1, "rgba(10,4,0,0.30)");
            c.fillStyle = g3; c.fillRect(0, 0, w, h);
          }
          c.restore();
        }
        function splitLayout() {
          var P = {
            TL: [0.26, 0.27, "TL"], TR: [0.74, 0.27, "TR"], TC: [0.5, 0.25, "TC"],
            C: [0.5, 0.54, "C"], BL: [0.26, 0.75, "BL"], BR: [0.74, 0.75, "BR"]
          };
          function item(key, layer) { var q = P[key]; return { x: q[0], y: q[1], layer: layer }; }
          if (state.layerCount === 2) return [item("TL", 0), item("BR", 1)];
          if (state.layerCount === 3) return [item("BL", 0), item("BR", 1), item("TC", 2)];
          if (state.layerCount === 4) return [item("TL", 0), item("TR", 1), item("BL", 2), item("BR", 3), item("C", -1)];
          return [item("TL", 0), item("TR", 1), item("C", 2), item("BL", 3), item("BR", 4)];
        }
        function splitRadius() { return Math.min(W, H) * (state.layerCount >= 4 ? 0.15 : 0.205); }
        function internalGeometry() { return { x: W * 0.30, y: H * 0.52, rad: Math.min(W, H) * 0.44 }; }
        function renderSplit(c) {
          c.fillStyle = "#0a0906"; c.fillRect(0, 0, W, H);
          var items = splitLayout();
          var rad = splitRadius();
          var size = Math.min(W, H);
          items.forEach(function (it) {
            var cx = it.x * W, cy = it.y * H;
            render(c, size, cx, cy, rad, it.layer);
            c.save();
            c.font = "12px sans-serif"; c.textAlign = "center";
            c.fillStyle = "rgba(240,230,200,0.92)";
            var label = it.layer < 0 ? "合成（全層）" : ("第" + (it.layer + 1) + "層");
            c.fillText(label, cx, cy + rad + 22);
            c.restore();
          });
        }
        function renderInternal(c) {
          c.fillStyle = "#171208"; c.fillRect(0, 0, W, H);
          var geo = internalGeometry(), ox = geo.x, oy = geo.y, RR = geo.rad;
          var half = sectorHalf();
          c.save();
          c.font = "13px sans-serif"; c.fillStyle = "rgba(240,230,200,0.95)"; c.textAlign = "left";
          c.fillText("筒の断面 — 扇形セルと鏡映し", 18, 30);
          // 鏡映しの広がり（淡いゴースト）：セル本体と同じ半径 RR で描く
          var segN2 = primarySegments();
          var seg = Math.PI * 2 / segN2;
          var steps = segN2; // 高密度でも360度の反復を省略しない
          c.translate(ox, oy);
          var keepGR = R; R = RR;
          try {
            for (var k = 1; k < steps; k++) {
              c.save();
              try { c.rotate(k * seg); if (segN2 % 2 === 0 && k % 2 === 1) c.scale(1, -1); drawPieces(c, pieces, 0.13); }
              finally { c.restore(); }
            }
          } finally { R = keepGR; }
          c.globalAlpha = 1;
          // 扇形セル本体
          c.beginPath(); c.moveTo(0, 0);
          c.arc(0, 0, RR, -half, half); c.closePath();
          c.fillStyle = state.palette.bg; c.fill();
          c.save(); c.clip();
          var keepR = R; R = RR;
          try {
            for (var li = state.layerCount - 1; li >= 0; li--) {
              c.save(); try { var list=layerList(li),alpha=li===0?1:.75;drawPieces(c,list,alpha);expPaintSector(c,expMakeOverlay(list,RR,segN2),RR,alpha); } finally { c.restore(); }
            }
          } finally { R = keepR; }
          c.restore();
          // 鏡の面
          drawOpticMirror(c,segN2,RR,0);
          c.strokeStyle = "#e3bc63"; c.lineWidth = 3;
          [-half, half].forEach(function (a) {
            c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * RR, Math.sin(a) * RR); c.stroke();
          });
          c.beginPath(); c.arc(0, 0, RR, -half, half); c.strokeStyle = "rgba(227,188,99,0.5)"; c.lineWidth = 1.5; c.stroke();
          c.font = "12px sans-serif"; c.fillStyle = "#e3bc63";
          c.fillText("鏡", Math.cos(half) * RR * 0.72, Math.sin(half) * RR * 0.72 - 8);
          c.fillText("鏡", Math.cos(-half) * RR * 0.72, Math.sin(-half) * RR * 0.72 + 16);
          c.fillStyle = "rgba(240,230,200,0.9)";
          c.fillText("扇形セル（実物）", RR * 0.34, -RR * 0.16);
          c.restore();
          // 層構成の凡例
          c.save();
          c.font = "12px sans-serif"; c.textAlign = "left";
          var lx = Math.max(18, W - 218), ly = 58;
          c.fillStyle = "rgba(240,230,200,0.95)";
          c.fillText("層構成（" + state.layerCount + "層・" + (splitActive() ? "分割表示" : "重ね表示") + "）", lx, ly);
          var names = ["第1層（表）", "第2層", "第3層", "第4層", "第5層（裏）"];
          for (var i = 0; i < state.layerCount; i++) {
            var dir = LAYER_VIEW[i] >= 0 ? "正転" : "逆転";
            c.fillStyle = "rgba(240,230,200,0.82)";
            c.fillText(names[i] + "：" + dir + "・速さ " + Math.abs(LAYER_VIEW[i] / 0.22).toFixed(1) + "倍・" + layerList(i).length + "個", lx, ly + 20 + i * 18);
          }
          c.fillStyle = "rgba(240,230,200,0.65)";
          c.fillText("光源：" + LIGHT_NAMES[state.light], lx, ly + 26 + state.layerCount * 18);
          c.fillText("角度：" + primarySegments() + "分割", lx, ly + 44 + state.layerCount * 18);
          c.restore();
        }
        function renderSecond(dt) {
          var rect = canvas2.getBoundingClientRect();
          if (rect.width < 10 || rect.height < 10) return;
          var w2 = rect.width, h2 = rect.height, d2 = renderDensity(w2, h2);
          var pw = pixelSize(w2, d2), ph = pixelSize(h2, d2);
          if (canvas2.width !== pw) canvas2.width = pw;
          if (canvas2.height !== ph) canvas2.height = ph;
          ctx2.setTransform(pw / w2, 0, 0, ph / h2, 0, 0);
          ctx2.clearRect(0, 0, w2, h2);
          if (!state.paused) viewRot2 -= state.speed * 0.2 * dt;
          var keepPieces = pieces, keepSeg = state.segments, keepPal = state.palette, keepLC = state.layerCount, keepVR = state.viewRot, keepMirror = state.mirror;
          pieces = pieces2; state.segments = state.segments2; state.palette = state.palette2; state.layerCount = 1; state.viewRot = viewRot2; state.mirror = "two";
          try { render(ctx2, Math.min(w2, h2), w2 / 2, h2 / 2, Math.min(w2, h2) * 0.44, -1); }
          finally { pieces = keepPieces; state.segments = keepSeg; state.palette = keepPal; state.layerCount = keepLC; state.viewRot = keepVR; state.mirror = keepMirror; }
          applyLight(ctx2, w2, h2);
          postOpticalBloom(ctx2,w2,h2);
        }
        var lastT = performance.now(), frameFailed = false, frameDirty = true;
        function drawScene(dt) {
          if (W <= 0 || H <= 0) return false;
          expEpoch++;
          ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
          ctx.clearRect(0, 0, W, H);
          if (state.internal) {
            renderInternal(ctx);
          } else if (splitActive()) {
            renderSplit(ctx);
            applyLight(ctx, W, H);
          } else if (!tuneEnabled() && (state.mirror === "three" || state.mirror === "four")) {
            renderTiles(ctx, CX, CY, W / 2, H / 2);
            applyLight(ctx, W, H);
          } else {
            render(ctx, Math.min(W, H), CX, CY, R);
            applyLight(ctx, W, H);
          }
          postOpticalBloom(ctx,W,H);
          if (state.compare && !splitActive() && !state.internal) renderSecond(dt);
          if(expRetry||gpuRetry){expRetry=false;gpuRetry=false;return drawScene(0);} // 実験失敗フレームを通常描画へ置き換える。
          frameDirty = false;
          return true;
        }
        function frame(now) {
          var dt = Math.min(0.033, Math.max(0, (now - lastT) / 1000));
          lastT = now;
          if (document.hidden || workspaceStorageFrozen() || W <= 0 || H <= 0) { opticTrackFPS(now,false); expTrackFrame(now,false); requestAnimationFrame(frame); return; }
          if (titleActive) { opticTrackFPS(now,false); expTrackFrame(now,false); if (titlePage !== "glossary" || frameDirty) renderTitlePreview(titlePage === "glossary" ? 0 : dt); requestAnimationFrame(frame); return; }
          if (frameFailed || (state.paused && !frameDirty)) { opticTrackFPS(now,false); expTrackFrame(now,false); requestAnimationFrame(frame); return; }
          try {
            // 解像度変更で消去されたキャンバスを、このフレーム内で描き直す。
            opticTrackFPS(now,!state.paused); expTrackFrame(now,!state.paused);
            if (!state.paused) step(dt);
            drawScene(dt);
          } catch (e) {
            frameFailed = true;
            state.paused = true;
            if (typeof pauseBtn !== "undefined") {
              pauseBtn.setAttribute("aria-pressed", "true");
              pauseBtn.textContent = "動かす";
            }
            tileCanvas = null;
            canvas.width = canvas.width; canvas2.width = canvas2.width; resize();
            statusLine.textContent = "描画を一時停止しました。設定を変更して再開してください。";
            statusLine.hidden = false;
            console.error("Kaleidoscope rendering stopped", e);
          }
          requestAnimationFrame(frame);
        }


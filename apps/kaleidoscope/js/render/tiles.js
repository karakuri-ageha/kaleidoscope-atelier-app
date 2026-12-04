"use strict";
        /* ================= 全面タイル（三枚鏡・四枚鏡） ================= */
        var tileCanvas = null;
        // 各層の回転を扇のクリップ外で適用し、回転中の欠片が鏡の外へ消えないようにする。
        function drawSectorLayers(c, segs, rad, only, clipRad) {
          var first = only >= 0 ? only : state.layerCount - 1;
          var last = only >= 0 ? only : 0;
          var seg = Math.PI * 2 / segs, keepR = R;
          R = rad;
          try {
            for (var li = first; li >= last; li--) {
              c.save();
              try {
                c.rotate(layerDrawAngle(li));
                var expList=layerList(li),expAlpha=only>=0||li===0?1:.62,expOverlay=expMakeOverlay(expList,rad,segs);
                if(gpuDrawSector(c,expList,expOverlay,rad,clipRad,segs,expAlpha))continue;
                for (var i = 0; i < segs; i++) {
                  c.save();
                  try {
                    c.rotate(i * seg);
                    if (segs % 2 === 0 && i % 2 === 1) c.scale(1, -1);
                    c.beginPath(); c.moveTo(0, 0);
                    c.arc(0, 0, clipRad, -seg / 2, seg / 2); c.closePath(); c.clip();
                    drawPieces(c, expList, expAlpha);
                    expPaintSector(c,expOverlay,rad,expAlpha);
                  } finally { c.restore(); }
                }
              } finally { c.restore(); }
            }
          } finally { R = keepR; }
        }
        function drawOpticMirror(c,segs,rad,angle){
          var tier=opticEffectTier("mirror"),strength=opticalAmount("mirror");
          if(!tier||strength<=0)return;
          c.save();c.rotate(angle);
          c.strokeStyle="rgba(231,244,255,"+(strength*.42).toFixed(3)+")";
          c.lineWidth=tier>=3?2:1.45;
          for(var i=0;i<segs;i++){
            var theta=(i+.5)*Math.PI*2/segs;
            c.beginPath();c.moveTo(Math.cos(theta)*rad*.20,Math.sin(theta)*rad*.20);
            c.lineTo(Math.cos(theta)*rad*.98,Math.sin(theta)*rad*.98);c.stroke();
          }
          c.restore();
        }
        function buildTile(segs, rad) {
          var S = Math.ceil(rad * 2);
          var tile = tileCanvas || (tileCanvas = document.createElement("canvas"));
          var pixels = pixelSize(S, renderDensity(S, S));
          if (tile.width !== pixels) tile.width = pixels;
          if (tile.height !== pixels) tile.height = pixels;
          var t = tile.getContext("2d");
          t.setTransform(pixels / S, 0, 0, pixels / S, 0, 0);
          var bgGrad = t.createRadialGradient(S / 2, S / 2, rad * 0.05, S / 2, S / 2, rad);
          bgGrad.addColorStop(0, state.palette.bg);
          bgGrad.addColorStop(1, "#000000");
          t.fillStyle = bgGrad;
          t.fillRect(0, 0, S, S);
          t.save();
          t.translate(S / 2, S / 2);
          drawSectorLayers(t, segs, rad * 1.42, -1, rad * 1.45);
          drawOpticMirror(t,segs,rad*1.42,layerDrawAngle(0));
          t.restore();
          return tile;
        }
        function tileGeometry(cx, cy, halfW, halfH) {
          var size = Math.ceil(Math.max(150, Math.min(halfW, halfH) * 0.92));
          return { size: size, x: cx - halfW - size, y: cy - halfH - size, rad: size / 2 * 1.42 };
        }
        function renderTiles(c, cx, cy, halfW, halfH) {
          var segs = state.mirror === "three" ? 6 : 4;
          var geo = tileGeometry(cx, cy, halfW, halfH), S = geo.size;
          var tile = buildTile(segs, S / 2);
          c.save();
          c.beginPath();
          c.rect(cx - halfW, cy - halfH, halfW * 2, halfH * 2);
          c.clip();
          c.fillStyle = "#050403";
          c.fillRect(cx - halfW, cy - halfH, halfW * 2, halfH * 2);
          var startX = geo.x, startY = geo.y;
          var rows = Math.ceil((halfH * 2 + S * 2) / S), cols = Math.ceil((halfW * 2 + S * 2) / S);
          for (var ry = 0; ry < rows; ry++) {
            for (var rx = 0; rx < cols; rx++) {
              c.save();
              c.translate(startX + rx * S + S / 2, startY + ry * S + S / 2);
              if (rx % 2 === 1) c.scale(-1, 1);
              if (ry % 2 === 1) c.scale(1, -1);
              c.drawImage(tile, -S / 2, -S / 2, S, S);
              c.restore();
            }
          }
          var shade = c.createRadialGradient(cx, cy, Math.min(halfW, halfH) * 0.4, cx, cy, Math.max(halfW, halfH));
          shade.addColorStop(0, "rgba(0,0,0,0)");
          shade.addColorStop(1, "rgba(0,0,0,0.42)");
          c.fillStyle = shade;
          c.fillRect(cx - halfW, cy - halfH, halfW * 2, halfH * 2);
          c.restore();
        }

        function render(c, size, cx, cy, rad, only) {
          // 地の色
          var bgGrad = c.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
          bgGrad.addColorStop(0, state.palette.bg);
          bgGrad.addColorStop(1, "#000000");
          c.fillStyle = bgGrad;
          c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);

          c.save();
          c.beginPath();
          c.arc(cx, cy, rad, 0, Math.PI * 2);
          c.clip();
          c.translate(cx, cy);
          var segN = primarySegments();
          var seg = Math.PI * 2 / segN;
          drawSectorLayers(c, segN, rad, only === undefined ? -1 : only, rad * 1.02);
          c.restore();

          // 鏡の継ぎ目と奥行き
          c.save();
          c.translate(cx, cy);
          c.rotate(layerDrawAngle(only>=0?only:0));
          c.strokeStyle = "rgba(255,255,255,0.05)";
          c.lineWidth = 1;
          for (var j = 0; j < segN; j++) {
            c.save();
            c.rotate(j * seg + seg / 2);
            c.beginPath(); c.moveTo(0, 0); c.lineTo(rad, 0); c.stroke();
            c.restore();
          }
          c.restore();

          
          c.save();c.translate(cx,cy);drawOpticMirror(c,segN,rad,layerDrawAngle(only>=0?only:0));c.restore();
          var shade = c.createRadialGradient(cx, cy, rad * 0.55, cx, cy, rad);
          shade.addColorStop(0, "rgba(0,0,0,0)");
          shade.addColorStop(0.85, "rgba(0,0,0,0.12)");
          shade.addColorStop(1, "rgba(0,0,0,0.5)");
          c.fillStyle = shade;
          c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.fill();

          // ガラスの反射
          var glare = c.createRadialGradient(cx - rad * 0.35, cy - rad * 0.45, rad * 0.05, cx - rad * 0.35, cy - rad * 0.45, rad * 0.9);
          glare.addColorStop(0, "rgba(255,255,255,0.13)");
          glare.addColorStop(0.5, "rgba(255,255,255,0.02)");
          glare.addColorStop(1, "rgba(255,255,255,0)");
          c.fillStyle = glare;
          c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.fill();

          // 筒の枠（外装で色が変わる）
          var shellDef = SHELLS[state.shell] || SHELLS.brass;
          c.beginPath(); c.arc(cx, cy, rad + size * 0.012, 0, Math.PI * 2);
          c.strokeStyle = shellDef.outer;
          c.lineWidth = size * 0.02;
          c.stroke();
          c.beginPath(); c.arc(cx, cy, rad + size * 0.026, 0, Math.PI * 2);
          c.strokeStyle = shellDef.inner;
          c.lineWidth = size * 0.006;
          c.stroke();
          // 中心の留め金
          c.beginPath(); c.arc(cx, cy, size * 0.012, 0, Math.PI * 2);
          c.fillStyle = shellDef.pin;
          c.fill();
          c.beginPath(); c.arc(cx, cy, size * 0.006, 0, Math.PI * 2);
          c.fillStyle = "#5e4712";
          c.fill();
        }



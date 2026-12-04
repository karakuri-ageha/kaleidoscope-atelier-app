"use strict";
        /* ================= 物理 ================= */
        // 欠片を扇形セルの内側へ保つ。はみ出たら角度を鏡折りで畳み、
        // 接線速度を反転させて戻す（中心近くでも破綻しない周期フォールド）。
        function reflectIntoSector(p, rest, segs, palette) {
          var d = Math.sqrt(p.x * p.x + p.y * p.y);
          if (d < 0.0001) { p.x = d; p.y = 0; return; } // 中心近傍でも扇形の中心線に収める。
          var half = sectorHalf(segs);
          var maxD = 1 - p.r;
          if (d > maxD) { p.x *= maxD / d; p.y *= maxD / d; d = maxD; }
          var phi = Math.atan2(p.y, p.x);
          var m = Math.min(half * 0.92, Math.asin(Math.min(1, p.r / Math.max(d, p.r))));
          var lo = -half + m, hi = half - m;
          if (phi >= lo && phi <= hi) return;
          var w = hi - lo;
          var twoW = 2 * w;
          var t = (((phi - lo) % twoW) + twoW) % twoW;
          var mirrored = false;
          if (t > w) { t = twoW - t; mirrored = true; }
          var nphi = lo + t;
          var erx = Math.cos(phi), ery = Math.sin(phi);
          var vr = p.vx * erx + p.vy * ery;
          var vt = -p.vx * ery + p.vy * erx;
          if (mirrored) {
            if (Math.abs(vt) > 0.35) chime(p.note, Math.abs(vt), palette);
            p.vr += (Math.random() - 0.5) * Math.abs(vt) * 2;
            vt = -vt * rest;
          }
          var nerx = Math.cos(nphi), nery = Math.sin(nphi);
          p.vx = vr * nerx - vt * nery;
          p.vy = vr * nery + vt * nerx;
          p.x = Math.cos(nphi) * d;
          p.y = Math.sin(nphi) * d;
        }

        function stepLayer(list, gAngle, dampBase, gStr, rest, segs, palette, layer) {
          var gx = Math.cos(gAngle) * gStr;
          var gy = Math.sin(gAngle) * gStr;
          var damp = Math.pow(dampBase, dt60);
          for (var i = 0; i < list.length; i++) {
            var p = list[i];
            p.vx = p.vx * damp + gx * dt60;
            p.vy = p.vy * damp + gy * dt60;
            p.x += p.vx * dt60;
            p.y += p.vy * dt60;
            p.rot += p.vr * dt60;
            var d = Math.sqrt(p.x * p.x + p.y * p.y);
            var maxD = 1 - p.r;
            if (d > maxD && d > 0.0001) {
              var nx = p.x / d, ny = p.y / d;
              p.x = nx * maxD; p.y = ny * maxD;
              var vn = p.vx * nx + p.vy * ny;
              if (vn > 0) {
                p.vx -= (1 + rest) * vn * nx;
                p.vy -= (1 + rest) * vn * ny;
                if (vn > 0.35) chime(p.note, vn, palette);
                p.vr += (Math.random() - 0.5) * vn * 2;
              }
            }
            reflectIntoSector(p, rest, segs, palette);
          }
          for (var a = 0; a < list.length; a++) {
            for (var b = a + 1; b < list.length; b++) {
              var p1 = list[a], p2 = list[b];
              var dx = p2.x - p1.x, dy = p2.y - p1.y;
              var rr = p1.r + p2.r;
              var d2 = dx * dx + dy * dy;
              if (d2 < rr * rr && d2 > 0.000001) {
                var dist = Math.sqrt(d2);
                var ux = dx / dist, uy = dy / dist;
                var overlap = (rr - dist) / 2;
                p1.x -= ux * overlap; p1.y -= uy * overlap;
                p2.x += ux * overlap; p2.y += uy * overlap;
                var rvx = p2.vx - p1.vx, rvy = p2.vy - p1.vy;
                var rel = rvx * ux + rvy * uy;
                if (rel < 0) {
                  var imp = -rel * 0.72;
                  p1.vx -= imp * ux; p1.vy -= imp * uy;
                  p2.vx += imp * ux; p2.vy += imp * uy;
                  if (-rel > 0.3) { chime(Math.random() < 0.5 ? p1.note : p2.note, -rel, palette); dyeBlend(p1, p2, 0.045,layer); }
                }
              }
            }
          }
          for (var f = 0; f < list.length; f++) reflectIntoSector(list[f], 0.8, segs, palette);
          if (state.object === "drum" && state.speed > 0) {
            // ドラム式：欠片は側面の帯に貼り付き、筒と一緒に回る
            var da = dt60 * state.speed * 1.25;
            var ca = Math.cos(da), sa = Math.sin(da);
            for (var di = 0; di < list.length; di++) {
              var dp = list[di];
              var rx = dp.x * ca - dp.y * sa, ry = dp.x * sa + dp.y * ca;
              dp.x = rx; dp.y = ry;
              var dd = Math.sqrt(dp.x * dp.x + dp.y * dp.y);
              if (dd < 0.48 && dd > 0.0001) { dp.x *= 0.48 / dd; dp.y *= 0.48 / dd; }
              reflectIntoSector(dp, rest, segs, palette);
            }
          }
        }

        var dt60 = 0.016;
        function stepTune(dt,flowMul,spin,dampBase,gStr,rest){
          var i=tuneCurrent();if(!tuneMovable(i))return;
          var gravKeys=["gravAngle","gravAngle2","grav3","grav4","grav5"];
          if(state.object==="wand"){
            state.wandTime+=dt;
            state[gravKeys[i]]=(state.wandFlipSign<0?-Math.PI/2:Math.PI/2)+Math.sin(state.wandTime*.45+[0,1.2,2.1,3,3.9][i])*.85;
          }else state[gravKeys[i]]+=spin*LAYER_GRAV[i]*dt;
          if(!state.parlor)state.tune.angles[i]+=(state.speed*Math.abs(LAYER_VIEW[i])+state.spinBoost*.4)*dt*flowMul*Math.sign(LAYER_VIEW[i]);
          stepLayer(layerList(i),layerGrav(i),dampBase,gStr,rest,undefined,undefined,i);
          if(typeof titleActive==="undefined"||!titleActive)syncTuneAngle();
        }
        function step(dt) {
          dt60 = dt;
          var oil = state.mode === "oil";
          var visc = state.viscosity;
          // オイル式では全体がゆっくりになり、粘度が高いほど重く漂う
          var flowMul = oil ? (1 - visc * 0.78) : 1;
          var spin = (state.speed > 0 ? 0.12 + state.speed * 1.1 : 0) * (1 + state.spinBoost * 2.2) * flowMul;
          state.spinBoost = Math.max(0, state.spinBoost - dt * 0.55);
          if(tuneEnabled()){stepTune(dt,flowMul,spin,oil?.35*(1-visc*.75):.35,oil?.85*(1-visc*.55):.85,oil?.18:.55);return;}
          if (state.object === "wand") {
            // ワンド式：重力は全層そろって上下に揺れる（ひっくり返すと向きが反転する）
            state.wandTime += dt;
            var wBase = state.wandFlipSign < 0 ? -Math.PI / 2 : Math.PI / 2;
            var wPh = [0, 1.2, 2.1, 3.0, 3.9];
            var wG = [];
            for (var wi = 0; wi < 5; wi++) wG.push(wBase + Math.sin(state.wandTime * 0.45 + wPh[wi]) * 0.85);
            state.gravAngle = wG[0]; state.gravAngle2 = wG[1];
            state.grav3 = wG[2]; state.grav4 = wG[3]; state.grav5 = wG[4];
          } else {
            state.gravAngle += spin * dt;
            state.gravAngle2 -= spin * 0.85 * dt;   // 裏の層は逆向き
          }
          if (!state.parlor) {
            // 台座付きでは筒が固定され、セルの回転だけが進む（層ごとに向きと速さが違う）
            for (var li = 0; li < state.layerCount; li++) {
              var adv = (state.speed * Math.abs(LAYER_VIEW[li]) + state.spinBoost * 0.4) * dt * flowMul * Math.sign(LAYER_VIEW[li]);
              if (li === 0) state.viewRot += adv;
              else if (li === 1) state.backRot += adv;
              else if (li === 2) state.midRot += adv;
              else if (li === 3) state.rot4 += adv;
              else state.rot5 += adv;
            }
          }
          if (state.object !== "wand") {
            state.grav3 += spin * LAYER_GRAV[2] * dt;
            state.grav4 += spin * LAYER_GRAV[3] * dt;
            state.grav5 += spin * LAYER_GRAV[4] * dt;
          }
          var dampBase = oil ? 0.35 * (1 - visc * 0.75) : 0.35; // 粘度が高いほど減衰が強い
          var gStr = oil ? 0.85 * (1 - visc * 0.55) : 0.85;
          var rest = oil ? 0.18 : 0.55;
          for (var si = 0; si < state.layerCount; si++) {
            stepLayer(layerList(si), layerGrav(si), dampBase, gStr, rest,undefined,undefined,si);
          }
          // 二の筒（見比べ用）の物理：二の筒自身の分割数で計算する
          if (state.compare && !splitActive() && !state.internal) stepLayer(pieces2, state.gravAngle + 1.1, dampBase, gStr, rest, state.segments2, state.palette2);
        }


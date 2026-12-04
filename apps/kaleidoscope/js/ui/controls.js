"use strict";
        /* ================= 操作 ================= */
        var statusLine = document.getElementById("statusLine");
        function refreshStatus() {
          document.getElementById("mirrorVal").textContent = MIRROR_NAMES[state.mirror];
          document.getElementById("objectVal").textContent = OBJECT_NAMES[state.object];
          if (typeof frameFailed === "undefined" || !frameFailed) { statusLine.textContent = ""; statusLine.hidden = true; }
          document.getElementById("segVal").textContent = (state.segments + "分割");
          document.getElementById("angleVal").textContent = state.segments + " 分割";
          var fixedMirror = state.mirror === "three" || state.mirror === "four";
          var angEl = document.getElementById("angle");
          angEl.disabled = fixedMirror;
          document.getElementById("denseWarning").hidden=fixedMirror||state.segments<=24;
          if (parseFloat(angEl.value) !== state.segments) angEl.value = String(state.segments);
          document.querySelectorAll("[data-seg]").forEach(function (b) { b.disabled = fixedMirror; });
          if (fixedMirror) {
            document.getElementById("segVal").textContent = primarySegments() + "分割（固定）";
            document.getElementById("angleVal").textContent = primarySegments() + " 分割（固定）";
          }
          if (typeof cellSignature !== "undefined") syncCellSelection();
          if (typeof frameDirty !== "undefined") frameDirty = true;
          if (typeof saveDirty !== "undefined") markStorageDirty();
          document.getElementById("shellVal").textContent = SHELLS[state.shell] ? SHELLS[state.shell].name : "真鍮";
          if(typeof queueSettingsUpdate==="function")queueSettingsUpdate();
        }

        document.querySelectorAll("[data-seg]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            if(tuneGuard())return;
            if(state.mirror==="three"||state.mirror==="four")return;
            state.segments = Math.max(3,Math.min(48,parseInt(btn.getAttribute("data-seg"),10)));
            document.querySelectorAll("[data-seg]").forEach(function (b) {
              b.setAttribute("aria-pressed", b === btn ? "true" : "false");
            });
            [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function (list) { list.forEach(function (p) { foldPieceIntoSector(p); }); });
            refreshStatus();
            poke();
          });
        });

        var angleInput = document.getElementById("angle");
        angleInput.addEventListener("input", function () {
          if(tuneGuard()){angleInput.value=String(state.segments);return;}
          if(state.mirror==="three"||state.mirror==="four"){refreshStatus();return;}
          var n=Number(angleInput.value);if(!Number.isFinite(n)){refreshStatus();return;}
          state.segments = Math.max(3,Math.min(48,Math.round(n)));
          document.querySelectorAll("[data-seg]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(parseFloat(b.getAttribute("data-seg")) === state.segments));
          });
          [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function (list) { list.forEach(function (p) { foldPieceIntoSector(p); }); });
          refreshStatus();
          poke();
        });

        var speedInput = document.getElementById("speed");
        var speedVal = document.getElementById("speedVal");
        function applySpeed() {
          var v = parseInt(speedInput.value, 10);
          state.speed = v / 100;
          for (var i = 0; i < SPEED_WORDS.length; i++) {
            if (v < SPEED_WORDS[i][0]) { speedVal.textContent = SPEED_WORDS[i][1]; break; }
          }
        }
        speedInput.addEventListener("input", function () { applySpeed(); poke(); });

        var countInput = document.getElementById("count");
        var countVal = document.getElementById("countVal");
        countInput.addEventListener("input", function () {
          if(tuneGuard()){countInput.value=String(pieces.length);return;}
          var n = parseInt(countInput.value, 10);
          countVal.textContent = n + " 個";
          setCount(n);
          poke();
        });

        document.querySelectorAll("[data-shape]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            if(tuneGuard())return;
            var s = btn.getAttribute("data-shape");
            var on = btn.getAttribute("aria-pressed") === "true";
            if (on && activeShapes().length <= 1) return; // 最低ひとつは残す
            state.shapesOn[s] = !on;
            btn.setAttribute("aria-pressed", String(!on));
            // 有効化した形は各層に確実に追加、無効化した形は全て置き換える。
            [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function(list,layer){
              function replace(i,shape){var prior=list[i],np=makePiece(false,shape,layer);np.x=prior.x;np.y=prior.y;np.r=prior.r;list[i]=np;}
              if(on){for(var i=0;i<list.length;i++)if(list[i].shape===s)replace(i);}
              else{var n=Math.max(1,Math.floor(list.length*.3)),indices=list.map(function(_,i){return i;});for(var j=0;j<n&&indices.length;j++){var k=Math.floor(Math.random()*indices.length);replace(indices.splice(k,1)[0],s);}}
            });
            poke();
          });
        });

        /* パレット */
        var palWrap = document.getElementById("palettes");
        PALETTES.forEach(function (pal, idx) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "palette";
          b.setAttribute("aria-pressed", idx === 0 ? "true" : "false");
          var dots = pal.colors.slice(0, 5).map(function (col) {
            return '<i style="background:' + col + '"></i>';
          }).join("");
          b.innerHTML = '<span class="dots">' + dots + '</span><span class="pname">' + pal.name + '</span>';
          b.addEventListener("click", function () {
            if(tuneGuard())return;
            state.palette = pal;
            state.seasonName = null;
            palWrap.querySelectorAll(".palette").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
            b.setAttribute("aria-pressed", "true");
            seasonWrap.querySelectorAll(".palette").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
            recolorFragments(null,"all");
            refreshStatus();
            poke();
          });
          palWrap.appendChild(b);
        });

        /* 季節の欠片パック */
        var seasonWrap = document.getElementById("seasons");
        function syncShapeChips() {
          document.querySelectorAll("[data-shape]").forEach(function (btn) {
            btn.setAttribute("aria-pressed", String(!!state.shapesOn[btn.getAttribute("data-shape")]));
          });
          if(typeof refreshShapeBrowser==="function")refreshShapeBrowser();
        }
        SEASONS.forEach(function (season) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "palette";
          b.setAttribute("aria-pressed", "false");
          var dots = season.colors.slice(0, 5).map(function (col) {
            return '<i style="background:' + col + '"></i>';
          }).join("");
          b.innerHTML = '<span class="dots">' + dots + '</span><span class="pname">' + season.name + '</span>';
          b.addEventListener("click", function () {
            if(tuneGuard())return;
            state.palette = { name: season.name, bg: season.bg, colors: season.colors };
            state.seasonName = season.name;
            seasonWrap.querySelectorAll(".palette").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
            b.setAttribute("aria-pressed", "true");
            palWrap.querySelectorAll(".palette").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
            SHAPES.forEach(function (s) { state.shapesOn[s] = season.shapes.indexOf(s) >= 0; });
            syncShapeChips();
            // 欠片を作り直して季節の色と形に
            var n = pieces.length;
            pieces = []; piecesBack = []; piecesMid = []; pieces4 = []; pieces5 = [];
            setCount(n);
            refreshStatus();
            poke();
          });
          seasonWrap.appendChild(b);
        });

        /* 質感チップ */
        document.querySelectorAll("[data-mat]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            if(tuneGuard())return;
            var m = btn.getAttribute("data-mat");
            state.materials[m] = !state.materials[m];
            if(MATS.indexOf(m)>=4&&!state.materials[m])delete state.materials[m];
            btn.setAttribute("aria-pressed", String(!!state.materials[m]));
            // 既存の欠片の質感も全層で配り直す
            [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function (list,i) {
              list.forEach(function (p) { if(!materialRule(p.shape,i))p.mat=pickMaterial(p.shape,i); });
            });
            if(typeof materialSelection==="function")materialSelection();
            poke();
          });
        });

        /* 筒の外装 */
        document.querySelectorAll("[data-shell]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            state.shell = btn.getAttribute("data-shell");
            document.querySelectorAll("[data-shell]").forEach(function (x) {
              x.setAttribute("aria-pressed", x === btn ? "true" : "false");
            });
            refreshStatus();
            ensureAudio(); chime(2, 0.5);
            poke();
          });
        });

        /* 鏡システム切替 */
        document.querySelectorAll("[data-mirror]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            if(tuneGuard())return;
            state.mirror = btn.getAttribute("data-mirror");
            [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function (list) { list.forEach(function (p) { foldPieceIntoSector(p); }); });
            document.querySelectorAll("[data-mirror]").forEach(function (x) {
              x.setAttribute("aria-pressed", x === btn ? "true" : "false");
            });
            refreshStatus();
            ensureAudio(); chime(3, 0.4);
            poke();
          });
        });

        /* オブジェクト切替 */
        var wandTools = document.getElementById("wandTools");
        function setObject(obj) {
          state.object = obj;
          document.querySelectorAll("[data-object]").forEach(function (x) {
            x.setAttribute("aria-pressed", String(x.getAttribute("data-object") === obj));
          });
          wandTools.style.display = obj === "wand" ? "block" : "none";
          setMode(obj === "wand" ? "oil" : state.mode);
          refreshStatus();
        }
        document.querySelectorAll("[data-object]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            if(tuneGuard())return;
            setObject(btn.getAttribute("data-object"));
            ensureAudio(); chime(2, 0.4);
            poke();
          });
        });
        document.getElementById("wandFlip").addEventListener("click", function () {
          if(tuneGuard())return;
          // 反転は全層の重力の向きそのものを入れ替える（次の計算で上書きされない）
          state.wandFlipSign = -(state.wandFlipSign || 1);
          state.spinBoost = Math.min(1, state.spinBoost + 0.5);
          allActivePieces().forEach(function (p) {
            p.vy += state.wandFlipSign * (0.4 + Math.random() * 0.5);
            p.vx += (Math.random() - 0.5) * 0.6;
            p.vr += (Math.random() - 0.5) * 3;
          });
          ensureAudio(); chime(1, 0.5); setTimeout(function () { chime(3, 0.4); }, 120);
          poke();
        });

        /* 台座付きパーラースコープ */
        var parlorOff = document.getElementById("parlorOff");
        var parlorOn = document.getElementById("parlorOn");
        function setParlor(on) {
          state.parlor = on;
          parlorOff.setAttribute("aria-pressed", String(!on));
          parlorOn.setAttribute("aria-pressed", String(on));
          refreshStatus();
        }
        parlorOff.addEventListener("click", function () { setParlor(false); poke(); });
        parlorOn.addEventListener("click", function () { setParlor(true); ensureAudio(); chime(2, 0.3); poke(); });

        /* セル交換プリセット */
        var cellsWrap = document.getElementById("cells"), cellSignature = null;
        function cellSettings() {
          return JSON.stringify([state.palette.name, activeShapes(), state.materials, state.speed, state.viscosity, state.mode, state.layerCount, pieces.length, state.segments, state.mirror, state.object, state.shell, state.parlor, state.disp, state.light, state.internal, state.compare]);
        }
        function clearCellSelection() {
          cellSignature = null;
          cellsWrap.querySelectorAll(".palette").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        }
        function syncCellSelection() { if (cellSignature !== null && cellSignature !== cellSettings()) clearCellSelection(); }
        CELLS.forEach(function (cell) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "palette";
          b.setAttribute("aria-pressed", "false");
          var palDef = findPaletteByName(cell.pal);
          var dots = (palDef ? palDef.colors : []).slice(0, 5).map(function (col) {
            return '<i style="background:' + col + '"></i>';
          }).join("");
          b.innerHTML = '<span class="dots">' + dots + '</span><span class="pname">' + cell.name + '</span>';
          b.addEventListener("click", function () {
            if(tuneGuard())return;
            applyCell(cell);
            cellSignature = cellSettings();
            cellsWrap.querySelectorAll(".palette").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
            b.setAttribute("aria-pressed", "true");
            ensureAudio(); chime(4, 0.45);
            poke();
          });
          cellsWrap.appendChild(b);
        });
        function applyCell(cell) {
          var pal = findPaletteByName(cell.pal);
          if (pal) {
            state.palette = pal;
            state.seasonName = SEASONS.some(function (s) { return s.name === pal.name; }) ? pal.name : null;
            palWrap.querySelectorAll(".palette").forEach(function (x) {
              x.setAttribute("aria-pressed", String(!!(x.querySelector(".pname") && x.querySelector(".pname").textContent === pal.name)));
            });
            seasonWrap.querySelectorAll(".palette").forEach(function (x) {
              x.setAttribute("aria-pressed", String(!!(x.querySelector(".pname") && x.querySelector(".pname").textContent === pal.name)));
            });
          }
          SHAPES.forEach(function (s) { state.shapesOn[s] = cell.shapes.indexOf(s) >= 0; });
          syncShapeChips();
          state.materials=materialFlags(cell.mats);state.materialDesign=emptyMaterialDesign();state.sizeDesign=emptySizeDesign();if(typeof materialSelection==="function")materialSelection();if(typeof sizeSelection==="function")sizeSelection();
          document.querySelectorAll("[data-mat]").forEach(function (btn) {
            btn.setAttribute("aria-pressed", String(!!state.materials[btn.getAttribute("data-mat")]));
          });
          speedInput.value = String(cell.speed);
          applySpeed();
          viscInput.value = String(cell.visc);
          applyVisc();
          setMode(cell.mode);
          setDoubleWheel(!!cell.dbl);
          countInput.value = String(cell.count);
          countVal.textContent = cell.count + " 個";
          pieces = []; piecesBack = []; piecesMid = []; pieces4 = []; pieces5 = [];
          setCount(cell.count);
          refreshStatus();
        }

        /* ホイールの層（1〜5層）と表示方式 */
        var dispVal = document.getElementById("dispVal");
        // 幅の狭いモバイルレイアウト、およびスマホ横持ちにも対応する。
        var mobileLayerQuery = window.matchMedia && window.matchMedia("(max-width: 760px), (max-height: 600px) and (hover: none) and (pointer: coarse)");
        var requestedLayerCount = state.layerCount;
        function maxLayerCount() { return mobileLayerQuery && mobileLayerQuery.matches ? 3 : 5; }
        function syncLayerUI() {
          var limit = maxLayerCount();
          var note = document.getElementById("layerLimitNote");
          note.hidden = limit === 5;
          note.textContent = requestedLayerCount > limit
            ? "スマホでは最大3層で表示します。元の" + requestedLayerCount + "層の設定は保持しています（PC表示で復元）。"
            : "スマホでは描画負荷を抑えるため最大3層です。";
          document.querySelectorAll("[data-layers]").forEach(function (b) {
            var count = parseInt(b.getAttribute("data-layers"), 10);
            b.hidden = b.disabled = count > limit;
            b.setAttribute("aria-pressed", String(count === state.layerCount));
          });
          document.getElementById("dispStack").setAttribute("aria-pressed", String(state.disp === "stack"));
          document.getElementById("dispSplit").setAttribute("aria-pressed", String(state.disp === "split"));
          var fixed = state.layerCount >= 4;
          document.getElementById("dispStack").disabled = fixed;
          document.getElementById("dispSplit").disabled = fixed || state.layerCount === 1;
          dispVal.textContent = fixed ? "分割（固定）" : (splitActive() ? "分割" : "重ねる");
          if (typeof scopesEl !== "undefined") syncCompareLayout();
        }
        function setLayerCount(n, preserve) {
          requestedLayerCount = Math.max(1, Math.min(preserve ? 5 : maxLayerCount(), Math.round(Number(n) || 1)));
          state.layerCount = Math.min(requestedLayerCount, maxLayerCount());
          state.doubleWheel = state.layerCount >= 2;
          if (!preserve) {
            for (var i = 1; i < 5; i++) if (!layerList(i).length) while (layerList(i).length < pieces.length) layerList(i).push(makePiece(false,undefined,i));
          }
          syncLayerUI();
          refreshStatus();
        }
        function syncViewportLayerLimit() {
          var count = Math.min(requestedLayerCount, maxLayerCount());
          if (state.layerCount !== count) {
            cancelWorkshopPointers();
            state.layerCount = count;
            state.doubleWheel = count >= 2;
            if (titlePreview) {
              titlePreview.state.layerCount = count;
              titlePreview.state.doubleWheel = count >= 2;
            }
            refreshStatus();
          }
          syncLayerUI();
          if (typeof frameDirty !== "undefined") frameDirty = true;
        }
        function initLayerLimit() {
          if (mobileLayerQuery && typeof mobileLayerQuery.addEventListener === "function") mobileLayerQuery.addEventListener("change", syncViewportLayerLimit);
          else if (mobileLayerQuery && typeof mobileLayerQuery.addListener === "function") mobileLayerQuery.addListener(syncViewportLayerLimit);
          window.addEventListener("resize", syncViewportLayerLimit);
          syncViewportLayerLimit();
        }
        function setDisp(d) { state.disp = d; syncLayerUI(); refreshStatus(); }
        function setDoubleWheel(on) { setLayerCount(on ? 2 : 1); }
        document.querySelectorAll("[data-layers]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var count = parseInt(btn.getAttribute("data-layers"), 10);
            if (count > maxLayerCount()) return;
            if(tuneGuard())return;
            setLayerCount(count);
            ensureAudio(); chime(4, 0.4); poke();
          });
        });
        document.getElementById("dispStack").addEventListener("click", function () { if(tuneGuard())return; setDisp("stack"); poke(); });
        document.getElementById("dispSplit").addEventListener("click", function () { if(tuneGuard())return; setDisp("split"); ensureAudio(); chime(3, 0.35); poke(); });

        /* ドライ／オイル切替と粘度 */
        var modeDry = document.getElementById("modeDry");
        var modeOil = document.getElementById("modeOil");
        function setMode(m) {
          if (state.object === "wand") m = "oil";
          modeDry.disabled = state.object === "wand";
          state.mode = m;
          modeDry.setAttribute("aria-pressed", String(m === "dry"));
          modeOil.setAttribute("aria-pressed", String(m === "oil"));
          refreshStatus();
        }
        modeDry.addEventListener("click", function () { setMode("dry"); poke(); });
        modeOil.addEventListener("click", function () { setMode("oil"); ensureAudio(); chime(1, 0.3); poke(); });
        var viscInput = document.getElementById("viscosity");
        var viscVal = document.getElementById("viscVal");
        var VISC_WORDS = [[20, "さらり"], [45, "なめらか"], [70, "ほどほど"], [90, "とろり"], [101, "ねっとり"]];
        function applyVisc() {
          var v = parseInt(viscInput.value, 10);
          state.viscosity = v / 100;
          for (var i = 0; i < VISC_WORDS.length; i++) {
            if (v < VISC_WORDS[i][0]) { viscVal.textContent = VISC_WORDS[i][1]; break; }
          }
        }
        viscInput.addEventListener("input", function () { applyVisc(); poke(); });


"use strict";
        /* ================= 染まりのリセット ================= */
        document.getElementById("dyeReset").addEventListener("click", function () {
          if(tuneGuard())return;
          recolorFragments(null,"all");
          pieces2.forEach(function (pc) {
            pc.color = state.palette2.colors[Math.floor(Math.random() * state.palette2.colors.length)];
          });
          ensureAudio(); chime(1, 0.35);
          poke();
        });

        /* ================= 万華鏡の棚（6本固定・端末内のみ） ================= */
        var shelf = [null, null, null, null, null, null];
        var curSlot = 0;
        var shelfInfo = document.getElementById("shelfInfo");
        var shelfVal = document.getElementById("shelfVal");
        function shelfSummary(d) {
          if (!d) return "空のスロット";
          return d.pal + " ・ " + recipeSegments(d).toFixed(1) + "分割 ・ " + (d.lay || (d.dbl ? 2 : 1)) + "層" + ((recipeSplit(d)) ? "（分割）" : "（重ね）") + " ・ " + (LIGHT_NAMES[d.light] || "昼の光") + " ・ " + (MIRROR_NAMES[d.mir] || "二枚鏡") + (d.lin ? " ・ " + d.lin : "");
        }
        function syncShelfUI() {
          document.querySelectorAll("[data-slot]").forEach(function (b, i) {
            b.setAttribute("aria-pressed", String(i === curSlot));
            b.textContent = (i + 1) + "本目" + (shelf[i] ? " ●" : "");
          });
          var filled = shelf.filter(function (x) { return !!x; }).length;
          shelfVal.textContent = filled + " / 6 本";
          document.getElementById("shelfLoad").disabled = !shelf[curSlot];
          shelfInfo.textContent = (curSlot + 1) + "本目：" + shelfSummary(shelf[curSlot]);
          if (typeof syncBreedUI === "function") syncBreedUI();
        }
        function applySlot(i) {
          if (!shelf[i]) { curSlot = i; syncShelfUI(); return; }
          curSlot = i;
          try { applyRecipeData(shelf[i]); }
          catch (e) { syncShelfUI(); shelfInfo.textContent = "このスロットのデータを読み込めませんでした。"; return; }
          syncShelfUI();
          if (requestedLayerCount > state.layerCount) shelfInfo.textContent += "（スマホでは3層で表示）";
        }
        function cycleShelf(dir) {
          if (!shelf.some(function (x) { return !!x; })) return;
          var i = curSlot;
          for (var k = 0; k < 6; k++) {
            i = (i + dir + 6) % 6;
            if (shelf[i]) { applySlot(i); ensureAudio(); chime(3, 0.3); return; }
          }
        }
        document.querySelectorAll("[data-slot]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var i = parseInt(btn.getAttribute("data-slot"), 10);
            curSlot = i; syncShelfUI();
            poke();
          });
        });
        document.getElementById("shelfLoad").addEventListener("click", function () {
          if (shelf[curSlot]) { applySlot(curSlot); ensureAudio(); chime(3, 0.35); poke(); }
        });
        document.getElementById("shelfSave").addEventListener("click", function () {
          if (shelf[curSlot] && !window.confirm((curSlot + 1) + "本目の作品を上書きしますか？")) return;
          shelf[curSlot] = JSON.parse(JSON.stringify(makeRecipeData(true))); markStorageDirty();
          var slot = curSlot, snapshot = shelf[slot], saved = saveWorkspace("shelf");
          syncShelfUI();
          function reportSave(ok) {
            if (curSlot === slot && shelf[slot] === snapshot) shelfInfo.textContent = (slot + 1) + (ok ? "本目に保存しました：" : "本目を画面内に保持しました（端末保存は未完了）：") + shelfSummary(snapshot);
          }
          shelfInfo.textContent = "端末に保存中…"; saved.then(reportSave);
          ensureAudio(); chime(5, 0.4); poke();
        });
        document.getElementById("shelfPrev").addEventListener("click", function () { cycleShelf(-1); poke(); });
        document.getElementById("shelfNext").addEventListener("click", function () { cycleShelf(1); poke(); });
        var shelfOpenBtn = document.getElementById("shelfOpen");
        var shelfExitBtn = document.getElementById("shelfExit");
        function setShelfFocus(on) {
          if(on&&typeof closeCurrentSettings==="function")closeCurrentSettings(false);
          cancelWorkshopPointers();
          document.body.classList.toggle("shelf-focus", on);
          shelfExitBtn.hidden = !on;
          document.querySelector(".panel").inert = on;
          shelfOpenBtn.setAttribute("aria-pressed", String(on));
          resize(); poke();
          if (on) shelfExitBtn.focus(); else shelfOpenBtn.focus();
        }
        shelfOpenBtn.addEventListener("click", function () {
          if (shelf[curSlot]) applySlot(curSlot);
          setShelfFocus(true);
        });
        shelfExitBtn.addEventListener("click", function () { setShelfFocus(false); });
        window.addEventListener("keydown", function (e) {
          if (e.key === "Escape" && document.body.classList.contains("shelf-focus")) setShelfFocus(false);
        });
        syncShelfUI();

        /* ================= 配合（棚の2本から子を作る） ================= */
        var breedMsg = document.getElementById("breedMsg");
        function syncBreedUI() {
          var selA = document.getElementById("breedA");
          var selB = document.getElementById("breedB");
          if (!selA || !selB) return;
          var prevA = selA.value, prevB = selB.value;
          var filled = [];
          shelf.forEach(function (d, i) { if (d) filled.push(i); });
          [selA, selB].forEach(function (sel) {
            sel.innerHTML = "";
            if (!filled.length) {
              var o0 = document.createElement("option");
              o0.value = "";
              o0.textContent = "棚が空です";
              sel.appendChild(o0);
              return;
            }
            filled.forEach(function (i) {
              var o = document.createElement("option");
              o.value = String(i);
              o.textContent = (i + 1) + "本目（" + shelf[i].pal + "）";
              sel.appendChild(o);
            });
          });
          if (!filled.length) return;
          selA.value = filled.indexOf(parseInt(prevA, 10)) >= 0 ? prevA : String(filled[0]);
          selB.value = filled.indexOf(parseInt(prevB, 10)) >= 0 ? prevB : String(filled[Math.min(1, filled.length - 1)]);
          if (selA.value === selB.value && filled.length > 1) {
            var alt = filled.filter(function (i) { return String(i) !== selA.value; });
            if (alt.length) selB.value = String(alt[0]);
          }
        }
        function breedChildData(A0, B0, ia, ib) {
          var A = JSON.parse(JSON.stringify(A0));
          var B = JSON.parse(JSON.stringify(B0));
          var palSide = Math.random() < 0.5 ? A : B;      // 色・パレット・形はこちらから
          var structSide = palSide === A ? B : A;          // 層構成・分割はこちらから
          function either(x, y) { return Math.random() < 0.5 ? x : y; }
          var child = { v: 2 };
          child.pal = palSide.pal;
          child.shapes = (palSide.shapes || []).slice();
          child.fragment=palSide.fragment?normalizeFragment(palSide.fragment):undefined;
          child.seg = structSide.seg;
          child.lay = Math.min(maxLayerCount(), structSide.lay || (structSide.dbl ? 2 : 1));
          child.dbl = child.lay >= 2;
          child.disp = structSide.disp || "stack";
          child.spd = either(A.spd, B.spd);
          child.visc = either(A.visc, B.visc);
          child.mode = either(A.mode, B.mode);
          child.shell = either(A.shell, B.shell);
          child.mir = either(A.mir, B.mir);
          child.obj = either(A.obj, B.obj);
          child.par = either(A.par, B.par);
          child.light = either(A.light, B.light);
          child.lightAuto = either(A.lightAuto, B.lightAuto) === true;
          child.mats = either(A.mats, B.mats);
          child.materialDesign=palSide.materialDesign?normalizeMaterialDesign(palSide.materialDesign):undefined;
          child.sizeDesign=structSide.sizeDesign?normalizeSizeDesign(structSide.sizeDesign):undefined;
          child.grade = either(A.grade, B.grade);
          // 欠片は骨格側の並びを受け継ぎ、色は子のパレットへ番号で写し替える
          var palDef = findPaletteByName(child.pal);
          var cols = palDef ? palDef.colors : [];
          ["front", "back", "mid", "l4", "l5"].forEach(function (k,layer) {
            child[k] = (structSide[k] || []).map(function (a) {
              var na = a.slice();
              if (cols.length) {
                var idx = typeof na[4] === "number" ? na[4] : 0;
                idx = ((idx % cols.length) + cols.length) % cols.length;
                na[4] = idx;
                na[8] = child.fragment&&fragmentRule(SHAPES[na[3]],layer,child.fragment)?fragmentColor(SHAPES[na[3]],layer,palDef,child.fragment):cols[idx];
              }
              var rule=child.materialDesign&&materialRule(SHAPES[na[3]],layer,child.materialDesign);if(rule)na[5]=MATS.indexOf(weightedMaterial(rule));
              return na;
            });
          });
          // 小さな変異を1〜2項目
          var muts = [];
          var pool = [
            function () {
              var d = Math.random() < 0.5 ? -1 : 1;
              var old = child.seg;
              child.seg = Math.max(3, Math.min(child.seg>24?48:24, child.seg + d));
              if (child.seg !== old) muts.push("分割が " + child.seg.toFixed(1) + " にずれた");
            },
            function () {
              var old = child.spd;
              child.spd = Math.max(0, Math.min(100, (child.spd == null ? 38 : child.spd) + (Math.random() < 0.5 ? -10 : 10)));
              if (child.spd !== old) muts.push("速さが少し変わった");
            },
            function () {
              var old = child.visc;
              child.visc = Math.max(0, Math.min(100, (child.visc == null ? 55 : child.visc) + (Math.random() < 0.5 ? -12 : 12)));
              if (child.visc !== old) muts.push("粘度が少し変わった");
            },
            function () {
              var keys = Object.keys(LIGHT_NAMES).filter(function (k) { return k !== child.light; });
              child.light = keys[Math.floor(Math.random() * keys.length)];
              child.lightAuto = false;
              muts.push("光が「" + LIGHT_NAMES[child.light] + "」に傾いた");
            },
            function () {
              var keys = Object.keys(SHELLS).filter(function (k) { return k !== child.shell; });
              child.shell = keys[Math.floor(Math.random() * keys.length)];
              muts.push("外装が「" + SHELLS[child.shell].name + "」になった");
            },
            function () {
              var d = Math.random() < 0.5 ? -1 : 1;
              var nl = Math.max(1, Math.min(maxLayerCount(), child.lay + d));
              if (nl !== child.lay) { child.lay = nl; child.dbl = nl >= 2; muts.push("層が " + nl + " 層になった"); }
            }
          ];
          var order = shuffleArr(pool.map(function (_, i) { return i; }));
          var want = 1 + (Math.random() < 0.6 ? 1 : 0);
          for (var k2 = 0; k2 < order.length && muts.length < want; k2++) pool[order[k2]]();
          if(structSide.tune&&child.lay>=2){child.rotations=structSide.rotations.slice();child.tune={selected:0,locked:[false,false,false,false,false],view:"layers"};}
          child.lin = (ia + 1) + "本目×" + (ib + 1) + "本目の子";
          var palFrom = palSide === A ? ia : ib;
          var structFrom = structSide === A ? ia : ib;
          var msg = "「" + child.lin + "」が生まれました。色は" + (palFrom + 1) + "本目、骨格は" + (structFrom + 1) + "本目から受け継いでいます。";
          if (muts.length) msg += "変異：" + muts.join("、") + "。";
          msg += "いま筒として開いています。気に入ったらスロットを選んで「このスロットへ保存」で残せます。";
          return { data: child, msg: msg };
        }
        document.getElementById("breedBtn").addEventListener("click", function () {
          var ia = parseInt(document.getElementById("breedA").value, 10);
          var ib = parseInt(document.getElementById("breedB").value, 10);
          if (isNaN(ia) || isNaN(ib) || !shelf[ia] || !shelf[ib]) {
            breedMsg.textContent = "棚に2本そろってから配合できます。まず気に入った万華鏡を棚へ保存してください。";
            poke();
            return;
          }
          if (ia === ib) {
            breedMsg.textContent = "違う2本を選んでください。";
            poke();
            return;
          }
          try {
            var child = breedChildData(validateRecipeData(shelf[ia]), validateRecipeData(shelf[ib]), ia, ib);
            applyRecipeData(JSON.parse(JSON.stringify(child.data)));
            breedMsg.textContent = child.msg;
            recipeMsg.textContent = "";
            ensureAudio(); chime(5, 0.45); setTimeout(function () { chime(2, 0.35); }, 130);
          } catch (e) {
            breedMsg.textContent = "配合に失敗しました。別の組み合わせで試してみてください。";
          }
          poke();
        });
        syncBreedUI();


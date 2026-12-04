"use strict";
        /* レシピコード */
        var recipeCodeEl = document.getElementById("recipeCode");
        var recipeMsg = document.getElementById("recipeMsg");
        var recipeCopyBtn=document.getElementById("recipeCopy"),recipePasteBtn=document.getElementById("recipePaste");
        var recipeClipboardEpoch=0,recipeClipboardBusy=false;
        function syncRecipeClipboardControls(){recipeCopyBtn.disabled=recipeClipboardBusy||!recipeCodeEl.value.trim();recipePasteBtn.disabled=recipeClipboardBusy;}
        function recipeDraftChanged(){recipeClipboardEpoch++;syncRecipeClipboardControls();}
        function setRecipeCode(value){recipeCodeEl.value=value;recipeDraftChanged();}
        function selectRecipeCode(){recipeCodeEl.focus({preventScroll:true});recipeCodeEl.select();}
        function restoreRecipeClipboardFocus(button){if(document.activeElement===document.body)button.focus({preventScroll:true});}
        recipeCodeEl.addEventListener("input",function(){recipeDraftChanged();recipeMsg.textContent=recipeCodeEl.value.trim()?"「読み込む」で現在の筒に反映します。":"";});
        recipeCopyBtn.addEventListener("click",async function(){
          var text=recipeCodeEl.value;if(recipeClipboardBusy||!text.trim()){syncRecipeClipboardControls();return;}
          var epoch=++recipeClipboardEpoch;recipeClipboardBusy=true;syncRecipeClipboardControls();recipeMsg.textContent="コピーしています…";
          try{
            var clipboard=window.navigator&&window.navigator.clipboard;if(!clipboard||typeof clipboard.writeText!=="function")throw Error("clipboard unavailable");
            await clipboard.writeText(text);
            if(epoch===recipeClipboardEpoch)recipeMsg.textContent=recipeCodeEl.value===text?"コピーしました。共有先へ貼り付けて使えます。":"押した時点のコードをコピーしました。入力欄はその後変更されています。";
          }catch(e){if(epoch===recipeClipboardEpoch){selectRecipeCode();recipeMsg.textContent="自動でコピーできませんでした。選択されたコードを長押し、または Ctrl+C／⌘C でコピーしてください。";}}
          finally{recipeClipboardBusy=false;syncRecipeClipboardControls();if(epoch===recipeClipboardEpoch)restoreRecipeClipboardFocus(recipeCopyBtn);}
        });
        recipePasteBtn.addEventListener("click",async function(){
          if(recipeClipboardBusy)return;
          var before=recipeCodeEl.value,epoch=++recipeClipboardEpoch,accepted=false;recipeClipboardBusy=true;syncRecipeClipboardControls();recipeMsg.textContent="貼り付ける文字を確認しています…";
          try{
            var clipboard=window.navigator&&window.navigator.clipboard;if(!clipboard||typeof clipboard.readText!=="function")throw Error("clipboard unavailable");
            var text=await clipboard.readText();if(epoch!==recipeClipboardEpoch)return;
            if(recipeCodeEl.value!==before){recipeDraftChanged();recipeMsg.textContent="入力欄が変更されたため、貼り付けを取りやめました。";return;}
            text=text.trim();
            if(!text){recipeMsg.textContent="クリップボードに文字がありません。コードをコピーしてから貼り付けてください。";return;}
            if(text.length>RECIPE_MAX_PAYLOAD_LENGTH+4){recipeMsg.textContent="コードが長すぎるため貼り付けませんでした。レシピコードか確認してください。";return;}
            setRecipeCode(text);accepted=true;recipeMsg.textContent="貼り付けました。「読み込む」で現在の筒に反映します。";
          }catch(e){if(epoch===recipeClipboardEpoch){recipeCodeEl.focus({preventScroll:true});recipeMsg.textContent="自動で貼り付けできませんでした。入力欄を長押し、または Ctrl+V／⌘V で貼り付けてください。";}}
          finally{recipeClipboardBusy=false;syncRecipeClipboardControls();if(epoch===recipeClipboardEpoch||accepted)restoreRecipeClipboardFocus(recipePasteBtn);}
        });
        syncRecipeClipboardControls();
        function wrapAngle(a) { var r = a % (Math.PI * 2); return r < 0 ? r + Math.PI * 2 : r; }
        function serializePieces(list, palette) {
          return list.map(function (p) {
            var ci = palette.colors.indexOf(p.color);
            return [p.x, p.y, p.r, SHAPES.indexOf(p.shape), ci < 0 ? 0 : ci, MATS.indexOf(p.mat || "glass"), wrapAngle(p.rot), p.note, p.color];
          });
        }
        function deserializePieces(arr, colors) {
          return (arr || []).map(function (a) {
            return {
              x: a[0], y: a[1], vx: 0, vy: 0,
              r: a[2],
              shape: SHAPES[a[3]] || "circle",
              mat: MATS[a[5]] || "glass",
              color: a[8] || colors[a[4]] || colors[0],
              rot: a[6] || 0,
              vr: (Math.random() - 0.5) * 1.2,
              note: a[7] || 0
            };
          });
        }

        var currentLineage = null; // 配合で生まれた筒の出自（例：「1本目×3本目の子」）。レシピ・棚にも一緒に残る
        function makeRecipeData(preserveLayerPreference) {
          var count = preserveLayerPreference ? requestedLayerCount : state.layerCount;
          return {
            v: 3,
            grade: gradeRecipe(state.grade),
            tune: tuneRecipe(),
            fragment:fragmentRecipe(),
            materialDesign:materialDesignRecipe(),
            sizeDesign:sizeDesignRecipe(),
            lin: currentLineage || null,
            seg: state.segments,
            spd: parseInt(speedInput.value, 10),
            pal: state.palette.name,
            shapes: SHAPES.filter(function (sh) { return state.shapesOn[sh]; }),
            dbl: count >= 2,
            lay: count,
            disp: state.disp,
            light: state.light,
            lightAuto: lightAuto === true,
            mode: state.mode,
            visc: parseInt(viscInput.value, 10),
            shell: state.shell,
            mir: state.mirror,
            obj: state.object,
            par: state.parlor,
            mats: materialFlagsRecipe(),
            rotations: tuneRotations().map(wrapAngle),
            gravity: [state.gravAngle, state.gravAngle2, state.grav3, state.grav4, state.grav5].map(wrapAngle),
            paused: state.paused, internal: state.internal, compare: state.compare,
            wandSign: state.wandFlipSign, wandTime: state.wandTime,
            second: { pal: state.palette2.name, seg: state.segments2, rot: wrapAngle(viewRot2), pieces: serializePieces(pieces2, state.palette2) },
            front: serializePieces(pieces, state.palette),
            back: serializePieces(piecesBack, state.palette),
            mid: serializePieces(piecesMid, state.palette),
            l4: serializePieces(pieces4, state.palette),
            l5: serializePieces(pieces5, state.palette)
          };
        }
        // 色・素材の全形状／全層指定を含む作品にも余裕を持たせ、生成と読込で共有する。
        var RECIPE_MAX_PAYLOAD_LENGTH = 1000000;
        function codeFromData(data) {
          var payload = btoa(encodeURIComponent(JSON.stringify(data)).replace(/%([0-9A-F]{2})/g, function (mm, h) {
            return String.fromCharCode(parseInt(h, 16));
          }));
          if (payload.length > RECIPE_MAX_PAYLOAD_LENGTH) throw new Error("recipe length");
          return "MK1:" + payload;
        }
        // 共有コード・保存データは信頼せず、状態を書き換える前に全項目を検証する。
        function validateRecipeData(input) {
          if (!input || typeof input !== "object" || (input.v !== 1 && input.v !== 2 && input.v !== 3)) throw new Error("version");
          var pal = findPaletteByName(input.pal);
          if (!pal) throw new Error("palette");
          function num(v, fallback, min, max) {
            if (v == null) return fallback;
            if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new Error("number");
            return v;
          }
          function choice(v, choices, fallback) {
            if (v == null) return fallback;
            if (typeof v !== "string" || choices.indexOf(v) < 0) throw new Error("choice");
            return v;
          }
          var out = {
            v: 3, pal: pal.name,
            lin: typeof input.lin === "string" ? input.lin.slice(0, 120) : null,
            seg: Math.round(num(input.seg, 12, 3, 48)),
            spd: Math.round(num(input.spd, 38, 0, 100)),
            visc: Math.round(num(input.visc, 55, 0, 100)),
            lay: num(input.lay, input.dbl ? 2 : 1, 1, 5),
            disp: choice(input.disp, ["stack", "split"], "stack"),
            light: choice(input.light, Object.keys(LIGHT_NAMES), "day"),
            lightAuto: input.lightAuto === true,
            mode: choice(input.mode, ["dry", "oil"], "dry"),
            shell: choice(input.shell, Object.keys(SHELLS), "brass"),
            mir: choice(input.mir, Object.keys(MIRROR_NAMES), "two"),
            obj: choice(input.obj, Object.keys(OBJECT_NAMES), "cell"),
            par: input.par === true
          };
          out.grade = gradeRecipe(normalizeGrade(input.grade));
          out.tune=normalizeTune(input.tune);
          out.fragment=input.fragment==null?undefined:normalizeFragment(input.fragment);
          out.materialDesign=input.materialDesign==null?undefined:normalizeMaterialDesign(input.materialDesign);
          out.sizeDesign=input.sizeDesign==null?undefined:normalizeSizeDesign(input.sizeDesign);
          if (!Number.isInteger(out.lay)) throw new Error("layers");
          out.dbl = out.lay >= 2;
          if (out.obj === "wand") out.mode = "oil";
          if (input.shapes != null && (!Array.isArray(input.shapes) || input.shapes.length > SHAPES.length || input.shapes.some(function (s) { return SHAPES.indexOf(s) < 0; }))) throw new Error("shapes");
          out.shapes = input.shapes && input.shapes.length ? input.shapes.slice() : ["circle"];
          if (input.mats != null && !Array.isArray(input.mats)) throw new Error("materials");
          if(input.mats&&input.mats.length>MATS.length-1)throw Error("material flags");
          out.mats = Array.from({length:Math.max(3,input.mats?input.mats.length:0)},function(_,i){return !!(input.mats&&input.mats[i]);});
          function angles(v, fallback) {
            if (v == null) return fallback.slice();
            if (!Array.isArray(v) || v.length !== 5) throw new Error("angles");
            return v.map(function (a) { var value = num(a, null, -1e12, 1e12); if (value === null) throw new Error("angle"); return wrapAngle(value); });
          }
          out.rotations = angles(input.rotations, [0, 0, 0, 0, 0]);
          out.gravity = angles(input.gravity, [Math.PI, -Math.PI / 2, Math.PI * .3, -Math.PI * .6, Math.PI * .8]);
          out.paused = input.paused === true; out.internal = input.internal === true; out.compare = input.compare === true;
          if(out.tune){if(out.lay<2)throw new Error("tune layers");out.internal=false;out.compare=false;}
          out.wandSign = input.wandSign === -1 ? -1 : 1;
          out.wandTime = num(input.wandTime, 0, 0, 1e12);
          function pieceList(arr, palette, required) {
            if (arr == null && !required) arr = [];
            if (!Array.isArray(arr) || arr.length > 56 || (arr.length < 8 && (required || arr.length > 0))) throw new Error("piece count");
            return arr.map(function (a) {
              if (!Array.isArray(a) || a.length < 5 || a.length > 9) throw new Error("piece");
              var x = num(a[0], null, -2, 2), y = num(a[1], null, -2, 2), r = num(a[2], null, 0.001, 0.5);
              if (x === null || y === null || r === null || Math.hypot(x, y) > 1 - r + 1e-7) throw new Error("geometry");
              var sh = num(a[3], 0, 0, SHAPES.length - 1), ci = num(a[4], 0, 0, palette.colors.length - 1);
              var mat = num(a[5], 0, 0, MATS.length - 1), note = num(a[7], 0, 0, 5);
              if (![sh, ci, mat, note].every(Number.isInteger)) throw new Error("piece index");
              var rot = num(a[6], 0, -1e12, 1e12);
              var color = a[8] == null ? palette.colors[ci] : a[8];
              if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error("color");
              return [x, y, r, sh, ci, mat, rot, note, color];
            });
          }
          ["front", "back", "mid", "l4", "l5"].forEach(function (key) {
            out[key] = pieceList(input[key], pal, key === "front");
          });
          var second = input.second;
          if (second != null) {
            if (typeof second !== "object" || Array.isArray(second)) throw new Error("second tube");
            var pal2 = PALETTES.find(function (p) { return p.name === second.pal; });
            if (!pal2) throw new Error("second palette");
            var seg2 = num(second.seg, 16, 5, 24);
            if ([8, 16, 20].indexOf(seg2) < 0) throw new Error("second segment");
            out.second = { pal: pal2.name, seg: seg2, rot: wrapAngle(num(second.rot, 0, -1e12, 1e12)), pieces: pieceList(second.pieces, pal2, true) };
          } else out.second = null;
          return out;
        }
        function applyRecipeData(data) {
          data = validateRecipeData(data);
          cancelWorkshopPointers(); clearCellSelection(); state.tune=null; state.fragment=normalizeFragment(data.fragment);state.materialDesign=normalizeMaterialDesign(data.materialDesign);state.sizeDesign=normalizeSizeDesign(data.sizeDesign);
          var pal = findPaletteByName(data.pal);
          if (state.show) stopShow();
          state.palette = pal;
          setGrade(data.grade);
          currentLineage = data.lin || null;
          state.seasonName = SEASONS.some(function (sn) { return sn.name === pal.name; }) ? pal.name : null;
          palWrap.querySelectorAll(".palette").forEach(function (x) {
            x.setAttribute("aria-pressed", String(x.querySelector(".pname") && x.querySelector(".pname").textContent === pal.name));
          });
          seasonWrap.querySelectorAll(".palette").forEach(function (x) {
            x.setAttribute("aria-pressed", String(x.querySelector(".pname") && x.querySelector(".pname").textContent === pal.name));
          });
          state.segments = Math.max(3, Math.min(48, (typeof data.seg === "number" ? data.seg : 12)));
          document.querySelectorAll("[data-seg]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(parseFloat(b.getAttribute("data-seg")) === state.segments));
          });
          speedInput.value = String(data.spd);
          applySpeed();
          SHAPES.forEach(function (sh) { state.shapesOn[sh] = (data.shapes || []).indexOf(sh) >= 0; });
          if (!activeShapes().length) state.shapesOn.circle = true;
          syncShapeChips();
          state.materials=materialFlags(data.mats);
          document.querySelectorAll("[data-mat]").forEach(function (btn) {
            btn.setAttribute("aria-pressed", String(!!state.materials[btn.getAttribute("data-mat")]));
          });
          state.shell = SHELLS[data.shell] ? data.shell : "brass";
          document.querySelectorAll("[data-shell]").forEach(function (x) {
            x.setAttribute("aria-pressed", String(x.getAttribute("data-shell") === state.shell));
          });
          viscInput.value = String(Math.max(0, Math.min(100, data.visc == null ? 55 : data.visc)));
          applyVisc();
          if (data.mir && MIRROR_NAMES[data.mir]) {
            state.mirror = data.mir;
            document.querySelectorAll("[data-mirror]").forEach(function (x) {
              x.setAttribute("aria-pressed", String(x.getAttribute("data-mirror") === data.mir));
            });
          }
          if (data.obj) setObject(OBJECT_NAMES[data.obj] ? data.obj : "cell");
          setParlor(!!data.par);
          setMode(data.mode === "oil" ? "oil" : "dry");
          pieces = deserializePieces(data.front, pal.colors);
          piecesBack = deserializePieces(data.back, pal.colors);
          piecesMid = deserializePieces(data.mid, pal.colors);
          pieces4 = deserializePieces(data.l4, pal.colors);
          pieces5 = deserializePieces(data.l5, pal.colors);
          state.viewRot = data.rotations[0]; state.backRot = data.rotations[1]; state.midRot = data.rotations[2]; state.rot4 = data.rotations[3]; state.rot5 = data.rotations[4];
          state.gravAngle = data.gravity[0]; state.gravAngle2 = data.gravity[1]; state.grav3 = data.gravity[2]; state.grav4 = data.gravity[3]; state.grav5 = data.gravity[4];
          state.wandFlipSign = data.wandSign; state.wandTime = data.wandTime; state.spinBoost = 0;
          // v1/v2 にない層のみ生成し、保存済みの欠片は削らない。
          [piecesBack, piecesMid, pieces4, pieces5].forEach(function (list,i) {
            if (!list.length) while (list.length < pieces.length) list.push(makePiece(false,undefined,i+1));
          });
          if (data.second) {
            state.palette2 = findPaletteByName(data.second.pal);
            state.segments2 = data.second.seg; viewRot2 = data.second.rot;
            pieces2 = deserializePieces(data.second.pieces, state.palette2.colors);
          } else {
            state.palette2 = PALETTES[3]; state.segments2 = 16; viewRot2 = 0; pieces2 = [];
            while (pieces2.length < pieces.length) pieces2.push(makePiece(true));
          }
          syncSecondUI();
          restoreTune(data.tune);
          setLayerCount(data.lay, true);
          setDisp(data.disp);
          setInternal(data.internal); setCompare(data.compare);
          state.paused = data.paused;
          pauseBtn.setAttribute("aria-pressed", String(state.paused)); pauseBtn.textContent = state.paused ? "動かす" : "止める";
          if (data.lightAuto) setLightAuto(); else setLight(data.light);
          [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function (list) { list.forEach(function (p) { if (Math.abs(Math.atan2(p.y, p.x)) > sectorHalf()) foldPieceIntoSector(p); }); });
          pieces2.forEach(function (p) { if (Math.abs(Math.atan2(p.y, p.x)) > sectorHalf(state.segments2)) foldPieceIntoSector(p, state.segments2); });
          if (typeof frameDirty !== "undefined") frameDirty = true;
          countInput.value = String(pieces.length);
          countVal.textContent = pieces.length + " 個";
          refreshStatus(); syncTuneUI(); fragmentSelection(); materialSelection(); sizeSelection();
          return pal;
        }
        document.getElementById("recipeMake").addEventListener("click", function () {
          setRecipeCode(codeFromData(makeRecipeData(true)));
          recipeCodeEl.select();
          recipeMsg.textContent = "コードを作りました。「コピーする」で共有先へ渡せます。層・光源・色調仕上げ・回転・二の筒の状態も入っています。" + (requestedLayerCount > state.layerCount ? "スマホで表示していない元の層設定も含めています。" : "");
          ensureAudio(); chime(5, 0.4);
          poke();
        });
        document.getElementById("recipeLoad").addEventListener("click", function () {
          recipeDraftChanged();
          try {
            var raw = recipeCodeEl.value.trim();
            if (raw.indexOf("MK1:") === 0) raw = raw.slice(4);
            if (!raw || raw.length > RECIPE_MAX_PAYLOAD_LENGTH) throw new Error("recipe length");
            var json = decodeURIComponent(Array.prototype.map.call(atob(raw), function (ch) {
              return "%" + ("00" + ch.charCodeAt(0).toString(16)).slice(-2);
            }).join(""));
            var pal = applyRecipeData(JSON.parse(json));
            recipeMsg.textContent = "「" + pal.name + "」の模様を読み込みました。" + (requestedLayerCount > state.layerCount ? "スマホでは3層で表示します（元の層設定は保持）。" : "");
            ensureAudio(); chime(4, 0.4);
          } catch (e) {
            recipeMsg.textContent = "そのコードは読み込めませんでした。形式・欠片数・内容を確認してください。";
          }
          poke();
        });


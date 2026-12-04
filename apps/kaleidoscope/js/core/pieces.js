"use strict";
        /* ================= 欠片 ================= */
        var pieces = [];      // 表の層
        var piecesBack = [];  // 裏の層（二重ホイール）
        var piecesMid = [];   // 第3層
        var pieces4 = [];     // 第4層
        var pieces5 = [];     // 第5層
        var pieces2 = [];     // 二の筒（見比べ用）
        function layerList(i) { return [pieces, piecesBack, piecesMid, pieces4, pieces5][i]; }
        function layerRot(i) { return [0, state.backRot, state.midRot, state.rot4, state.rot5][i]; }
        function layerGrav(i) { return [state.gravAngle, state.gravAngle2, state.grav3, state.grav4, state.grav5][i]; }
        // Tune stores absolute angles independently of the legacy relative rotations.
        state.tune=null;
        function tuneEnabled(){return !!state.tune&&state.layerCount>=2;}
        function tuneCurrent(){return Math.min(state.layerCount-1,state.tune?state.tune.selected:0);}
        function tuneMovable(i){return tuneEnabled()&&i===tuneCurrent()&&!state.tune.locked[i];}
        function layerDrawAngle(i){return tuneEnabled()?state.tune.angles[i]:state.viewRot+layerRot(i);}
        function tuneRecipe(){return state.tune?{selected:state.tune.selected,locked:state.tune.locked.slice(),view:state.tune.view}:undefined;}
        function tuneRotations(){var a=state.tune&&state.tune.angles;return a?[a[0],a[1]-a[0],a[2]-a[0],a[3]-a[0],a[4]-a[0]]:[state.viewRot,state.backRot,state.midRot,state.rot4,state.rot5];}
        function normalizeTune(value){
          if(value==null)return undefined;
          if(typeof value!=="object"||Array.isArray(value)||!Number.isInteger(value.selected)||value.selected<0||value.selected>4||!Array.isArray(value.locked)||value.locked.length!==5||!value.locked.every(function(v){return typeof v==="boolean";})||(value.view!=="layers"&&value.view!=="composite"))throw new Error("tune");
          return {selected:value.selected,locked:value.locked.slice(),view:value.view};
        }
        function restoreTune(value){
          state.tune=null;
          if(value)state.tune={selected:value.selected,locked:value.locked.slice(),view:value.view,angles:[0,1,2,3,4].map(function(i){return state.viewRot+layerRot(i);})};
        }
        function tuneGuard(){
          if(!tuneEnabled())return false;
          document.getElementById("tuneStatus").textContent="全体の設定を変更するには、先に層別調律を終了してください。";
          return true;
        }
        function allActivePieces() {
          var out = [];
          for (var i = 0; i < state.layerCount; i++) out = out.concat(layerList(i));
          return out;
        }
        function splitActive() {
          if(tuneEnabled())return state.tune.view==="layers";
          if (state.layerCount >= 4) return true;
          return state.layerCount >= 2 && state.disp === "split";
        }
        function activeShapes() {
          return SHAPES.filter(function (s) { return state.shapesOn[s]; });
        }
        // 描画・物理で使う分割数は必ず整数（半端な角度指定は最も近い整数へ丸める）
        function mirrorSegments(mirror, segments) {
          return mirror === "three" ? 6 : mirror === "four" ? 4 : segments;
        }
        function primarySegments() { return mirrorSegments(state.mirror, state.segments); }
        function recipeSegments(d) { return mirrorSegments(d.mir, typeof d.seg === "number" ? d.seg : 12); }
        function recipeSplit(d) { var count = d.lay || (d.dbl ? 2 : 1); return count>=2&&d.tune?d.tune.view==="layers":count >= 4 || (count >= 2 && d.disp === "split"); }
        function segCountOf(v) {
          var n = Math.round(v == null ? primarySegments() : v);
          return n < 2 ? 2 : (n > 48 ? 48 : n);
        }
        function sectorHalf(segs) { return Math.PI / segCountOf(segs); }
        function legacyMaterialWeights(flags){return MATS.map(function(k,i){return i===0?3:flags&&flags[k]?2:0;});}
        function materialFlags(arr){var out={};MATS.slice(1).forEach(function(k,i){if(i<3||arr&&arr[i])out[k]=!!(arr&&arr[i]);});return out;}
        function materialFlagsRecipe(){var a=MATS.slice(1).map(function(k){return !!state.materials[k];});while(a.length>3&&!a[a.length-1])a.pop();return a;}
        function emptyMaterialDesign(){return {enabled:false,global:{},layers:[{},{},{},{},{}]};}
        function normalizeMaterialDesign(v){
          if(v==null)return emptyMaterialDesign();
          if(!v||typeof v!=="object"||Array.isArray(v)||typeof v.enabled!=="boolean"||!Array.isArray(v.layers)||v.layers.length!==5)throw Error("material design");
          function rules(m){if(!m||typeof m!=="object"||Array.isArray(m))throw Error("material map");var out={};Object.keys(m).forEach(function(k){if(k!=="*"&&SHAPES.indexOf(k)<0)throw Error("material shape");var w=m[k];if(!Array.isArray(w)||w.length!==MATS.length||!w.every(function(n){return Number.isInteger(n)&&n>=0&&n<=100;})||!w.some(function(n){return n>0;}))throw Error("material weights");out[k]=w.slice();});return out;}
          return {enabled:v.enabled,global:rules(v.global),layers:v.layers.map(rules)};
        }
        state.materialDesign=emptyMaterialDesign();
        function materialDesignRecipe(){var m=state.materialDesign;return m.enabled||Object.keys(m.global).length||m.layers.some(function(r){return Object.keys(r).length;})?normalizeMaterialDesign(m):undefined;}
        function materialRule(shape,layer,settings){
          var m=settings||state.materialDesign;if(!m||!m.enabled||!Number.isInteger(layer)||layer<0||layer>4)return null;
          return m.layers[layer][shape]||m.layers[layer]["*"]||m.global[shape]||m.global["*"]||null;
        }
        function weightedMaterial(w){var total=w.reduce(function(a,b){return a+b;},0),v=Math.random()*total;for(var i=0;i<w.length;i++){v-=w[i];if(v<0)return MATS[i];}return "glass";}
        function pickMaterial(shape,layer){return weightedMaterial(materialRule(shape,layer)||legacyMaterialWeights(state.materials));}
        function reassignMaterials(scope,shape,prior,force){
          for(var i=0;i<5;i++){
            if(scope!=="all"&&Number(scope)!==i||tuneEnabled()&&!tuneMovable(i))continue;
            layerList(i).forEach(function(p){if(shape!=="*"&&p.shape!==shape)return;var a=materialRule(p.shape,i,prior),b=materialRule(p.shape,i);if(force||JSON.stringify(a)!==JSON.stringify(b))p.mat=pickMaterial(p.shape,i);});
          }
        }
        // Fragment Color: optional per-shape rules with per-layer overrides. Never store UI drafts.
        function emptyFragment(){return {enabled:false,global:{},layers:[{},{},{},{},{}]};}
        function normalizeFragment(v){
          if(v==null)return emptyFragment();
          if(typeof v!=="object"||Array.isArray(v)||typeof v.enabled!=="boolean"||!Array.isArray(v.layers)||v.layers.length!==5)throw new Error("fragment");
          function rules(m){
            if(!m||typeof m!=="object"||Array.isArray(m))throw new Error("fragment rules");
            var out={};Object.keys(m).forEach(function(k){
              if(SHAPES.indexOf(k)<0)throw new Error("fragment shape");
              var r=m[k];if(!r||typeof r!=="object"||!Array.isArray(r.colors)||r.colors.length<1||r.colors.length>8||!r.colors.every(function(c){return typeof c==="string"&&/^#[0-9a-f]{6}$/i.test(c);})||typeof r.dye!=="boolean")throw new Error("fragment color");
              out[k]={colors:r.colors.map(function(c){return c.toLowerCase();}),dye:r.dye};
            });return out;
          }
          return {enabled:v.enabled,global:rules(v.global),layers:v.layers.map(rules)};
        }
        state.fragment=emptyFragment();
        function fragmentRecipe(){var f=state.fragment;return f.enabled||Object.keys(f.global).length||f.layers.some(function(m){return Object.keys(m).length;})?normalizeFragment(f):undefined;}
        function fragmentRule(shape,layer,settings){
          var f=settings||state.fragment;
          if(!f||!f.enabled||!Number.isInteger(layer)||layer<0||layer>4)return null;
          return f.layers[layer][shape]||f.global[shape]||null;
        }
        function fragmentColor(shape,layer,palette,settings){var r=fragmentRule(shape,layer,settings),colors=r?r.colors:palette.colors;return colors[Math.floor(Math.random()*colors.length)];}
        function fragmentDyeAllowed(shape,layer){var r=fragmentRule(shape,layer);return !r||r.dye;}
        function recolorFragments(shape,scope){
          for(var i=0;i<5;i++){
            if(scope!=="all"&&Number(scope)!==i)continue;
            if(scope==="all"&&shape&&state.fragment.enabled&&state.fragment.layers[i][shape])continue;
            if(tuneEnabled()&&!tuneMovable(i))continue;
            layerList(i).forEach(function(p){if(!shape||p.shape===shape)p.color=fragmentColor(p.shape,i,state.palette);});
          }
        }
        // Fragment sizes are independent of counts. Radii themselves remain serialized in each piece.
        function defaultSizeRule(){return {scale:100,spread:100};}
        function emptySizeDesign(){return {global:defaultSizeRule(),layers:[null,null,null,null,null]};}
        function normalizeSizeDesign(v){
          if(v==null)return emptySizeDesign();
          if(!v||typeof v!=="object"||Array.isArray(v)||!Array.isArray(v.layers)||v.layers.length!==5)throw Error("size design");
          function rule(r){if(!r||typeof r!=="object"||!Number.isInteger(r.scale)||r.scale<25||r.scale>175||!Number.isInteger(r.spread)||r.spread<0||r.spread>150)throw Error("size rule");return {scale:r.scale,spread:r.spread};}
          return {global:rule(v.global),layers:v.layers.map(function(r){return r===null?null:rule(r);})};
        }
        state.sizeDesign=emptySizeDesign();
        function sizeDesignRecipe(){var s=state.sizeDesign;return s.global.scale!==100||s.global.spread!==100||s.layers.some(Boolean)?normalizeSizeDesign(s):undefined;}
        function sizeRule(layer,settings){var s=settings||state.sizeDesign;return Number.isInteger(layer)&&layer>=0&&layer<5?(s.layers[layer]||s.global):defaultSizeRule();}
        function sizeRadius(rule,u){return (.046+.022*(2*u-1)*rule.spread/100)*rule.scale/100;}
        function fitPieceRadius(p){var d=Math.hypot(p.x,p.y),max=1-p.r;if(d>max&&d>0){p.x*=max/d;p.y*=max/d;}}
        function resizeFragments(scope,prior){
          for(var i=0;i<5;i++){
            if(scope!=="all"&&Number(scope)!==i||tuneEnabled()&&!tuneMovable(i))continue;
            var a=sizeRule(i,prior),b=sizeRule(i);
            if(a.scale===b.scale&&a.spread===b.spread)continue;
            layerList(i).forEach(function(p,j){
              var u=a.spread?(.5+(p.r/(a.scale/100)-.046)/(.044*a.spread/100)):((j*37+11)%101)/100;
              p.r=sizeRadius(b,Math.max(0,Math.min(1,u)));fitPieceRadius(p);
            });
          }
        }
        function makePiece(second,forcedShape,layer) {
          var shapes = activeShapes();
          var shape = forcedShape || shapes[Math.floor(Math.random() * shapes.length)] || "circle";
          var palette=second?state.palette2:state.palette;
          // 欠片は鏡と鏡のあいだ（扇形のセル）の中でだけ生まれる
          var a = (Math.random() * 2 - 1) * sectorHalf(second ? state.segments2 : undefined) * 0.88;
          var d = 0.12 + Math.sqrt(Math.random()) * 0.72;
          return {
            x: Math.cos(a) * d, y: Math.sin(a) * d,
            vx: 0, vy: 0,
            r: sizeRadius(sizeRule(second?undefined:layer),Math.random()),
            shape: shape,
            mat: pickMaterial(shape,second?undefined:layer),
            color: fragmentColor(shape,second?undefined:layer,palette),
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 1.6,
            note: Math.floor(Math.random() * 6)
          };
        }
        function setCount(n) {
          var lists = [pieces, piecesBack, piecesMid, pieces4, pieces5, pieces2];
          n = Math.max(8, Math.min(56, Math.round(Number(n) || 26)));
          lists.forEach(function (list,i) {
            while (list.length < n) list.push(makePiece(list === pieces2,undefined,i));
            if (list.length > n) list.length = n;
          });
        }
        // 奇数分割は回転対称、偶数分割は交互の鏡映し。閉じた円周の継ぎ目を一致させる。
        function foldedAngle(phi, segs) {
          var count = segCountOf(segs), s = Math.PI * 2 / count;
          var period = count % 2 ? s : 2 * s;
          var t = (((phi + s / 2) % period) + period) % period;
          return (t > s ? period - t : t) - s / 2;
        }
        // 角度を扇形セルの中へ折り込む（分割数を変えたとき用）
        function foldPieceIntoSector(p, segs) {
          var d = Math.sqrt(p.x * p.x + p.y * p.y);
          if (d < 0.0001) { p.x = d; p.y = 0; return; } // 中心近傍でも扇形の中心線に収める。
          var phi = Math.atan2(p.y, p.x);
          var np = foldedAngle(phi, segs);
          p.x = Math.cos(np) * d;
          p.y = Math.sin(np) * d;
          if (Math.abs(np - phi) > 1e-8) {
            var a = np - phi, ca = Math.cos(a), sa = Math.sin(a);
            var vx = p.vx, vy = p.vy;
            p.vx = (vx * ca - vy * sa) * .4; p.vy = (vx * sa + vy * ca) * .4;
          }
        }


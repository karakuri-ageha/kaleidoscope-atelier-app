"use strict";
        /* 切り取り → 模様図鑑 */
        var shotsEl = document.getElementById("shots");
        var shotsEmpty = document.getElementById("shotsEmpty");
        var shotNameInput = document.getElementById("shotName");
        var bookFigures = new Map(), bookEpoch = 0, capturePending = false;
        var bookEntries = []; // 図鑑の中身（新しい順）。端末内ストレージへ保存される
        var LIGHT_WORD = { day: "白昼", morning: "朝凪", evening: "夕凪", candle: "灯影" };
        var NAME_VERBS = ["沈む", "巡る", "瞬く", "ほどける", "眠る", "漂う", "灯る"];
        function autoName() {
          var subj = state.palette.name;
          SEASONS.forEach(function (sn) { if (sn.name === subj) subj = sn.short; });
          var v = NAME_VERBS[Math.floor(Math.random() * NAME_VERBS.length)];
          var extra = state.layerCount >= 3 ? "の重なり" : (state.layerCount === 2 ? "の二重奏" : "");
          return LIGHT_WORD[state.light] + "に" + v + subj + extra;
        }
        /* ================= 鑑定（端末内計算のみ） ================= */
        // レシピデータから、使用色数・分割・層数・欠片数・染まりの広がりを測り、
        // 均整／色彩／深みの三軸と総合格付け、短い鑑定文を作る。乱数は使わないので同じ模様は同じ鑑定になる。
        function gradeOf(score) {
          if (score >= 85) return "S";
          if (score >= 70) return "A";
          if (score >= 55) return "B";
          if (score >= 40) return "C";
          return "D";
        }
        function appraiseData(data) {
          var fallback = { grade: "―", kin: "―", col: "―", dep: "―", text: "鑑定できませんでした。" };
          if (!data) return fallback;
          try {
            var pal = findPaletteByName(data.pal);
            var palColors = pal ? pal.colors : [];
            var lay = data.lay || (data.dbl ? 2 : 1);
            var layerKeys = ["front", "back", "mid", "l4", "l5"];
            var distinct = {}, total = 0, dyeSum = 0, dyeN = 0;
            for (var li = 0; li < Math.min(lay, 5); li++) {
              var arr = data[layerKeys[li]] || [];
              for (var pi = 0; pi < arr.length; pi++) {
                var a = arr[pi];
                var col = a[8] || palColors[a[4]] || null;
                if (!col) continue;
                distinct[col] = true;
                total++;
                var rgb = hexRGB(col);
                var rule=data.fragment&&fragmentRule(SHAPES[a[3]],li,data.fragment);
                var baseColors=rule?rule.colors:palColors;
                if (rgb && baseColors.length) {
                  var best = Infinity;
                  for (var ci = 0; ci < baseColors.length; ci++) {
                    var pr = hexRGB(baseColors[ci]);
                    if (!pr) continue;
                    var dd = Math.sqrt(Math.pow(rgb[0] - pr[0], 2) + Math.pow(rgb[1] - pr[1], 2) + Math.pow(rgb[2] - pr[2], 2));
                    if (dd < best) best = dd;
                  }
                  if (best !== Infinity) { dyeSum += best / 441.7; dyeN++; }
                }
              }
            }
            var distinctCount = Object.keys(distinct).length;
            var dyeAvg = dyeN ? dyeSum / dyeN : 0;
            var seg = recipeSegments(data);
            var sym = 45 + (Math.round(seg) === seg ? 20 : 0) + (Math.round(seg) % 2 === 0 ? 10 : 0) + Math.min(15, lay * 3) + Math.min(10, total / 8);
            var colScore = 30 + distinctCount * 4 + dyeAvg * 90;
            var depScore = 25 + lay * 12 + Math.min(20, total / 4) + dyeAvg * 60;
            function clamp100(v) { return Math.max(0, Math.min(100, Math.round(v))); }
            sym = clamp100(sym); colScore = clamp100(colScore); depScore = clamp100(depScore);
            var overall = gradeOf(Math.round((sym + colScore + depScore) / 3));
            var axes = [["均整", sym, "均整の取れた佇まい"], ["色彩", colScore, "色彩の冴え"], ["深み", depScore, "眺めるほどに増す深み"]];
            axes.sort(function (x, y) { return y[1] - x[1]; });
            var openers = { S: "工房の逸品。", A: "見事な一品。", B: "味わい深い一品。", C: "素朴な一品。", D: "荒削りな一品。", "―": "" };
            var text = (openers[overall] || "") + axes[0][2] + "が際立つ。";
            if (dyeAvg > 0.12) text += "染まりが程よく広がり、色に奥行きが出ている。";
            else if (dyeAvg > 0.04) text += "染まりは浅く、硝子本来の色が冴えている。";
            else text += "染まりはまだなく、澄んだ色合いのまま。";
            text += "（色数 " + distinctCount + " ・ 欠片 " + total + " 個）";
            return { grade: overall, kin: gradeOf(sym), col: gradeOf(colScore), dep: gradeOf(depScore), text: text };
          } catch (e) { return fallback; }
        }
        // 図鑑の1件を画面へ並べる（切り取り時と、保存からの復元時で共用）
        function addBookFigure(entry) {
          shotsEmpty.style.display = "none";
          var fig = document.createElement("figure");
          var btn = document.createElement("button");
          btn.type = "button";
          btn.title = entry.name + " を画像として保存";
          var img = document.createElement("img");
          img.loading = "lazy"; img.decoding = "async";
          img.alt = "万華鏡の模様「" + entry.name + "」";
          img.addEventListener("error",function(){img.alt="画像を表示できません（レシピは保持されています）";btn.title="画像データを表示できません。模様への復帰は可能です。";});
          var imageLease = bookImageLease(entry.img);
          img.src = imageLease.url;
          bookFigures.set(entry, function() { imageLease.release(); fig.remove(); });
          btn.appendChild(img);
          btn.addEventListener("click", function () {
            var a = document.createElement("a");
            var downloadLease = bookImageLease(entry.img);
            a.href = downloadLease.url;
            setTimeout(downloadLease.release, 1000);
            a.download = "万華鏡-" + entry.name.replace(/[\\/:*?\"<>|]/g, "_") + ((isBookBlob(entry.img) ? entry.img.type === "image/png" : entry.img.indexOf("data:image/png") === 0) ? ".png" : ".jpg");
            document.body.appendChild(a);
            a.click();
            a.remove();
          });
          var cap = document.createElement("figcaption");
          cap.textContent = entry.name;
          var meta = document.createElement("div");
          meta.className = "book-meta";
          meta.textContent = entry.meta;
          var back = document.createElement("button");
          back.type = "button";
          back.className = "book-load";
          back.textContent = "この模様に戻る";
          back.addEventListener("click", function () {
            try {
              applyRecipeData(entry.data);
              setRecipeCode(entry.code);
              recipeMsg.textContent = "図鑑の「" + entry.name + "」に戻りました。";
              ensureAudio(); chime(4, 0.4);
            } catch (e) { recipeMsg.textContent = "その模様は戻せませんでした。"; }
            poke();
          });
          // 鑑定：エントリに無ければその場で計算して持たせる（昔のエントリにも遡って付く）
          if (!entry.appraisal) { try { entry.appraisal = appraiseData(entry.data); } catch (e) { entry.appraisal = null; } }
          var apEl = null, apTextEl = null;
          if (entry.appraisal) {
            apEl = document.createElement("div");
            apEl.className = "book-appraisal";
            apEl.textContent = "鑑定 " + entry.appraisal.grade + "（均整 " + entry.appraisal.kin + " ・ 色彩 " + entry.appraisal.col + " ・ 深み " + entry.appraisal.dep + "）";
            apTextEl = document.createElement("div");
            apTextEl.className = "book-appraisal-text";
            apTextEl.textContent = entry.appraisal.text;
          }
          fig.appendChild(btn);
          fig.appendChild(cap);
          fig.appendChild(meta);
          if (apEl) fig.appendChild(apEl);
          if (apTextEl) fig.appendChild(apTextEl);
          fig.appendChild(back);
          var del = document.createElement("button");
          del.type = "button"; del.className = "book-load";
          del.textContent = "削除"; del.setAttribute("aria-label", entry.name + "を図鑑から削除");
          del.addEventListener("click", function () {
            if (!window.confirm("「" + entry.name + "」を図鑑から削除しますか？")) return;
            var idx = bookEntries.indexOf(entry);
            if (idx < 0) return;
            bookEntries.splice(idx, 1); markStorageDirty(); releaseBookFigure(entry); syncCaptureCount();
            shotsEmpty.style.display = bookEntries.length ? "none" : "";
            var deletionGeneration=storageGeneration;
            saveWorkspace("book-delete").then(function(ok){if(!ok&&storageSavedGeneration<deletionGeneration)storageMessage("図鑑の削除は端末保存未完了です。"+storageStatus.textContent);}); poke();
          });
          fig.appendChild(del);
          shotsEl.insertBefore(fig, shotsEl.firstChild);
        }
        function releaseBookFigure(entry) { var dispose = bookFigures.get(entry); if (dispose) dispose(); bookFigures.delete(entry); }
        function clearBookFigures() { bookFigures.forEach(function(dispose) { dispose(); }); bookFigures.clear(); }
        var bookPngCRC=null;
        function pngChunkCRC(raw,start,end){
          if(!bookPngCRC){bookPngCRC=new Uint32Array(256);for(var n=0;n<256;n++){var x=n;for(var k=0;k<8;k++)x=x&1?0xedb88320^(x>>>1):x>>>1;bookPngCRC[n]=x>>>0;}}
          var crc=0xffffffff;for(var i=start;i<end;i++)crc=bookPngCRC[(crc^raw.charCodeAt(i))&255]^(crc>>>8);return (crc^0xffffffff)>>>0;
        }
        // バックアップ取込時は構造検証に加えてブラウザ内でデコードする。
        async function decodeBookImage(src){
          if(typeof window.Image!=="function")throw Error("image decoder unavailable");
          var img=new window.Image();
          if(typeof img.decode==="function"){img.src=src;await img.decode();}
          else await new Promise(function(resolve,reject){img.onload=resolve;img.onerror=function(){reject(Error("invalid image"));};img.src=src;});
          if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth>4096||img.naturalHeight>4096||img.naturalWidth*img.naturalHeight>8000000)throw Error("image dimensions");
          return {width:img.naturalWidth,height:img.naturalHeight};
        }
        function validBookImage(img) {
          if (typeof img !== "string" || img.length > 3000000) return false;
          var m = /^data:image\/(jpeg|png);base64,([a-z0-9+/]+={0,2})$/i.exec(img);
          if(!m||m[2].length%4)return false;
          try {
            return validBookImageRaw(atob(m[2]), "image/" + m[1].toLowerCase());
          }catch(e){return false;}
        }
        function validBookImageRaw(raw,mime) {
          try {
            var n=raw.length;
            function byte(i){return raw.charCodeAt(i);}
            function u16(i){return byte(i)*256+byte(i+1);}
            function u32(i){return byte(i)*16777216+byte(i+1)*65536+byte(i+2)*256+byte(i+3);}
            function safeSize(w,h){return w>0&&h>0&&w<=4096&&h<=4096&&w*h<=8000000;}
            if(mime==="image/png"){
              if(n<45||raw.slice(0,8)!=="\x89PNG\r\n\x1a\n"||u32(8)!==13||raw.slice(12,16)!=="IHDR"||!safeSize(u32(16),u32(20)))return false;
              var pos=8,hasData=false;
              while(pos+12<=n){
                var len=u32(pos),type=raw.slice(pos+4,pos+8),end=pos+12+len;
                if(end>n||! /^[A-Za-z]{4}$/.test(type)||pngChunkCRC(raw,pos+4,end-4)!==u32(end-4))return false;
                if(type==="IHDR"&&pos!==8)return false;
                if(type==="IDAT"&&len>0)hasData=true;
                if(type==="IEND")return len===0&&hasData&&end===n;
                pos=end;
              }
              return false;
            }
            if(n<12||u16(0)!==0xffd8||u16(n-2)!==0xffd9)return false;
            var pos=2,hasFrame=false;
            while(pos<n-2){
              if(byte(pos++)!==255)return false;
              while(pos<n&&byte(pos)===255)pos++;
              var marker=byte(pos++);if(pos+2>n)return false;
              var len=u16(pos);if(len<2||pos+len>n-2)return false;
              if(marker===0xc0||marker===0xc1||marker===0xc2){
                if(len<8||!safeSize(u16(pos+5),u16(pos+3)))return false;
                hasFrame=true;
              }
              if(marker===0xda)return hasFrame&&pos+len<n-2;
              pos+=len;
            }
            return false;
          } catch(e) { return false; }
        }
        var CAPTURE_DEFAULT = {fit:"standard",size:"720",format:"jpeg",background:"dark",target:"all",quality:"screen"};
        var CAPTURE_KEY = "mangekyo-koubou:capture:v1";
        var captureFit=document.getElementById("captureFit"),captureSize=document.getElementById("captureSize"),captureFormat=document.getElementById("captureFormat"),captureBackground=document.getElementById("captureBackground"),captureStatus=document.getElementById("captureStatus"),captureOpenBook=document.getElementById("captureOpenBook"),captureTarget=document.getElementById("captureTarget"),captureQuality=document.getElementById("captureRenderQuality");
        function captureSettings(value) {
          value=value||{};
          return {fit:value.fit==="auto"?"auto":"standard",size:String(value.size)==="1024"?"1024":"720",format:value.format==="png"?"png":"jpeg",background:value.background==="transparent"?"transparent":"dark",target:value.target==="layers"||value.target==="composite"?value.target:"all",quality:value.quality==="high"?"high":"screen"};
        }
        function readCaptureSettings(){return captureSettings({fit:captureFit.value,size:captureSize.value,format:captureFormat.value,background:captureBackground.value,target:captureTarget.value,quality:captureQuality.value});}
        function syncCaptureSettings(value){captureFit.value=value.fit;captureSize.value=value.size;captureFormat.value=value.format;captureBackground.value=value.background;captureBackground.disabled=value.format!=="png";captureTarget.value=value.target;captureQuality.value=value.quality;syncCaptureTarget();}
        var savedCapture=CAPTURE_DEFAULT;
        try {savedCapture=captureSettings(JSON.parse(localStorage.getItem(CAPTURE_KEY)||"null"));} catch(e){}
        syncCaptureSettings(savedCapture);
        [captureFit,captureSize,captureFormat,captureBackground,captureTarget,captureQuality].forEach(function(el){el.addEventListener("change",function(){var value=readCaptureSettings();syncCaptureSettings(value);try{localStorage.setItem(CAPTURE_KEY,JSON.stringify(value));}catch(e){}});});
        function syncCaptureCount(){document.getElementById("captureCount").textContent=bookEntries.length+" / 24";}
        captureOpenBook.addEventListener("click",function(){
          navigateToolboxCategory("saved",false);
          var btn=document.getElementById("acc-btn-book");
          if(btn.getAttribute("aria-expanded")!=="true")btn.click();
          btn.focus();if(btn.scrollIntoView)btn.scrollIntoView({block:"nearest"});
        });
        // Bounds in CSS pixels. Circle radius includes the outermost rim stroke.
        function captureLayout(rects,settings) {
          var regions=rects.map(function(r,i){
            if(!(r.width>0&&r.height>0))throw new Error("empty canvas");
            var round=i>0||(!state.internal&&!splitActive()&&(tuneEnabled()||state.mirror!=="three"&&state.mirror!=="four"));
            var size=Math.min(r.width,r.height), circle=round?{x:r.width/2,y:r.height/2,r:(i>0?size*.44:R)+size*.029+1}:null;
            var x=0,y=0,right=r.width,bottom=r.height;
            if(settings.fit==="auto"&&circle){x=Math.max(0,circle.x-circle.r);y=Math.max(0,circle.y-circle.r);right=Math.min(r.width,circle.x+circle.r);bottom=Math.min(r.height,circle.y+circle.r);}
            else if(settings.fit==="auto"&&i===0&&!state.internal&&splitActive()){
              var rad=splitRadius()+size*.029+1, items=splitLayout();
              x=Math.max(0,Math.min.apply(null,items.map(function(it){return it.x*r.width-Math.max(rad,60);})));
              y=Math.max(0,Math.min.apply(null,items.map(function(it){return it.y*r.height-rad;})));
              right=Math.min(r.width,Math.max.apply(null,items.map(function(it){return it.x*r.width+Math.max(rad,60);})));
              bottom=Math.min(r.height,Math.max.apply(null,items.map(function(it){return it.y*r.height+Math.max(rad,splitRadius()+30);})));
            }
            return {x:r.left+x,y:r.top+y,w:right-x,h:bottom-y,localX:x,localY:y,rect:r,circle:circle};
          });
          var left=Math.min.apply(null,regions.map(function(r){return r.x;})),top=Math.min.apply(null,regions.map(function(r){return r.y;}));
          var right=Math.max.apply(null,regions.map(function(r){return r.x+r.w;})),bottom=Math.max.apply(null,regions.map(function(r){return r.y+r.h;}));
          var width=right-left,height=bottom-top,max=Math.max(width,height);
          if(!(width>0&&height>0))throw new Error("empty bounds");
          var size=Number(settings.size), pad=settings.fit==="auto"?max*.05:0,scale=size/(max+2*pad);
          var outW=settings.fit==="auto"?Math.max(1,Math.round((width+2*pad)*scale)):size,outH=settings.fit==="auto"?Math.max(1,Math.round((height+2*pad)*scale)):size;
          return {regions:regions,width:outW,height:outH,scale:scale,left:left,top:top,offsetX:(outW-width*scale)/2,offsetY:(outH-height*scale)/2};
        }
        function captureFourAvailable(){return state.layerCount===4&&splitActive()&&!state.internal;}
        function syncCaptureTarget(){
          var active=captureFourAvailable(),el=document.getElementById("captureFourOptions");
          el.hidden=!active;captureTarget.disabled=!active;
        }
        function captureFourLayout(settings){
          var layers=settings.target==="layers",size=Number(settings.size),pad=size*(settings.fit==="auto"?.0455:.10),gap=layers?size*.035:0;
          var cell=(size-2*pad-gap)/(layers?2:1),originalSize=Math.min(W,H),originalRadius=splitRadius();
          // Fit the whole rim, including its stroke and a small antialias allowance.
          var factor=(cell/2)/(originalRadius+originalSize*.029+1);
          var items=splitLayout().filter(function(it){return layers?it.layer>=0:it.layer<0;});
          return {size:size,factor:factor,originalSize:originalSize,originalRadius:originalRadius,items:items.map(function(it,i){
            return {layer:it.layer,originalX:it.x*W,originalY:it.y*H,x:layers?pad+cell/2+(i%2)*(cell+gap):size/2,y:layers?pad+cell/2+Math.floor(i/2)*(cell+gap):size/2,outer:cell/2};
          })};
        }
        function captureFourImage(settings,off,oc){
          var layout=captureFourLayout(settings),size=layout.size,f=layout.factor;
          if(!(f>0&&Number.isFinite(f)))throw new Error("empty layout");
          // Redraw each scope separately: a crop of the live canvas could contain a neighbour's rim or label.
          var source=document.createElement("canvas");source.width=size;source.height=size;
          var sc=source.getContext("2d");if(!sc)throw new Error("canvas context");
          layout.items.forEach(function(it){
            sc.save();
            try{
              sc.beginPath();sc.arc(it.x,it.y,it.outer,0,Math.PI*2);sc.clip();
              render(sc,layout.originalSize*f,it.x,it.y,layout.originalRadius*f,it.layer);
              // Match the spatial illumination of the original split view.
              sc.setTransform(f,0,0,f,it.x-it.originalX*f,it.y-it.originalY*f);
              applyLight(sc,W,H);
            }finally{sc.restore();}
          });
          postOpticalBloom(sc,size,size); // 画面と同じ設定でも有効な演出は再現する。
          gradeCaptureRegion(oc,source,0,0,size,size);
        }
        
        /* 撮影時にだけ作品を再描画。画質/FPS/作品データは一切変更しない。 */
        function captureHighSource(index,source,scale){
          var box=source.getBoundingClientRect(),w=box.width,h=box.height;
          if(!(w>0&&h>0))throw new Error("empty capture rect");
          var factor=Math.min(2.4,Math.max(1,scale*1.5),4096/Math.max(w,h),Math.sqrt(6000000/(w*h)));
          if(!(factor>0&&Number.isFinite(factor)))throw new Error("capture size");
          var img=document.createElement("canvas");img.width=Math.max(1,Math.round(w*factor));img.height=Math.max(1,Math.round(h*factor));
          var c=img.getContext("2d");if(!c)throw new Error("canvas context");
          c.setTransform(img.width/w,0,0,img.height/h,0,0);
          if(index===0){
            if(state.internal)renderInternal(c);
            else if(splitActive()){renderSplit(c);applyLight(c,W,H);}
            else if(!tuneEnabled()&&(state.mirror==="three"||state.mirror==="four")){renderTiles(c,CX,CY,W/2,H/2);applyLight(c,W,H);}
            else{render(c,Math.min(W,H),CX,CY,R);applyLight(c,W,H);}
            postOpticalBloom(c,w,h);
          }else{
            var oldPieces=pieces,oldSegments=state.segments,oldPalette=state.palette,oldLayers=state.layerCount,oldRot=state.viewRot,oldMirror=state.mirror;
            pieces=pieces2;state.segments=state.segments2;state.palette=state.palette2;state.layerCount=1;state.viewRot=viewRot2;state.mirror="two";
            try{
              render(c,Math.min(w,h),w/2,h/2,Math.min(w,h)*.44,-1);
              applyLight(c,w,h);postOpticalBloom(c,w,h);
            }finally{
              pieces=oldPieces;state.segments=oldSegments;state.palette=oldPalette;state.layerCount=oldLayers;state.viewRot=oldRot;state.mirror=oldMirror;
            }
          }
          return img;
        }

        function captureImage(settings){
          var experimental=expSettings.enabled,engine=renderEngineActive;
          function unchanged(){return (!experimental||expSettings.enabled)&&engine===renderEngineActive;}
          try{var result=captureImageOnce(settings);if(unchanged())return result;}
          catch(e){if(unchanged())throw e;}
          drawScene(0);return captureImageOnce(settings);
        }
        function captureImageOnce(settings){
          var priorOpticalTier=captureOpticOverride;
          if(settings.quality==="high")captureOpticOverride=3;
          try{
          var captures=state.compare&&!splitActive()&&!state.internal?[canvas,canvas2]:[canvas];
          var target=captureFourAvailable()?settings.target:"all",special=target==="layers"||target==="composite";
          var layout=special?{width:Number(settings.size),height:Number(settings.size)}:captureLayout(captures.map(function(c){return c.getBoundingClientRect();}),settings);
          var off=document.createElement("canvas");off.width=layout.width;off.height=layout.height;
          var oc=off.getContext("2d"),transparent=settings.format==="png"&&settings.background==="transparent";
          if(!oc)throw new Error("canvas context");
          if(!transparent){oc.fillStyle="#0a0906";oc.fillRect(0,0,off.width,off.height);}
          if(special)captureFourImage(settings,off,oc);
          else layout.regions.forEach(function(r,i){
            var scale=layout.scale,c=settings.quality==="high"?captureHighSource(i,captures[i],scale):captures[i];
            if(!(c.width>0&&c.height>0))throw new Error("empty source");
            var dx=layout.offsetX+(r.x-layout.left)*scale,dy=layout.offsetY+(r.y-layout.top)*scale;
            var sx=c.width/r.rect.width,sy=c.height/r.rect.height;
            var crop={x:r.localX*sx,y:r.localY*sy,w:r.w*sx,h:r.h*sy};
            oc.save();
            try{
              if(r.circle&&(transparent||settings.fit==="auto")){oc.beginPath();oc.arc(dx+(r.circle.x-r.localX)*scale,dy+(r.circle.y-r.localY)*scale,r.circle.r*scale,0,Math.PI*2);oc.clip();}
              gradeCaptureRegion(oc,c,dx,dy,r.w*scale,r.h*scale,crop);
            }finally{oc.restore();}
          });
          var mime=settings.format==="png"?"image/png":"image/jpeg";
          var image;
          if (typeof off.toBlob === "function") image = new Promise(function(resolve,reject) {
            off.toBlob(function(blob) { if (!blob || blob.type !== mime) { reject(Error("invalid image")); return; } inspectBookBlob(blob).then(function() { resolve(blob); },reject); },mime,.85);
          });
          else image=off.toDataURL(mime,.85);
          if(typeof image === "string" && (!validBookImage(image)||image.indexOf("data:"+mime+";base64,")!==0))throw new Error(image.length>3000000?"image too large":"invalid image");
          return {image:image,width:off.width,height:off.height,target:target};
          }finally{captureOpticOverride=priorOpticalTier;}
        }
        document.getElementById("captureBtn").addEventListener("click", function () {
          if (capturePending || workspaceStorageFrozen()) return;
          if (bookEntries.length >= 24) {
            if (!window.confirm("図鑑が24件いっぱいです。最も古い作品と入れ替えますか？")) return;
          }
          var entry;
          try {
          if (!drawScene(0)) throw new Error("empty canvas");
          var settings=readCaptureSettings(), result=captureImage(settings);
          var name = shotNameInput.value.trim() || autoName();
          var data = validateRecipeData(JSON.parse(JSON.stringify(makeRecipeData())));
          var image=result.image;
          var now = new Date();
          var dateStr = now.getFullYear() + "/" + (now.getMonth() + 1) + "/" + now.getDate() + " " + ("0" + now.getHours()).slice(-2) + ":" + ("0" + now.getMinutes()).slice(-2);
          // 描画・レシピ・名前・メタ情報を最初のawaitより前に確保する。
          entry = {
            name: name,
            date: dateStr,
            meta: dateStr + " ・ " + state.layerCount + "層" + (splitActive() ? "・分割" : "・重ね") + " ・ " + LIGHT_NAMES[state.light] + " ・ " + MIRROR_NAMES[state.mirror] + " ・ " + result.width + "×" + result.height + " " + settings.format.toUpperCase() + (settings.quality==="high"?" ・ 高品質再描画":"") + (captureFourAvailable() ? " ・ " + ({all:"4層＋合成",layers:"各層のみ",composite:"合成のみ"}[result.target]) : ""),
            img: image,
            code: codeFromData(data),
            data: data,
            appraisal: appraiseData(data)
          };
          } catch (e) { if(result && result.image && typeof result.image.catch === "function") result.image.catch(function() {}); var msg=e.message==="image too large"?"画像が保存上限を超えました。720pxまたはJPEGを選んでください。図鑑には追加していません。":"模様の画像を生成できなかったため、図鑑には追加していません。";captureStatus.textContent=msg;storageMessage(msg);return; }
          var epoch = bookEpoch, originalName = shotNameInput.value;
          function captureFailed(e) { var msg=e.message==="image too large"?"画像が保存上限を超えました。720pxまたはJPEGを選んでください。図鑑には追加していません。":"模様の画像を生成できなかったため、図鑑には追加していません。"; captureStatus.textContent=msg; storageMessage(msg); }
          function record(image) {
          if (bookEpoch !== epoch || workspaceStorageFrozen()) { captureStatus.textContent="撮影中に作品の置き換えが始まったため、図鑑への追加を取りやめました。"; return; }
          entry.img = image;
          if (isBookBlob(image) || typeof storageBackend!=="undefined" && storageBackend==="indexeddb") { entry.id = workspaceRecordId(); entry.imageId = workspaceRecordId(); }
          try { addBookFigure(entry); } catch(e) { releaseBookFigure(entry); throw e; }
          state.shotCount++; if (shotNameInput.value === originalName) shotNameInput.value = "";
          bookEntries.unshift(entry); markStorageDirty();
          while (bookEntries.length > 24) {
            releaseBookFigure(bookEntries.pop());
          }
          syncCaptureCount();captureOpenBook.hidden=false;
          var saved=saveWorkspace("capture");
          captureStatus.textContent="図鑑に記録しました：「"+entry.name+"」 "+result.width+"×"+result.height+" "+settings.format.toUpperCase()+"（端末保存を確認中）";
          function notice(ok){if(bookEntries.indexOf(entry)===-1)return;captureStatus.textContent="図鑑に記録しました：「"+entry.name+"」 "+result.width+"×"+result.height+" "+settings.format.toUpperCase()+(ok?"（端末保存済み）":"（端末保存未完了・バックアップ推奨）");}
          saved.then(notice);
          ensureAudio(); chime(5, 0.5);
          poke();
          }
          if (image && typeof image.then === "function") {
            capturePending = true; document.getElementById("captureBtn").disabled = true; captureStatus.textContent = "撮影した模様を画像にしています…";
            image.then(record,captureFailed).catch(captureFailed).finally(function() { capturePending = false; document.getElementById("captureBtn").disabled = false; });
          } else { try { record(image); } catch(e) { captureFailed(e); } }
        });
        /* ドラッグでかき混ぜる／タップで弾ける */
        var dragging = false, lastPX = 0, lastPY = 0, downAt = 0, downX = 0, downY = 0, pointerId1 = null, shelfSwipe1 = false;
        function shelfSwipeMode() {
          return document.body.classList.contains("shelf-focus") && shelf.some(function (item) { return !!item; });
        }
        // 表示の逆変換。タイルの反転、各層の回転、先細り鏡の半径変形も戻す。
        function pointerTargets(e, second) {
          var rect = (second ? canvas2 : canvas).getBoundingClientRect();
          var x = e.clientX - rect.left, y = e.clientY - rect.top;
          if (!(rect.width > 0 && rect.height > 0) || x < 0 || y < 0 || x > rect.width || y > rect.height) return [];
          var g = {x: CX, y: CY, rad: R, layer: -1}, sx = 1, sy = 1;
          if (second) g = {x: rect.width / 2, y: rect.height / 2, rad: Math.min(rect.width, rect.height) * .44, layer: 0};
          else if (state.internal) g = Object.assign({layer: -1}, internalGeometry());
          else if (splitActive()) {
            var rad = splitRadius(), best = Infinity, selected = null;
            splitLayout().forEach(function (it) {
              var cx = it.x * W, cy = it.y * H, d = Math.hypot(x - cx, y - cy);
              if (d <= rad && d < best) { best = d; selected = {x: cx, y: cy, rad: rad, layer: it.layer}; }
            });
            if (!selected) return []; g = selected;
          } else if (!tuneEnabled() && (state.mirror === "three" || state.mirror === "four")) {
            var tile = tileGeometry(CX, CY, W / 2, H / 2), col = Math.floor((x - tile.x) / tile.size), row = Math.floor((y - tile.y) / tile.size);
            sx = col % 2 ? -1 : 1; sy = row % 2 ? -1 : 1;
            g = {x: tile.x + (col + .5) * tile.size, y: tile.y + (row + .5) * tile.size, rad: tile.rad, layer: -1};
          }
          if (!(g.rad > 0)) return [];
          var px = (x - g.x) / g.rad * sx, py = (y - g.y) / g.rad * sy, d = Math.hypot(px, py);
          if (d > 1) return [];
          if (!second && state.internal && Math.abs(Math.atan2(py, px)) > sectorHalf()) g.layer = 0;
          var warp = !second && state.mirror === "taper";
          var targets = [], first = g.layer < 0 ? 0 : g.layer, last = g.layer < 0 ? state.layerCount - 1 : g.layer;
          for (var i = first; i <= last; i++) {
            if(!second&&tuneEnabled()&&!tuneMovable(i))continue;
            var angle = second ? viewRot2 : state.internal ? 0 : layerDrawAngle(i);
            var segs = second ? state.segments2 : primarySegments(), span = Math.PI * 2 / segs;
            var phi = Math.atan2(py, px) - angle, sector = Math.floor((phi + span / 2) / span);
            var flip = segs % 2 === 0 && Math.abs(sector % 2) === 1 ? -1 : 1;
            var local = (phi - sector * span) * flip;
            var radius = warp ? Math.pow(d / .99, 1 / .7) : d;
            if (radius > 1 + 1e-8) continue;
            targets.push({x: Math.cos(local) * radius, y: Math.sin(local) * radius, list: second ? pieces2 : layerList(i), layer: i,
              rad: g.rad, angle: angle + sector * span, flip: flip, sx: sx, sy: sy, warp: warp, distance: d});
          }
          return targets;
        }
        function localMotion(target, dx, dy) {
          var ca = Math.cos(-target.angle), sa = Math.sin(-target.angle);
          var x = dx * target.sx / target.rad, y = dy * target.sy / target.rad;
          var lx = x * ca - y * sa, ly = (x * sa + y * ca) * target.flip;
          if (target.warp && target.distance > 1e-6) {
            var radius = Math.hypot(target.x, target.y), ux = target.x / radius, uy = target.y / radius;
            var radial = lx * ux + ly * uy, tangential = -lx * uy + ly * ux;
            var scale = radius / target.distance;
            lx = (radial / .7 * ux - tangential * uy) * scale;
            ly = (radial / .7 * uy + tangential * ux) * scale;
          }
          return {x: lx, y: ly};
        }
        function stirTargets(targets, dx, dy) {
          targets.forEach(function (pos) {
            var motion = localMotion(pos, dx, dy);
            pos.list.forEach(function (p) {
              var ddx = p.x - pos.x, ddy = p.y - pos.y, d2 = ddx * ddx + ddy * ddy;
              if (d2 < .16) {
                var f = (.16 - d2) / .16;
                p.vx += motion.x * 14 * f; p.vy += motion.y * 14 * f;
                p.vr += (Math.random() - .5) * 2 * f;
              }
            });
          });
        }
        function tapTargets(targets, palette) {
          var hit = false;
          targets.forEach(function (pos) {
            pos.list.forEach(function (p) {
              var ddx = p.x - pos.x, ddy = p.y - pos.y, d = Math.hypot(ddx, ddy);
              if (d < .3) {
                hit = true;
                var f = (.3 - d) / .3;
                p.vx += ddx / (d + .05) * f * 1.6 + (Math.random() - .5) * .5;
                p.vy += ddy / (d + .05) * f * 1.6 + (Math.random() - .5) * .5;
                p.vr += (Math.random() - .5) * 7; chime(p.note, .5, palette);
              }
            });
          });
          return hit;
        }
        canvas.addEventListener("pointerdown", function (e) {
          if (titleActive || dragging || R <= 0 || (e.button != null && e.button !== 0)) return;
          pointerId1 = e.pointerId; shelfSwipe1 = shelfSwipeMode();
          ensureAudio();
          dragging = true; downAt = performance.now();
          downX = e.clientX; downY = e.clientY;
          lastPX = e.clientX; lastPY = e.clientY;
          try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
          poke();
        });
        canvas.addEventListener("pointermove", function (e) {
          if (titleActive || !dragging || e.pointerId !== pointerId1 || R <= 0 || shelfSwipe1) return;
          var dx = e.clientX - lastPX, dy = e.clientY - lastPY;
          lastPX = e.clientX; lastPY = e.clientY;
          var targets = pointerTargets(e, false);
          if (!targets.length) return;
          stirTargets(targets, dx, dy);
          if (!state.parlor && !state.internal) {
            var turn = dx / targets[0].rad * .15;
            var layer = splitActive() && targets.length === 1 ? targets[0].layer : 0;
            if(tuneEnabled()){state.tune.angles[tuneCurrent()]+=turn;syncTuneAngle();}
            else if (layer === 1) state.backRot += turn;
            else if (layer === 2) state.midRot += turn;
            else if (layer === 3) state.rot4 += turn;
            else if (layer === 4) state.rot5 += turn;
            else {
              state.viewRot += turn;
              if (splitActive() && targets.length === 1) { state.backRot -= turn; state.midRot -= turn; state.rot4 -= turn; state.rot5 -= turn; }
            }
          }
          poke();
        });
        function endPointer(e) {
          if (!dragging || e.pointerId !== pointerId1) return;
          var swipeMode = shelfSwipe1;
          dragging = false; pointerId1 = null; shelfSwipe1 = false;
          if (titleActive || R <= 0) return;
          var moved = Math.hypot(e.clientX - downX, e.clientY - downY);
          var swipeX = e.clientX - downX, swipeY = e.clientY - downY;
          if (swipeMode && shelfSwipeMode() && Math.abs(swipeX) > 70 && Math.abs(swipeX) > Math.abs(swipeY) * 1.6) {
            cycleShelf(swipeX < 0 ? 1 : -1);
            poke();
            return;
          }
          if (moved < 6 && performance.now() - downAt < 300) {
            var targets = pointerTargets(e, false);
            if (targets.length && !tapTargets(targets) && !splitActive() && !state.internal) { state.spinBoost = Math.min(1, state.spinBoost + .35); chime(1, .3); }
          }
          poke();
        }
        canvas.addEventListener("pointerup", endPointer);
        function cancelPointer1(e) { if (e.pointerId === pointerId1) { dragging = false; pointerId1 = null; shelfSwipe1 = false; } }
        canvas.addEventListener("pointercancel", cancelPointer1);
        canvas.addEventListener("lostpointercapture", cancelPointer1);

        /* 二の筒の上でも、ドラッグでかき混ぜ／タップで弾ける */
        var dragging2 = false, last2X = 0, last2Y = 0, down2At = 0, down2X = 0, down2Y = 0, pointerId2 = null, shelfSwipe2 = false;
        canvas2.addEventListener("pointerdown", function (e) {
          if (titleActive || dragging2 || (e.button != null && e.button !== 0)) return;
          pointerId2 = e.pointerId; shelfSwipe2 = shelfSwipeMode();
          ensureAudio();
          dragging2 = true; down2At = performance.now();
          down2X = e.clientX; down2Y = e.clientY;
          last2X = e.clientX; last2Y = e.clientY;
          try { canvas2.setPointerCapture(e.pointerId); } catch (err) { /* 掴めなくても操作は続ける */ }
          poke();
        });
        canvas2.addEventListener("pointermove", function (e) {
          if (titleActive || !dragging2 || e.pointerId !== pointerId2 || shelfSwipe2) return;
          var dx = e.clientX - last2X, dy = e.clientY - last2Y;
          last2X = e.clientX; last2Y = e.clientY;
          var targets = pointerTargets(e, true);
          if (!targets.length) return;
          stirTargets(targets, dx, dy);
          viewRot2 += dx / targets[0].rad * .15;
          poke();
        });
        canvas2.addEventListener("pointerup", function (e) {
          if (!dragging2 || e.pointerId !== pointerId2) return;
          var swipeMode = shelfSwipe2;
          dragging2 = false; pointerId2 = null; shelfSwipe2 = false;
          if (titleActive) return;
          var swipeX = e.clientX - down2X, swipeY = e.clientY - down2Y;
          if (swipeMode && shelfSwipeMode() && Math.abs(swipeX) > 70 && Math.abs(swipeX) > Math.abs(swipeY) * 1.6) {
            cycleShelf(swipeX < 0 ? 1 : -1); poke(); return;
          }
          var moved = Math.hypot(e.clientX - down2X, e.clientY - down2Y);
          if (moved < 6 && performance.now() - down2At < 300) {
            tapTargets(pointerTargets(e, true), state.palette2);
          }
          poke();
        });
        function cancelPointer2(e) { if (e.pointerId === pointerId2) { dragging2 = false; pointerId2 = null; shelfSwipe2 = false; } }
        canvas2.addEventListener("pointercancel", cancelPointer2);
        canvas2.addEventListener("lostpointercapture", cancelPointer2);

        // 表示モードを切り替えるときに進行中のジェスチャーを破棄する。
        function cancelWorkshopPointers() {
          var p1 = pointerId1, p2 = pointerId2;
          dragging = dragging2 = shelfSwipe1 = shelfSwipe2 = false;
          pointerId1 = pointerId2 = null;
          try { if (p1 !== null && canvas.hasPointerCapture(p1)) canvas.releasePointerCapture(p1); } catch (e) {}
          try { if (p2 !== null && canvas2.hasPointerCapture(p2)) canvas2.releasePointerCapture(p2); } catch (e) {}
        }

        /* 道具箱の表示設定（作品とは別に端末保存） */
        var TOOLBOX_KEY="mangekyo-koubou:toolbox:v1";
        function normalizeToolbox(v){
          v=v||{};return {width:Number.isFinite(v.width)?Math.max(280,Math.min(900,Math.round(v.width/10)*10)):620,mode:["always","auto","manual"].indexOf(v.mode)>=0?v.mode:"always",delay:[5,10,30,45,60,120].indexOf(v.delay)>=0?v.delay:45,effect:["fade","slide","instant"].indexOf(v.effect)>=0?v.effect:"fade"};
        }
        var toolboxSettings=normalizeToolbox(null),toolboxPanel=document.getElementById("workshopPanel"),toolboxResize=document.getElementById("toolboxResize"),toolboxShow=document.getElementById("toolboxShow"),toolboxHideTimer=null,idleTimer=null,toolboxDrag=null,toolboxHeld=false;
        try{toolboxSettings=normalizeToolbox(JSON.parse(localStorage.getItem(TOOLBOX_KEY)||"null"));}catch(e){}
        function toolboxMobile(){return !!(window.matchMedia&&window.matchMedia("(max-width: 760px)").matches);}
        function toolboxMax(){return Math.max(280,Math.min(900,Math.floor((window.innerWidth||1600)*.5/10)*10));}
        function toolboxWidth(){return Math.min(toolboxMax(),toolboxSettings.width);}
        function syncToolbox(){
          var w=toolboxWidth(),mobile=toolboxMobile(),wide=!mobile&&w>=560;
          var layout=document.getElementById("workshopLayout");
          if(layout.style.setProperty)layout.style.setProperty("--toolbox-width",w+"px");
          toolboxPanel.classList.toggle("toolbox-wide",wide);
          document.getElementById("toolboxVal").textContent=mobile?"1列":wide?"ワイド":"コンパクト";
          var width=document.getElementById("toolboxWidth");width.max=String(toolboxMax());width.value=String(w);width.disabled=mobile;
          document.getElementById("toolboxWidthVal").textContent=w+" px";
          toolboxResize.setAttribute("aria-valuenow",String(w));toolboxResize.setAttribute("aria-valuemax",String(toolboxMax()));
          document.getElementById("toolboxCompact").setAttribute("aria-pressed",String(!wide));
          document.getElementById("toolboxWide").setAttribute("aria-pressed",String(wide));
          document.getElementById("toolboxMode").value=toolboxSettings.mode;
          document.getElementById("toolboxDelay").value=String(toolboxSettings.delay);
          document.getElementById("toolboxEffect").value=toolboxSettings.effect;
          document.getElementById("toolboxDelay").disabled=document.getElementById("toolboxEffect").disabled=toolboxSettings.mode!=="auto";
          resize();
          if(typeof syncSettingsLayout==="function")syncSettingsLayout();
          if(typeof queueSettingsUpdate==="function")queueSettingsUpdate();
        }
        function saveToolbox(){
          try{localStorage.setItem(TOOLBOX_KEY,JSON.stringify(toolboxSettings));document.getElementById("toolboxStatus").textContent="";}catch(e){document.getElementById("toolboxStatus").textContent="端末への設定保存ができませんでした。";}
        }
        function toolboxAvailable(){return !(typeof titleActive!=="undefined"&&titleActive)&&!document.body.classList.contains("shelf-focus");}
        function toolboxShowNow(){
          if(toolboxHideTimer!==null){clearTimeout(toolboxHideTimer);toolboxHideTimer=null;}
          var changed=document.body.classList.contains("toolbox-hidden");
          document.body.classList.remove("toolbox-hidden");document.body.classList.remove("toolbox-hiding");document.body.classList.remove("toolbox-slide");document.body.classList.remove("idle");
          var restoreFocus=document.activeElement===toolboxShow;toolboxPanel.inert=false;toolboxResize.inert=false;toolboxShow.hidden=true;if(restoreFocus)document.getElementById("acc-btn-toolbox").focus();
          if(changed){resize();frameDirty=true;}
        }
        function toolboxHideNow(effect,focusReturn){
          if(!toolboxAvailable())return;
          if(typeof closeCurrentSettings==="function")closeCurrentSettings(false);
          if(idleTimer!==null){clearTimeout(idleTimer);idleTimer=null;}
          if(toolboxHideTimer!==null)clearTimeout(toolboxHideTimer);
          toolboxPanel.inert=true;toolboxResize.inert=true;
          function finish(){toolboxHideTimer=null;document.body.classList.remove("toolbox-hiding");document.body.classList.add("toolbox-hidden");toolboxShow.hidden=false;resize();frameDirty=true;if(focusReturn)toolboxShow.focus();}
          var reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          if(effect==="instant"||reduced)finish();
          else{document.body.classList.toggle("toolbox-slide",effect==="slide");document.body.classList.add("toolbox-hiding");toolboxHideTimer=setTimeout(finish,650);}
        }
        function scheduleToolbox(){
          if(idleTimer!==null)clearTimeout(idleTimer);idleTimer=null;
          if(toolboxSettings.mode!=="auto"||!toolboxAvailable()||(typeof settingsOpen!=="undefined"&&settingsOpen)||document.body.classList.contains("toolbox-hidden")||document.body.classList.contains("toolbox-hiding"))return;
          idleTimer=setTimeout(function(){
            idleTimer=null;
            var f=document.activeElement,editing=f&&(f.tagName==="TEXTAREA"||f.tagName==="INPUT"&&["text","search","number","color","password","email","url","tel"].indexOf(f.getAttribute("type")||"text")>=0);
            if(toolboxHeld||toolboxDrag||dragging||dragging2||editing){scheduleToolbox();return;}
            toolboxHideNow(toolboxSettings.effect);
          },toolboxSettings.delay*1000);
        }
        function setToolboxWidth(v,save,preferred){toolboxSettings.width=Math.max(280,Math.min(preferred?900:toolboxMax(),Math.round(v/10)*10));syncToolbox();if(save)saveToolbox();scheduleToolbox();}
        document.getElementById("toolboxCompact").addEventListener("click",function(){setToolboxWidth(322,true,true);});
        document.getElementById("toolboxWide").addEventListener("click",function(){setToolboxWidth(620,true,true);});
        document.getElementById("toolboxWidth").addEventListener("input",function(){setToolboxWidth(Number(this.value),true);});
        ["toolboxMode","toolboxDelay","toolboxEffect"].forEach(function(id){document.getElementById(id).addEventListener("change",function(){var key={toolboxMode:"mode",toolboxDelay:"delay",toolboxEffect:"effect"}[id];toolboxSettings[key]=key==="delay"?Number(this.value):this.value;toolboxSettings=normalizeToolbox(toolboxSettings);syncToolbox();saveToolbox();scheduleToolbox();});});
        document.getElementById("toolboxHide").addEventListener("click",function(){toolboxHideNow(toolboxSettings.effect,true);});
        toolboxShow.addEventListener("click",function(){toolboxShowNow();scheduleToolbox();document.getElementById("acc-btn-toolbox").focus();});
        toolboxResize.addEventListener("pointerdown",function(e){if(toolboxMobile()||e.button!==0)return;toolboxDrag={id:e.pointerId,x:e.clientX,width:toolboxWidth()};try{toolboxResize.setPointerCapture(e.pointerId);}catch(err){}if(e.preventDefault)e.preventDefault();});
        toolboxResize.addEventListener("pointermove",function(e){if(toolboxDrag&&e.pointerId===toolboxDrag.id)setToolboxWidth(toolboxDrag.width+toolboxDrag.x-e.clientX,false);});
        function endToolboxDrag(e){if(toolboxDrag&&e.pointerId===toolboxDrag.id){toolboxDrag=null;saveToolbox();scheduleToolbox();}}
        ["pointerup","pointercancel","lostpointercapture"].forEach(function(k){toolboxResize.addEventListener(k,endToolboxDrag);});
        toolboxResize.addEventListener("keydown",function(e){if(e.key==="ArrowLeft"||e.key==="ArrowRight"||e.key==="Home"||e.key==="End"){setToolboxWidth(e.key==="Home"?280:e.key==="End"?toolboxMax():toolboxWidth()+(e.key==="ArrowLeft"?20:-20),true);if(e.preventDefault)e.preventDefault();}});
        window.addEventListener("resize",function(){syncToolbox();scheduleToolbox();});
        window.addEventListener("pointerdown",function(){toolboxHeld=true;},true);
        ["pointerup","pointercancel","blur"].forEach(function(k){window.addEventListener(k,function(){toolboxHeld=false;scheduleToolbox();},true);});
        window.addEventListener("pointermove",function(e){
          if(toolboxAvailable()&&toolboxSettings.mode==="auto"&&(document.body.classList.contains("toolbox-hidden")||document.body.classList.contains("toolbox-hiding"))&&!toolboxMobile()&&e.clientX>=((window.innerWidth||1600)-20))toolboxShowNow();
          scheduleToolbox();
        });
        window.addEventListener("keydown",function(e){if(e.key==="Escape"&&(document.body.classList.contains("toolbox-hidden")||document.body.classList.contains("toolbox-hiding"))){toolboxShowNow();scheduleToolbox();}});
        function poke() {
          syncCellSelection();
          frameDirty = true;
          if (typeof saveDirty !== "undefined") markStorageDirty();
          if (typeof frameFailed !== "undefined" && frameFailed) { frameFailed = false; refreshStatus(); }
          scheduleToolbox();
          if(typeof queueSettingsUpdate==="function")queueSettingsUpdate();
        }
        window.addEventListener("pointerdown", poke, true);
        window.addEventListener("keydown", poke);
        toolboxPanel.addEventListener("scroll",poke,{passive:true});
        toolboxPanel.addEventListener("focusin",poke);
        toolboxPanel.addEventListener("input",scheduleToolbox);
        syncToolbox();


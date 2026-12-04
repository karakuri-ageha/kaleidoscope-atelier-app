"use strict";

        /* 光の表情・演出詳細は作品データから独立した端末固有の設定 */
        var OPTICS_KEY="mangekyo-koubou:optics:v1";
        var OPTIC_DEFAULT={"mode":"harmony","natural":75,"fantasy":55,"glass":65,"sparkle":55,"bloom":40,"dispersion":35,"mirror":45,"caustics":40,"depth":50,"auto":false,"manualMode":false,"manualEffects":[]};
        var opticSettings=Object.assign({},OPTIC_DEFAULT),opticPerfDrop=0,captureOpticOverride=null;
        var OPTIC_SLIDERS=["natural","fantasy","glass","sparkle","bloom","dispersion","mirror","caustics","depth"];
        var OPTIC_TIERS={glass:1,sparkle:2,bloom:2,dispersion:2,mirror:2,caustics:3,depth:3};
        var OPTIC_EFFECTS=Object.keys(OPTIC_TIERS);
        function normalizeOptics(raw){
          var out=Object.assign({},OPTIC_DEFAULT);
          if(!raw||typeof raw!=="object"||Array.isArray(raw))return out;
          if(["natural","fantasy","harmony","custom"].indexOf(raw.mode)>=0)out.mode=raw.mode;
          OPTIC_SLIDERS.forEach(function(k){if(Number.isInteger(raw[k])&&raw[k]>=0&&raw[k]<=100)out[k]=raw[k];});
          if(typeof raw.auto==="boolean")out.auto=raw.auto;
          out.manualMode=typeof raw.manualMode==="boolean"?raw.manualMode:out.mode!=="harmony"||out.natural!==OPTIC_DEFAULT.natural||out.fantasy!==OPTIC_DEFAULT.fantasy;
          out.manualEffects=Array.isArray(raw.manualEffects)?OPTIC_EFFECTS.filter(function(k){return raw.manualEffects.indexOf(k)>=0;}):OPTIC_EFFECTS.filter(function(k){return out[k]!==OPTIC_DEFAULT[k];});
          return out;
        }
        function effectiveOpticTier(){return captureOpticOverride===null?Math.max(0,qualityOpticTier()-opticPerfDrop):captureOpticOverride;}
        function opticalMix(){
          if(opticSettings.mode==="natural")return {natural:1,fantasy:0};
          if(opticSettings.mode==="fantasy")return {natural:.27,fantasy:1};
          if(opticSettings.mode==="custom")return {natural:opticSettings.natural/100,fantasy:opticSettings.fantasy/100};
          return {natural:.8,fantasy:.45};
        }
        // 画質は標準演出と精度の基準。明示的な設定は下位画質でも軽量に反映する。
        function opticEffectTier(kind){
          var required=OPTIC_TIERS[kind],tier=effectiveOpticTier();
          if(!required)return 0;
          if(tier>=required)return tier;
          return opticSettings.manualMode||opticSettings.manualEffects.indexOf(kind)>=0?Math.max(1,tier):0;
        }
        function opticalAmount(kind){
          if(!opticEffectTier(kind))return 0;
          var m=opticalMix(),weight=kind==="glass"||kind==="depth"?m.natural+m.fantasy*.12:
            kind==="mirror"?m.natural*.95+m.fantasy*.18:
            kind==="caustics"?m.natural*.8+m.fantasy*.5:
            kind==="sparkle"?m.natural*.35+m.fantasy*.9:m.natural*.2+m.fantasy*.95;
          var fallback=effectiveOpticTier()<OPTIC_TIERS[kind]?.9:1;
          var relief=captureOpticOverride===null?Math.pow(.82,opticPerfDrop):1;
          return (opticSettings[kind]||0)/100*Math.max(0,Math.min(1,weight))*fallback*relief;
        }

        /* 1回のフレームにつき一度だけ光をにじませる縮小キャンバス。 */
        var opticalBloomBuffer=null;
        // 明るい色だけを抽出。暗い地や中間調を一律に増光しない。
        function extractBloomHighlights(pixels){
          for(var i=0;i<pixels.length;i+=4){
            var r=pixels[i],g=pixels[i+1],b=pixels[i+2];
            var energy=.65*Math.max(r,g,b)+.35*(.2126*r+.7152*g+.0722*b);
            var t=Math.max(0,Math.min(1,(energy-110)/110));
            pixels[i+3]=Math.round(pixels[i+3]*t*t*(3-2*t));
          }
          return pixels;
        }
        function postOpticalBloom(c,w,h){
          var tier=opticEffectTier("bloom"),strength=opticalAmount("bloom");
          if(!tier||strength<=0||!(w>1&&h>1))return;
          var source=c.canvas||canvas;
          var factor=Math.min(1,(tier>=2?300:180)/Math.max(w,h));
          var pw=Math.max(1,Math.round(w*factor)),ph=Math.max(1,Math.round(h*factor));
          if(!opticalBloomBuffer)opticalBloomBuffer=document.createElement("canvas");
          if(source===opticalBloomBuffer)return;
          if(opticalBloomBuffer.width!==pw)opticalBloomBuffer.width=pw;
          if(opticalBloomBuffer.height!==ph)opticalBloomBuffer.height=ph;
          var b=opticalBloomBuffer.getContext("2d",{willReadFrequently:true});if(!b)return;
          b.setTransform(1,0,0,1,0,0);b.clearRect(0,0,pw,ph);
          b.drawImage(source,0,0,source.width,source.height,0,0,pw,ph);
          var pixels=null;if(outlineSettings.protect)try{pixels=b.getImageData(0,0,pw,ph);}catch(e){}
          var edgeMask=outlineBloomMask(pw,ph,pixels);
          var gpuHighlights=gpuExtractHighlights(opticalBloomBuffer);
          if(!gpuHighlights)try{
            var highlights=pixels||b.getImageData(0,0,pw,ph);extractBloomHighlights(highlights.data);b.putImageData(highlights,0,0);
          }catch(e){return;} // 読み出し不可の場合も画面全体を増光する代替処理はしない。
          if(outlineComposeBloom(c,gpuHighlights||opticalBloomBuffer,edgeMask,pw,ph,w,h,tier,strength))return;
          c.save();c.globalCompositeOperation="screen";
          c.globalAlpha=strength*(tier>=3?.62:tier>=2?.52:.42);
          c.filter="blur("+(tier>=3?12:tier>=2?9:6)+"px) brightness(1.12)";
          c.drawImage(gpuHighlights||opticalBloomBuffer,0,0,pw,ph,0,0,w,h);
          c.restore();
        }


        /* FPSを間欠的に観測。低FPS2回で演出を下げ、安定4回で戻す。 */
        var opticPerfClock=0,opticPerfFrames=0,opticPerfTime=0,opticPerfBad=0,opticPerfGood=0;
        function resetOpticFPS(resetDrop){
          opticPerfClock=0;opticPerfFrames=0;opticPerfTime=0;opticPerfBad=0;opticPerfGood=0;
          if(resetDrop)opticPerfDrop=0;
          var label=document.getElementById("opticFPS");if(label&&label.textContent!=="FPS：計測停止")label.textContent="FPS：計測停止";
        }
        function opticTrackFPS(now,active){
          if(!active){resetOpticFPS(false);return;}
          if(!(now>=0&&Number.isFinite(now)))return;
          if(!opticPerfClock){opticPerfClock=now;document.getElementById("opticFPS").textContent="FPS：計測中";return;}
          var elapsed=now-opticPerfClock;opticPerfClock=now;
          if(elapsed<=0){resetOpticFPS(false);return;} // 可視状態の長いフレームも低FPSとして測定する。
          opticPerfFrames++;opticPerfTime+=elapsed;
          if(opticPerfFrames<35&&opticPerfTime<1500)return;
          var fps=1000*opticPerfFrames/opticPerfTime;
          opticPerfFrames=0;opticPerfTime=0;
          document.getElementById("opticFPS").textContent="FPS：約 "+fps.toFixed(0);
          if(!opticSettings.auto){
            if(opticPerfDrop){opticPerfDrop=0;resize();updateOpticUI();if(typeof queueSettingsUpdate==="function")queueSettingsUpdate();}
            return;
          }
          if(fps<27){opticPerfBad++;opticPerfGood=0;}
          else if(fps>52){opticPerfGood++;opticPerfBad=0;}
          else{opticPerfBad=0;opticPerfGood=0;}
          var limit=2,next=opticPerfDrop;
          if(opticPerfBad>=2&&next<limit){next++;opticPerfBad=0;}
          else if(opticPerfGood>=4&&next>0){next--;opticPerfGood=0;}
          if(next!==opticPerfDrop){opticPerfDrop=next;resize();frameDirty=true;if(typeof queueSettingsUpdate==="function")queueSettingsUpdate();}
          updateOpticUI();
        }

        function updateOpticUI(){
          document.querySelectorAll("[data-optic-mode]").forEach(function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-optic-mode")===opticSettings.mode));});
          document.getElementById("opticalVal").textContent=({natural:"自然光学",fantasy:"宝石幻想",harmony:"調和",custom:"カスタム"})[opticSettings.mode];
          document.getElementById("opticCustomFields").hidden=opticSettings.mode!=="custom";
          OPTIC_SLIDERS.forEach(function(k){var el=document.getElementById("optic-"+k),value=String(opticSettings[k]);if(el.value!==value)el.value=value;document.getElementById("optic-"+k+"-value").textContent=value+"%";});
          document.getElementById("opticActivation").textContent=opticSettings.manualMode?"手動の光の表情：全演出を画質に応じて反映":opticSettings.manualEffects.length?"手動の詳細設定："+opticSettings.manualEffects.length+"項目を全画質で反映":"画質プリセットの標準演出";
          document.getElementById("opticAuto").checked=opticSettings.auto;
          document.getElementById("opticEffective").textContent=QUALITY_PRESETS[renderQuality].label+(opticPerfDrop?"（描画負荷を "+opticPerfDrop+"段階軽減中）":"");
        }
        function saveOptics(){
          if(typeof frameDirty!=="undefined")frameDirty=true;
          if(typeof frameFailed!=="undefined"&&frameFailed){frameFailed=false;if(typeof refreshStatus==="function")refreshStatus();}
          try{localStorage.setItem(OPTICS_KEY,JSON.stringify(opticSettings));document.getElementById("opticStatus").textContent="";}
          catch(e){document.getElementById("opticStatus").textContent="端末への設定保存に失敗しました。";}
        }
        function initOptics(){
          try{opticSettings=normalizeOptics(JSON.parse(localStorage.getItem(OPTICS_KEY)||"null"));}
          catch(e){opticSettings=normalizeOptics(null);}
          document.querySelectorAll("[data-optic-mode]").forEach(function(b){
            b.addEventListener("click",function(){opticSettings.mode=b.getAttribute("data-optic-mode");opticSettings.manualMode=true;updateOpticUI();saveOptics();});
          });
          OPTIC_SLIDERS.forEach(function(k){
            var el=document.getElementById("optic-"+k);
            function apply(){
              var value=Number(el.value);if(!Number.isInteger(value)||value<0||value>100)return;
              var custom=k==="natural"||k==="fantasy",already=custom?opticSettings.manualMode&&opticSettings.mode==="custom":opticSettings.manualEffects.indexOf(k)>=0;
              if(already&&opticSettings[k]===value)return;
              opticSettings[k]=value;
              if(custom){opticSettings.mode="custom";opticSettings.manualMode=true;}
              else if(!already)opticSettings.manualEffects=opticSettings.manualEffects.concat(k);
              updateOpticUI();saveOptics();
            }
            el.addEventListener("input",apply);el.addEventListener("change",apply);
          });
          document.getElementById("opticReset").addEventListener("click",function(){
            var auto=opticSettings.auto;opticSettings=normalizeOptics(null);opticSettings.auto=auto;updateOpticUI();saveOptics();
          });
          document.getElementById("opticAuto").addEventListener("change",function(){
            opticSettings.auto=!!this.checked;resetOpticFPS(true);updateOpticUI();saveOptics();resize();
          });
          document.addEventListener("visibilitychange",function(){resetOpticFPS(false);});
          updateOpticUI();
        }

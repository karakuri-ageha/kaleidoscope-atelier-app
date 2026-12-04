"use strict";

        /* 実験的光学：独立設定と区画単位の有限な縮小バッファ処理 */
        var EXP_KEY="mangekyo-koubou:experimental-optics:v1";
        var EXP_FIELDS={"ior":[100,180,133,"liquid"],"transparency":[0,100,85,"liquid"],"absorption":[0,100,20,"liquid"],"scatter":[0,100,25,"liquid"],"ripple":[0,100,30,"liquid"],"bubbles":[0,100,25,"liquid"],"bubbleSize":[0,100,35,"liquid"],"density":[0,100,55,"photon"],"energy":[0,100,65,"photon"],"distance":[0,100,50,"photon"],"focus":[0,100,65,"photon"],"precision":[0,100,50,"photon"],"decay":[0,100,45,"photon"],"history":[0,100,30,"photon"],"reflect":[0,100,60,"ssr"],"range":[0,100,50,"ssr"],"roughness":[0,100,30,"ssr"],"distortion":[0,100,35,"ssr"],"reflectPrecision":[0,100,50,"ssr"],"fresnelStrength":[0,100,55,"fresnel"],"giStrength":[0,100,55,"gi"],"giColor":[0,100,65,"gi"],"giDistance":[0,100,50,"gi"],"giSpread":[0,100,45,"gi"],"giPrecision":[0,100,50,"gi"],"volumeStrength":[0,100,45,"volume"],"volumeWidth":[0,100,35,"volume"],"fog":[0,100,30,"volume"],"filmStrength":[0,100,55,"film"],"thickness":[0,100,50,"film"],"filmAngle":[0,100,55,"film"],"bounces":[1,4,2,"multi"],"multiStrength":[0,100,55,"multi"],"multiDecay":[0,100,55,"multi"],"multiColor":[0,100,65,"multi"],"multiPrecision":[0,100,40,"multi"],"budget":[0,100,50,"master"]},EXP_GROUPS=["liquid","photon","ssr","fresnel","gi","volume","film","multi"];
        function normalizeExperiment(raw){
          raw=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw:{};
          var out={enabled:raw.enabled===true,auto:raw.auto!==false,color:typeof raw.color==="string"&&/^#[0-9a-f]{6}$/i.test(raw.color)?raw.color:"#75cbea",effects:{}};
          EXP_GROUPS.forEach(function(k){out.effects[k]=!!(raw.effects&&raw.effects[k]===true);});
          Object.keys(EXP_FIELDS).forEach(function(k){var d=EXP_FIELDS[k],v=raw[k];out[k]=Number.isInteger(v)&&v>=d[0]&&v<=d[1]?v:d[2];});return out;
        }
        var expSettings=normalizeExperiment(null),expBuffers={},expHistory=new WeakMap(),expDrop=0,expClock=0,expFrames=0,expElapsed=0,expBad=0,expGood=0,expRetry=false,expStats=null,expEpoch=0;
        function expOn(k){return expSettings.effects[k]===true;}
        function expV(k){return expSettings[k]/100;}
        function expActive(){return expSettings.enabled&&!(typeof titleActive!=="undefined"&&titleActive)&&EXP_GROUPS.some(expOn);}
        function expUpdateUI(message){
          document.getElementById("expMaster").checked=expSettings.enabled;
          var auto=document.getElementById("expAuto");auto.checked=expSettings.auto;auto.disabled=!expSettings.enabled;
          document.getElementById("expVal").textContent=expSettings.enabled?"ON":"OFF";
          EXP_GROUPS.forEach(function(k){var el=document.getElementById("exp-on-"+k),badge=document.getElementById("exp-state-"+k),on=expOn(k);el.checked=on;el.disabled=!expSettings.enabled;badge.textContent=expSettings.enabled&&on?"ON":"OFF";badge.setAttribute("title",!expSettings.enabled&&on?"親システム停止中（個別設定はON）":on?"有効":"無効");});
          Object.keys(EXP_FIELDS).forEach(function(k){var d=EXP_FIELDS[k],el=document.getElementById("exp-"+k);el.disabled=!expSettings.enabled||(d[3]!=="master"&&!expOn(d[3]));el.value=String(expSettings[k]);document.getElementById("exp-"+k+"-value").textContent=k==="ior"?(expSettings[k]/100).toFixed(2):k==="bounces"?expSettings[k]+"回":expSettings[k]+"%";});
          var color=document.getElementById("expColor");color.value=expSettings.color;color.disabled=!expSettings.enabled||!expOn("liquid");
          document.getElementById("expStatus").textContent=message||(expSettings.enabled?"実験中："+EXP_GROUPS.filter(expOn).length+"機能"+(expDrop?"（負荷軽減 "+expDrop+"段階）":""):"無効");
        }
        function expResetFPS(){expClock=0;expFrames=0;expElapsed=0;expBad=0;expGood=0;}
        function expSave(){
          expHistory=new WeakMap();expDrop=0;expResetFPS();frameDirty=true;if(typeof frameFailed!=="undefined"&&frameFailed)frameFailed=false;
          if(!expSettings.enabled||!EXP_GROUPS.some(expOn)){expBuffers={};expStats=null;}expUpdateUI();
          try{localStorage.setItem(EXP_KEY,JSON.stringify(expSettings));}catch(e){expUpdateUI("端末保存に失敗（画面内のみ有効）");}
        }
        function initExperiment(){
          try{expSettings=normalizeExperiment(JSON.parse(localStorage.getItem(EXP_KEY)||"null"));}catch(e){expSettings=normalizeExperiment(null);}
          document.getElementById("expMaster").addEventListener("change",function(){expSettings.enabled=!!this.checked;expSave();});
          document.getElementById("expAuto").addEventListener("change",function(){expSettings.auto=!!this.checked;expSave();});
          EXP_GROUPS.forEach(function(k){document.getElementById("exp-on-"+k).addEventListener("change",function(){if(!expSettings.enabled)return;expSettings.effects[k]=!!this.checked;expSave();});});
          Object.keys(EXP_FIELDS).forEach(function(k){var el=document.getElementById("exp-"+k),d=EXP_FIELDS[k];function apply(){var v=Number(el.value);if(!el.disabled&&Number.isInteger(v)&&v>=d[0]&&v<=d[1]&&v!==expSettings[k]){expSettings[k]=v;expSave();}}el.addEventListener("input",apply);el.addEventListener("change",apply);});
          var color=document.getElementById("expColor");function applyColor(){if(!color.disabled&&/^#[0-9a-f]{6}$/i.test(color.value)&&color.value!==expSettings.color){expSettings.color=color.value;expSave();}}color.addEventListener("input",applyColor);color.addEventListener("change",applyColor);
          document.getElementById("expReset").addEventListener("click",function(){expSettings=normalizeExperiment(null);expSave();});document.addEventListener("visibilitychange",expResetFPS);expUpdateUI();
        }
        function expTrackFrame(now,active){
          if(!active||!expActive()||!expSettings.auto){expResetFPS();return;}
          if(!expClock){expClock=now;return;}var dt=now-expClock;expClock=now;
          if(!Number.isFinite(dt)||dt<=0){expResetFPS();return;}
          expElapsed+=dt;expFrames++;if(expElapsed<1000&&expFrames<40)return;
          var fps=1000*expFrames/expElapsed;expFrames=0;expElapsed=0;
          if(fps<24){expBad++;expGood=0;}else if(fps>50){expGood++;expBad=0;}else{expBad=0;expGood=0;}
          var prior=expDrop;if(expBad>=2){expDrop=Math.min(2,expDrop+1);expBad=0;}if(expGood>=4){expDrop=Math.max(0,expDrop-1);expGood=0;}
          if(prior!==expDrop){expHistory=new WeakMap();expUpdateUI();if(typeof queueSettingsUpdate==="function")queueSettingsUpdate();}
        }
        function expFail(e){
          expSettings.enabled=false;expBuffers={};expHistory=new WeakMap();expStats=null;expRetry=true;frameDirty=true;expResetFPS();
          try{localStorage.setItem(EXP_KEY,JSON.stringify(expSettings));}catch(ignore){}
          expUpdateUI("実験処理を停止しました。通常描画へ復帰します。再有効化で再試行できます。");console.error("Experimental optics disabled",e);
        }
        function expBuffer(key,s){
          var a=expBuffers[key]||(expBuffers[key]=document.createElement("canvas"));if(a.width!==s)a.width=s;if(a.height!==s)a.height=s;
          var c=a.getContext("2d");if(!c)throw Error("experimental canvas unavailable");
          c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation="source-over";c.filter="none";c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;c.clearRect(0,0,s,s);return {canvas:a,ctx:c};
        }
        function expLoadDrop(){return captureOpticOverride===null?expDrop:0;}
        function expResolution(){
          var high=captureOpticOverride!==null,n=112+Math.round(expV("budget")*96)+(high?3:qualityOpticTier())*12;return high?Math.min(320,n+80):Math.max(80,Math.min(256,Math.round(n*Math.pow(.72,expDrop))));
        }
        function expPiece(p,s){
          var x=p.x,y=p.y,r=p.r;
          if(state.mirror==="taper"){var d=Math.hypot(x,y);if(d>.0001){var n=Math.pow(d,.7)*.99;x*=n/d;y*=n/d;r*=.72+n*.55;}}
          var h=s/2;return {x:h+x*h,y:h+y*h,r:Math.max(.6,r*h*(state.object==="marble"?1.4:1)),rot:p.rot,mat:p.mat||"glass",color:p.color,shape:state.object==="marble"?"circle":p.shape};
        }
        function expRGBA(color,a){var m=/^#([0-9a-f]{6})$/i.exec(color||""),n=m?parseInt(m[1],16):0xc6e5ff;return "rgba("+((n>>16)&255)+","+((n>>8)&255)+","+(n&255)+","+Math.max(0,Math.min(1,a)).toFixed(4)+")";}
        function expReflectivity(p){return p.mat==="black"?.10:p.mat==="ceramic"?.15:p.mat==="frost"?.24:p.mat==="mirror"||p.mat==="metal"||p.mat==="foil"?.95:p.mat==="gem"?.85:.60;}
        function expGlow(c,x,y,r,col,a){if(!(r>0&&a>0))return;var g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,expRGBA(col,a));g.addColorStop(.34,expRGBA(col,a*.58));g.addColorStop(1,expRGBA(col,0));c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
        function expSource(list,s){var b=expBuffer("source",s),c=b.ctx,prior=R;R=s/2;c.save();try{c.translate(s/2,s/2);drawPieces(c,list,1);}finally{c.restore();R=prior;}return b.canvas;}
        /* 1: 液体の屈折・吸収・散乱・気泡 */
        function expLiquid(c,source,s,parts,half){
          var bend=(expSettings.ior-100)/80,trans=expV("transparency"),absorb=expV("absorption"),scatter=expV("scatter"),ripple=expV("ripple"),phase=(parts[0]?parts[0].rot:0)+state.viewRot;
          c.save();try{
            if(source&&bend>0&&trans>0){var strips=8+Math.round(expV("budget")*8),sh=s/strips;c.globalAlpha=trans*bend*.58;for(var j=0;j<strips;j++){var y=j*sh,shift=Math.sin(j*.71+phase*ripple)*s*bend*(.009+ripple*.035);c.drawImage(source,0,y,s,sh,shift,y,s,sh);}}
            c.globalAlpha=1;c.fillStyle=expRGBA(expSettings.color,(1-trans)*.6+absorb*.16);c.fillRect(0,0,s,s);c.fillStyle="rgba(0,8,18,"+(absorb*.24).toFixed(3)+")";c.fillRect(0,0,s,s);
            if(scatter>0)expGlow(c,s*.63,s*.5,s*.59,expSettings.color,scatter*.27);
            var count=Math.round(expV("bubbles")*10);for(var i=0;i<count;i++){var ang=Math.sin(i*2.39+phase*ripple*.3)*half*.82,dist=s*(.07+((i*37)%89)/89*.37),x=s/2+Math.cos(ang)*dist,y=s/2+Math.sin(ang)*dist,r=s*(.007+expV("bubbleSize")*.025)*(1+(i%3)*.25);c.lineWidth=Math.max(.65,r*.15);c.strokeStyle="rgba(204,241,255,.65)";c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();expGlow(c,x-r*.3,y-r*.4,r*.65,"#ffffff",.42);}
          }finally{c.restore();}
        }
        /* 2: 決定的な色付き光サンプルの集光分布。ライブのみ時間蓄積。 */
        function expFoldLight(x,y,s,segs){var h=s/2,dx=x-h,dy=y-h,d=Math.min(h*.985,Math.hypot(dx,dy)),a=foldedAngle(Math.atan2(dy,dx),segs);return [h+Math.cos(a)*d,h+Math.sin(a)*d];}
        function expPhotons(list,parts,s,segs){
          var visible=expOn("photon")&&expV("density")>0&&expV("energy")>0,gi=expOn("gi")&&expV("giStrength")>0;if(!visible&&!gi)return null;
          var prev=expHistory.get(list),history=expV("history")*.8,live=visible&&history>0&&captureOpticOverride===null;
          if(live&&prev&&prev.size===s&&prev.segs===segs&&prev.epoch===expEpoch)return prev.canvas;
          var b=expBuffer("photon",s),c=b.ctx,density=visible?expV("density"):expV("giPrecision")*.6+.2,energy=visible?expV("energy"):.65,dist=visible?expV("distance"):expV("giDistance"),focus=visible?expV("focus"):.45,decay=expV("decay"),precision=visible?expV("precision"):expV("giPrecision");
          var cap=Math.max(1,Math.round((24+104*expV("budget"))*Math.pow(.68,expLoadDrop()))),count=Math.min(cap,Math.max(1,Math.round(parts.length*(1+precision*3)*density)));
          if(!parts.length)return b.canvas;c.globalCompositeOperation="lighter";
          for(var i=0;i<count;i++){var p=parts[i%parts.length],j=Math.floor(i/parts.length),a=p.rot*.7+j*2.399+Math.atan2(p.y-s/2,p.x-s/2)*.35,len=s*(.02+dist*.20)*(.65+((i*17)%29)/29*.7),x=p.x+Math.cos(a)*len,y=p.y+Math.sin(a)*len,radius=Math.max(1.2,s*(.012+(1-focus)*.045)*(1+dist*.5)),power=energy*(.07+focus*.14)*(1-decay*Math.min(1,len/(s*.25)))*Math.min(1,parts.length/count);
            if(state.light==="candle")power*=.75;if(p.mat==="black"||p.mat==="ceramic")power*=.32;
            if(expOn("liquid")){power*=expV("transparency")*(1-expV("absorption")*.6);radius*=1+expV("scatter")*.6;}
            var point=expFoldLight(x,y,s,segs);expGlow(c,point[0],point[1],radius,p.color,power);}
          c.globalCompositeOperation="source-over";
          if(live){
            if(prev&&prev.size===s&&prev.segs===segs){
              var mix=expBuffer("historyMix",s),mc=mix.ctx;
              mc.globalAlpha=1-history;mc.drawImage(b.canvas,0,0);mc.globalCompositeOperation="lighter";mc.globalAlpha=history;mc.drawImage(prev.canvas,0,0);
              c.clearRect(0,0,s,s);c.drawImage(mix.canvas,0,0);
            }
            if(!state.paused){
              if(!prev||prev.size!==s||prev.segs!==segs){var pc=document.createElement("canvas");pc.width=s;pc.height=s;prev={canvas:pc,size:s,segs:segs,epoch:-1};expHistory.set(list,prev);}
              var hc=prev.canvas.getContext("2d");hc.clearRect(0,0,s,s);hc.drawImage(b.canvas,0,0);prev.epoch=expEpoch;
            }
          }
          return b.canvas;
        }
        /* 3/6: 形状内へ描画済み画像を反転サンプリング。交互バッファで有限回反射。 */
        function expReflection(input,s,parts,iteration,multi){
          var b=expBuffer(iteration%2?"bounceA":"bounceB",s),c=b.ctx,rough=expV("roughness"),range=expV("range"),distort=expV("distortion"),precision=multi?expV("multiPrecision"):expV("reflectPrecision");
          var limit=Math.min(parts.length,Math.max(1,Math.round((12+44*precision)*Math.pow(.75,expLoadDrop()))));
          for(var i=0;i<limit;i++){var p=parts[Math.floor(i*parts.length/limit)],a=p.rot+iteration*.77,dx=Math.cos(a)*p.r*(1.2+range*3),dy=Math.sin(a)*p.r*(1.2+range*3);
            c.save();try{c.translate(p.x,p.y);c.rotate(p.rot);shapePath(c,p.shape,p.r);c.clip();c.rotate(-p.rot);c.globalAlpha=expReflectivity(p)*(.50+precision*.35);c.filter="blur("+(rough*2.5).toFixed(2)+"px)"+(multi?" saturate("+(expV("multiColor")*1.5).toFixed(2)+")":"");c.scale(-1,1);c.drawImage(input,-p.x+dx+Math.sin(a)*distort*p.r,-p.y+dy,s,s);}finally{c.restore();}}
          return b.canvas;
        }
        function expEdges(c,parts,film){
          var strength=film?expV("filmStrength"):expV("fresnelStrength");if(!strength)return;
          for(var i=0;i<parts.length;i++){var p=parts[i],angle=p.rot+state.viewRot,edge=Math.pow(1-Math.abs(Math.cos(angle)),2),weight=expReflectivity(p);if(weight<.16)continue;
            c.save();try{c.translate(p.x,p.y);c.rotate(p.rot);shapePath(c,p.shape,p.r);c.globalAlpha=strength*weight*(.18+.82*edge);c.lineWidth=Math.max(.65,p.r*(film?.16:.11));
              if(film){var hue=(expV("thickness")*720+angle*180/Math.PI*expV("filmAngle"))%360,g=c.createLinearGradient(-p.r,-p.r,p.r,p.r);[0,.33,.67,1].forEach(function(x){g.addColorStop(x,fragmentHex(fragmentRGB((hue+x*270+720)%360,.75,.65,"hsl")));});c.strokeStyle=g;}else c.strokeStyle="#e5f8ff";c.stroke();}finally{c.restore();}}
        }
        /* 4: 同一光分布を欠片形状でマスクし、間接光と色移りに利用。 */
        function expGI(c,map,s,parts){
          var b=expBuffer("gi",s),m=b.ctx;for(var i=0;i<parts.length;i++){var p=parts[i];m.save();try{m.translate(p.x,p.y);m.rotate(p.rot);shapePath(m,p.shape,p.r);m.fillStyle="#ffffff";m.globalAlpha=p.mat==="black"?.16:.85;m.fill();}finally{m.restore();}}
          m.globalAlpha=1;m.globalCompositeOperation="source-in";m.filter="blur("+(expV("giSpread")*s*.025+expV("giDistance")*s*.018).toFixed(2)+"px) saturate("+(expV("giColor")*1.5).toFixed(2)+")";var n=Math.max(16,Math.round(s*(.35+.65*expV("giPrecision")))),low=expBuffer("giMap",n);low.ctx.drawImage(map,0,0,n,n);m.drawImage(low.canvas,0,0,s,s);m.filter="none";m.globalCompositeOperation="source-over";
          c.save();try{c.globalCompositeOperation="screen";c.globalAlpha=expV("giStrength")*.92;c.drawImage(b.canvas,0,0);}finally{c.restore();}
        }
        /* 5: 光の筋・霧・薄膜 */
        function expVolume(c,parts,s){
          var strength=expV("volumeStrength"),fog=expV("fog"),count=Math.min(parts.length,Math.max(1,Math.round((5+11*expV("budget"))*Math.pow(.75,expLoadDrop()))));
          c.save();try{c.globalCompositeOperation="screen";for(var i=0;i<count;i++){var p=parts[Math.floor(i*parts.length/count)],dx=Math.cos(p.rot*.45)*s*.13,dy=Math.sin(p.rot*.45)*s*.13,w=s*(.008+expV("volumeWidth")*.055);
            if(strength>0){var g=c.createLinearGradient(p.x,p.y,p.x+dx,p.y+dy);g.addColorStop(0,expRGBA(p.color,strength*.32));g.addColorStop(1,expRGBA(p.color,0));c.fillStyle=g;c.beginPath();c.moveTo(p.x-w*.2,p.y);c.lineTo(p.x+dx-w,p.y+dy);c.lineTo(p.x+dx+w,p.y+dy);c.closePath();c.fill();}
            if(fog>0)expGlow(c,p.x+dx*.5,p.y+dy*.5,s*.10,p.color,fog*.12);}}finally{c.restore();}
        }
        function expMakeOverlay(list,rad,segs){
          if(!expActive()||!list.length||!(rad>0))return null;
          try{
            var s=expResolution(),b=expBuffer("overlay",s),c=b.ctx,parts=list.map(function(p){return expPiece(p,s);}),half=Math.PI/segs;
            var liquid=expOn("liquid"),ssr=expOn("ssr")&&expV("reflect")>0,multi=expOn("multi")&&expV("multiStrength")>0&&expSettings.bounces>1,source=(liquid&&expSettings.ior>100&&expV("transparency")>0||ssr||multi)?expSource(list,s):null;
            if(liquid)expLiquid(c,source,s,parts,half);
            var map=expPhotons(list,parts,s,segs);
            if(map&&expOn("photon")&&expV("energy")>0&&expV("density")>0){c.save();try{c.globalCompositeOperation="screen";c.globalAlpha=.92;c.drawImage(map,0,0);}finally{c.restore();}}
            var bounces=0;
            if(ssr||multi){var input=source;bounces=multi?Math.max(2,Math.min(4,expSettings.bounces-expLoadDrop())):1;
              for(var k=1;k<=bounces;k++){input=expReflection(input,s,parts,k,k>1);var alpha=k===1?(ssr?expV("reflect")*.72:0):expV("multiStrength")*Math.pow(1-expV("multiDecay")*.85,k-1)*.72;if(alpha>0){c.save();try{c.globalCompositeOperation="screen";c.globalAlpha=alpha;c.drawImage(input,0,0);}finally{c.restore();}}}}
            if(expOn("fresnel"))expEdges(c,parts,false);
            if(map&&expOn("gi")&&expV("giStrength")>0)expGI(c,map,s,parts);
            if(expOn("volume"))expVolume(c,parts,s);
            if(expOn("film"))expEdges(c,parts,true);
            expStats={size:s,pieces:parts.length,segments:segs,groups:EXP_GROUPS.filter(expOn),bounces:bounces};return b.canvas;
          }catch(e){expFail(e);return null;}
        }
        function expPaintSector(c,overlay,rad,alpha){if(!overlay||!expSettings.enabled)return;c.save();try{c.globalAlpha=alpha;c.drawImage(overlay,-rad,-rad,rad*2,rad*2);}catch(e){expFail(e);}finally{c.restore();}}

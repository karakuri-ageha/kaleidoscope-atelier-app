"use strict";
        /* 仕上げボタン */
        function shake() {
          if(tuneEnabled()){tuneShakeSelected();return;}
          state.spinBoost = 1;
          state.gravAngle += (Math.random() - 0.5) * 2;
          allActivePieces().forEach(function (p) {
            p.vx += (Math.random() - 0.5) * 2.4;
            p.vy += (Math.random() - 0.5) * 2.4;
            p.vr += (Math.random() - 0.5) * 6;
          });
          ensureAudio();
          chime(2, 0.6); setTimeout(function () { chime(4, 0.5); }, 90);
        }
        document.getElementById("shakeBtn").addEventListener("click", function () { shake(); poke(); });
        document.getElementById("addBtn").addEventListener("click", function () {
          if(tuneGuard())return;
          // 全層へそろえて足し、上限と表示は個数スライダと一致させる
          var maxN = parseInt(countInput.max, 10) || 56;
          var lists = [pieces, piecesBack, piecesMid, pieces4, pieces5, pieces2];
          for (var i = 0; i < 4 && pieces.length < maxN; i++) {
            lists.forEach(function (list,layer) {
              if (list.length >= maxN) return;
              var p = makePiece(list === pieces2,undefined,layer);
              var a = (Math.random() * 2 - 1) * sectorHalf(list === pieces2 ? state.segments2 : undefined) * .8;
              var d = Math.random() * .15; p.x = Math.cos(a) * d; p.y = Math.sin(a) * d;
              p.vx = (Math.random() - 0.5) * 1.5; p.vy = (Math.random() - 0.5) * 1.5;
              list.push(p);
            });
          }
          countInput.value = String(pieces.length);
          countVal.textContent = pieces.length + " 個";
          ensureAudio(); chime(5, 0.4);
          poke();
        });
        var soundBtn = document.getElementById("soundBtn");
        var volumeInput = document.getElementById("volume");
        var volumeVal = document.getElementById("volumeVal");
        function syncSoundUI() {
          soundBtn.setAttribute("aria-pressed", String(state.sound));
          soundBtn.textContent = state.sound ? "音 あり" : "音 なし";
          volumeInput.value = String(state.volume);
          volumeVal.textContent = state.volume + "%";
          updateMasterVolume();
        }
        soundBtn.addEventListener("click", function () {
          state.sound = !state.sound;
          syncSoundUI();
          if (state.sound) { ensureAudio(); chime(3, 0.4); }
          poke();
        });
        volumeInput.addEventListener("input", function () {
          state.volume = Math.max(0, Math.min(100, Number(volumeInput.value)));
          syncSoundUI();
          if (state.sound) ensureAudio();
          poke();
        });
        syncSoundUI();
        var pauseBtn = document.getElementById("pauseBtn");
        pauseBtn.addEventListener("click", function () {
          state.paused = !state.paused;
          pauseBtn.setAttribute("aria-pressed", String(state.paused));
          pauseBtn.textContent = state.paused ? "動かす" : "止める";
          syncTuneUI(); poke();
        });

        /* 少し変異させる：今の調えを1〜3か所だけ小さくずらす */
        var tuneToggle=document.getElementById("tuneToggle"),tuneAngle=document.getElementById("tuneAngle");
        function tunePause(on){state.paused=on;pauseBtn.setAttribute("aria-pressed",String(on));pauseBtn.textContent=on?"動かす":"止める";}
        function syncTuneAngle(){
          if(!tuneEnabled())return;
          var angle=((state.tune.angles[tuneCurrent()]%(Math.PI*2)+Math.PI*2)%(Math.PI*2))*180/Math.PI;
          tuneAngle.value=String(Math.round(angle));document.getElementById("tuneAngleVal").textContent=Math.round(angle)+"°";
        }
        function syncTuneUI(){
          if(!tuneToggle)return;
          if(typeof fragScope!=="undefined")syncFragmentUI();
          if(typeof materialScope!=="undefined")materialSelection();
          if(typeof sizeScope!=="undefined")sizeSelection();
          var active=tuneEnabled(),i=active?tuneCurrent():0,locked=active&&state.tune.locked[i];
          tuneToggle.disabled=state.layerCount<2;tuneToggle.setAttribute("aria-pressed",String(active));tuneToggle.textContent=active?"調律を終了する":"層別調律を始める";
          document.getElementById("tuneTools").hidden=!active;
          document.getElementById("tuneVal").textContent=active?state.tune.locked.slice(0,state.layerCount).filter(Boolean).length+"/"+state.layerCount+" 固定":"オフ";
          if(!active)return;
          document.querySelectorAll("[data-tune-layer]").forEach(function(b){var n=Number(b.getAttribute("data-tune-layer"));b.hidden=b.disabled=n>=state.layerCount;b.setAttribute("aria-pressed",String(n===i));b.setAttribute("data-fixed",String(state.tune.locked[n]));b.textContent="第"+(n+1)+"層"+(state.tune.locked[n]?"・固定":n===i?"・選択":"・待機");b.setAttribute("aria-label","第"+(n+1)+"層、"+(state.tune.locked[n]?"固定済み、":n===i?"調整中、":"待機中、")+(n===i?"選択中":"未選択"));});
          document.getElementById("tuneProgress").textContent="第"+(i+1)+"層："+(locked?"固定済み":state.paused?"一時停止中":"調律中")+" ／ 固定 "+state.tune.locked.slice(0,state.layerCount).filter(Boolean).length+" / "+state.layerCount;
          tuneAngle.disabled=locked;document.getElementById("tuneShake").disabled=locked;document.getElementById("tuneRun").disabled=locked;
          var run=document.getElementById("tuneRun");run.textContent=state.paused?"動かす":"一時停止";run.setAttribute("aria-label",state.paused?"選択層を動かす":"選択層を一時停止");
          var lock=document.getElementById("tuneLock");lock.setAttribute("aria-pressed",String(locked));lock.textContent=locked?"固定解除":"この層を固定";lock.setAttribute("aria-label",locked?"この層の固定を解除":"この層を固定");
          document.getElementById("tuneSplit").setAttribute("aria-pressed",String(state.tune.view==="layers"));document.getElementById("tuneComposite").setAttribute("aria-pressed",String(state.tune.view==="composite"));
          document.getElementById("tuneNext").disabled=state.tune.locked.slice(0,state.layerCount).every(Boolean);
          syncTuneAngle();
        }
        function tuneChanged(){syncTuneUI();syncCompareLayout();refreshStatus();poke();}
        function tuneShakeSelected(){
          var i=tuneCurrent();if(!tuneMovable(i))return;
          layerList(i).forEach(function(p){p.vx+=(Math.random()-.5)*2.4;p.vy+=(Math.random()-.5)*2.4;p.vr+=(Math.random()-.5)*6;});
          state.spinBoost=1;tunePause(false);tuneChanged();
        }
        tuneToggle.addEventListener("click",function(){
          if(state.layerCount<2)return;
          cancelWorkshopPointers();
          if(tuneEnabled()){
            var a=tuneRotations();state.viewRot=a[0];state.backRot=a[1];state.midRot=a[2];state.rot4=a[3];state.rot5=a[4];state.tune=null;tunePause(true);
            document.getElementById("tuneStatus").textContent="調律を終了しました。通常の停止状態で模様を保持しています。";
          }else{
            stopShow();setInternal(false);setCompare(false);
            restoreTune({selected:0,locked:[false,false,false,false,false],view:"layers"});state.spinBoost=0;tunePause(false);
            document.getElementById("tuneStatus").textContent="第1層から調律を始めます。";
          }
          tuneChanged();
        });
        document.querySelectorAll("[data-tune-layer]").forEach(function(b){b.addEventListener("click",function(){if(!tuneEnabled())return;var i=Number(b.getAttribute("data-tune-layer"));if(i>=state.layerCount)return;cancelWorkshopPointers();state.tune.selected=i;state.spinBoost=0;tunePause(state.tune.locked[i]);tuneChanged();});});
        tuneAngle.addEventListener("input",function(){var i=tuneCurrent();if(!tuneMovable(i))return;var v=Number(tuneAngle.value);if(!Number.isFinite(v))return;tunePause(true);state.tune.angles[i]=Math.max(0,Math.min(360,v))*Math.PI/180;tuneChanged();});
        document.getElementById("tuneRun").addEventListener("click",function(){if(tuneMovable(tuneCurrent())){tunePause(!state.paused);tuneChanged();}});
        document.getElementById("tuneShake").addEventListener("click",tuneShakeSelected);
        document.getElementById("tuneLock").addEventListener("click",function(){if(!tuneEnabled())return;var i=tuneCurrent();cancelWorkshopPointers();state.tune.locked[i]=!state.tune.locked[i];state.spinBoost=0;tunePause(state.tune.locked[i]);tuneChanged();});
        document.getElementById("tuneNext").addEventListener("click",function(){if(!tuneEnabled())return;for(var n=1;n<=state.layerCount;n++){var i=(tuneCurrent()+n)%state.layerCount;if(!state.tune.locked[i]){cancelWorkshopPointers();state.tune.selected=i;state.spinBoost=0;tunePause(false);tuneChanged();return;}}});
        function tuneView(view){if(!tuneEnabled())return;cancelWorkshopPointers();state.tune.view=view;tuneChanged();}
        document.getElementById("tuneSplit").addEventListener("click",function(){tuneView("layers");});
        document.getElementById("tuneComposite").addEventListener("click",function(){tuneView("composite");});
        document.getElementById("tuneFinish").addEventListener("click",function(){if(!tuneEnabled())return;cancelWorkshopPointers();for(var i=0;i<state.layerCount;i++)state.tune.locked[i]=true;state.spinBoost=0;tunePause(true);tuneView("composite");document.getElementById("tuneStatus").textContent="表示中の全層を固定しました。切り取りや棚への保存ができます。";});
        document.getElementById("tuneUnlockAll").addEventListener("click",function(){if(!tuneEnabled())return;cancelWorkshopPointers();state.tune.locked.fill(false);state.spinBoost=0;tunePause(false);tuneChanged();});
        // Color picker stores a draft in sRGB; editing controls never mutate the recipe until a rule is committed.
        var fragScope=document.getElementById("fragmentScope"),fragShape=document.getElementById("fragmentShape"),fragSpace=document.getElementById("fragmentSpace"),fragHue=document.getElementById("fragmentHue"),fragSat=document.getElementById("fragmentSat"),fragLight=document.getElementById("fragmentLight"),fragWheel=document.getElementById("fragmentWheel"),fragHex=document.getElementById("fragmentHex"),fragNative=document.getElementById("fragmentNative"),fragDraft="#ff0000",fragSlot=0,fragWheelPointer=null,fragLastWheel="";
        fragScope.value="all";fragShape.value="circle";fragSpace.value="hsl";
        function fragmentHex(rgb){return "#"+rgb.map(function(v){return Math.round(gradeClamp(v,0,1)*255).toString(16).padStart(2,"0");}).join("");}
        function fragmentRGB(h,s,l,space){
          h=((h%360)+360)%360;s=gradeClamp(s,0,1);l=gradeClamp(l,0,1);
          if(space==="oklch")return gradeOklchRGB(l,gradeMaxChroma(l,h)*s,h);
          return gradeColor(h,l).map(function(v){return l+(v-l)*s;});
        }
        function fragmentCoordinates(hex,space){
          var rgb=hexRGB(hex).map(function(v){return v/255;}),r=rgb[0],g=rgb[1],b=rgb[2];
          if(space==="oklch"){
            function lin(v){return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);}
            r=lin(r);g=lin(g);b=lin(b);
            var l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
            var L=.2104542553*l+.793617785*m-.0040720468*s,a=1.9779984951*l-2.428592205*m+.4505937099*s,bb=.0259040371*l+.7827717662*m-.808675766*s,C=Math.hypot(a,bb),h=(Math.atan2(bb,a)*180/Math.PI+360)%360;
            if(C<1e-6)h=0;var max=gradeMaxChroma(gradeClamp(L,0,1),h);return [h,max>1e-6?gradeClamp(C/max,0,1):0,gradeClamp(L,0,1)];
          }
          var maxv=Math.max(r,g,b),minv=Math.min(r,g,b),d=maxv-minv,L2=(maxv+minv)/2,H=0,S=0;
          if(d>1e-8){S=d/(1-Math.abs(2*L2-1));H=(maxv===r?(g-b)/d:maxv===g?(b-r)/d+2:(r-g)/d+4)*60;H=(H+360)%360;}return [H,S,L2];
        }
        function fragStatus(msg){document.getElementById("fragmentStatus").textContent=msg;}
        function fragmentTarget(){return tuneEnabled()?String(tuneCurrent()):fragScope.value;}
        function fragmentEditable(){return state.fragment.enabled&&(!tuneEnabled()||tuneMovable(tuneCurrent()));}
        function fragmentMap(){var scope=fragmentTarget();return scope==="all"?state.fragment.global:state.fragment.layers[Number(scope)];}
        function fragmentExplicit(){return fragmentMap()[fragShape.value]||null;}
        function fragmentPickerUI(){
          var h=Number(fragHue.value),s=Number(fragSat.value),l=Number(fragLight.value),space=fragSpace.value;
          document.getElementById("fragmentHueVal").textContent=h+"°";document.getElementById("fragmentSatVal").textContent=s+"%";document.getElementById("fragmentLightVal").textContent=l+"%";
          document.getElementById("fragmentSatLabel").textContent=space==="oklch"?"クロマ（色域内）":"彩度";
          document.getElementById("fragmentLightLabel").textContent=space==="oklch"?"知覚明度":"明度";
          fragWheel.setAttribute("aria-valuenow",String(h));
          var marker=document.getElementById("fragmentWheelMarker");marker.style.transform="rotate("+h+"deg)";marker.style.color=fragDraft;
          var key=space+":"+l;
          if(fragLastWheel!==key){
            var colors=[];for(var i=0;i<=24;i++)colors.push(fragmentHex(fragmentRGB(i*15,1,l/100,space))+" "+(i*15)+"deg");
            fragWheel.style.background="conic-gradient("+colors.join(",")+")";fragLastWheel=key;
          }
          fragHex.value=fragDraft;fragNative.value=fragDraft;
        }
        function fragmentSetDraft(hex){
          if(!/^#[0-9a-f]{6}$/i.test(hex))return false;
          fragDraft=hex.toLowerCase();var v=fragmentCoordinates(fragDraft,fragSpace.value);
          fragHue.value=String(Math.round(v[0])%360);fragSat.value=String(Math.round(v[1]*100));fragLight.value=String(Math.round(v[2]*100));fragmentPickerUI();return true;
        }
        function fragmentFromSliders(){fragDraft=fragmentHex(fragmentRGB(Number(fragHue.value),Number(fragSat.value)/100,Number(fragLight.value)/100,fragSpace.value));fragmentPickerUI();}
        function syncFragmentUI(){
          if(!fragScope)return;
          if(tuneEnabled())fragScope.value=String(tuneCurrent());
          fragScope.disabled=tuneEnabled();
          var active=state.fragment.enabled,editable=fragmentEditable(),r=fragmentExplicit(),count=r?r.colors.length:0;
          var toggle=document.getElementById("fragmentToggle");toggle.disabled=tuneEnabled();toggle.setAttribute("aria-pressed",String(active));toggle.textContent="フラグメントカラー："+(active?"オン":"オフ");
          document.getElementById("fragmentVal").textContent=active?"オン":"オフ";document.getElementById("fragmentTools").hidden=!active;
          if(!active)return;
          fragSlot=Math.max(0,Math.min(fragSlot,count-1));
          document.getElementById("fragmentRuleInfo").textContent=(r?"登録 "+count+" / 8 色":fragmentTarget()!=="all"&&state.fragment.global[fragShape.value]?"共通設定を継承":"通常パレットを使用")+(editable?"":" ／ 固定済み・編集不可");
          document.querySelectorAll("[data-fragment-slot]").forEach(function(b){var i=Number(b.getAttribute("data-fragment-slot"));b.hidden=i>=count;b.disabled=i>=count;b.setAttribute("aria-pressed",String(i===fragSlot&&i<count));if(i<count){b.style.background=r.colors[i];b.textContent=r.colors[i].toUpperCase();b.setAttribute("aria-label","登録色 "+(i+1)+" "+r.colors[i]);}});
          document.getElementById("fragmentAdd").disabled=!editable||count>=8;document.getElementById("fragmentReplace").disabled=!editable||!count;
          document.getElementById("fragmentRemove").disabled=!editable||!count;document.getElementById("fragmentClear").disabled=!editable||!count;
          var dye=document.getElementById("fragmentDye");dye.disabled=!editable||!count;dye.value=r&&!r.dye?"keep":"allow";
        }
        function fragmentSelection(){fragSlot=0;var r=fragmentExplicit(),inherited=fragmentTarget()!=="all"&&state.fragment.global[fragShape.value];if(r||inherited)fragmentSetDraft((r||inherited).colors[0]);syncFragmentUI();}
        function fragmentCommit(op){
          if(!fragmentEditable())return;
          var map=fragmentMap(),shape=fragShape.value,scope=fragmentTarget(),r=map[shape],colors=r?r.colors.slice():[],dye=r?r.dye:true;
          if(op==="add"){if(colors.length>=8)return;colors.push(fragDraft);fragSlot=colors.length-1;}
          else if(op==="replace"&&colors.length)colors[fragSlot]=fragDraft;
          else if(op==="remove"&&colors.length)colors.splice(fragSlot,1);
          else if(op==="clear")colors=[];
          else return;
          if(colors.length)map[shape]={colors:colors,dye:dye};else delete map[shape];
          recolorFragments(shape,scope);syncFragmentUI();fragStatus("設定を反映しました。");poke();
        }
        document.getElementById("fragmentToggle").addEventListener("click",function(){if(tuneEnabled())return;state.fragment.enabled=!state.fragment.enabled;recolorFragments(null,"all");fragmentSelection();poke();});
        [fragScope,fragShape].forEach(function(el){el.addEventListener("change",fragmentSelection);});
        fragSpace.addEventListener("change",function(){fragmentSetDraft(fragDraft);});
        [fragHue,fragSat,fragLight].forEach(function(el){el.addEventListener("input",fragmentFromSliders);});
        fragNative.addEventListener("input",function(){fragmentSetDraft(fragNative.value);});
        fragHex.addEventListener("change",function(){if(!fragmentSetDraft(fragHex.value)){fragStatus("HEXは #RRGGBB 形式で指定してください。");fragHex.value=fragDraft;}});
        function fragmentWheelAt(e){var rect=fragWheel.getBoundingClientRect();if(!rect.width||!rect.height)return;var x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;fragHue.value=String(Math.round((Math.atan2(x,-y)*180/Math.PI+360)%360)%360);fragmentFromSliders();}
        fragWheel.addEventListener("pointerdown",function(e){if(e.button!=null&&e.button!==0)return;fragWheelPointer=e.pointerId;try{fragWheel.setPointerCapture(e.pointerId);}catch(err){}fragmentWheelAt(e);});
        fragWheel.addEventListener("pointermove",function(e){if(fragWheelPointer!==null&&fragWheelPointer===e.pointerId)fragmentWheelAt(e);});
        ["pointerup","pointercancel","lostpointercapture"].forEach(function(k){fragWheel.addEventListener(k,function(){fragWheelPointer=null;});});
        fragWheel.addEventListener("keydown",function(e){if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].indexOf(e.key)<0)return;var h=Number(fragHue.value);fragHue.value=String(e.key==="Home"?0:e.key==="End"?359:(h+(e.key==="ArrowLeft"||e.key==="ArrowDown"?359:1))%360);fragmentFromSliders();if(e.preventDefault)e.preventDefault();});
        document.querySelectorAll("[data-fragment-slot]").forEach(function(b){b.addEventListener("click",function(){var r=fragmentExplicit(),i=Number(b.getAttribute("data-fragment-slot"));if(!r||i>=r.colors.length)return;fragSlot=i;fragmentSetDraft(r.colors[i]);syncFragmentUI();});});
        ["Add","Replace","Remove","Clear"].forEach(function(op){document.getElementById("fragment"+op).addEventListener("click",function(){fragmentCommit(op.toLowerCase());});});
        document.getElementById("fragmentDye").addEventListener("change",function(){var r=fragmentExplicit();if(!fragmentEditable()||!r)return;r.dye=this.value!=="keep";if(!r.dye)recolorFragments(fragShape.value,fragmentTarget());poke();});
        fragmentSetDraft(fragDraft);syncFragmentUI();
        var materialScope=document.getElementById("materialScope"),materialShape=document.getElementById("materialShape"),materialInputs=Array.prototype.slice.call(document.querySelectorAll("[data-material-weight]")),materialDraft=legacyMaterialWeights(state.materials);
        materialScope.value="all";materialShape.value="*";
        function materialTarget(){return tuneEnabled()?String(tuneCurrent()):materialScope.value;}
        function materialMap(){return materialTarget()==="all"?state.materialDesign.global:state.materialDesign.layers[Number(materialTarget())];}
        function materialEditable(){return state.materialDesign.enabled&&(!tuneEnabled()||tuneMovable(tuneCurrent()));}
        function materialDraftUI(){
          var sum=materialDraft.reduce(function(a,b){return a+b;},0);
          materialInputs.forEach(function(el,i){el.value=String(materialDraft[i]);el.disabled=!materialEditable();document.getElementById("materialPercent"+i).textContent=(sum?Math.round(materialDraft[i]/sum*1000)/10:0)+"%";});
          document.getElementById("materialApply").disabled=!materialEditable()||!sum;
        }
        function syncMaterialUI(){
          if(!materialScope)return;
          if(tuneEnabled())materialScope.value=String(tuneCurrent());
          materialScope.disabled=tuneEnabled();materialShape.disabled=!state.materialDesign.enabled;
          var on=state.materialDesign.enabled,editable=materialEditable(),explicit=materialMap()[materialShape.value];
          var t=document.getElementById("materialDesignToggle");t.disabled=tuneEnabled();t.setAttribute("aria-pressed",String(on));t.textContent="フラグメントマテリアル："+(on?"オン":"オフ");
          document.getElementById("materialDesignVal").textContent=on?"オン":"オフ";document.getElementById("materialDesignTools").hidden=!on;
          document.getElementById("materialRuleInfo").textContent=(explicit?"個別比率を指定中":"共通または通常設定を継承")+(editable?"":" ／ 編集不可");
          document.getElementById("materialClear").disabled=!editable||!explicit;
          document.getElementById("materialDefault").disabled=!editable;
          materialDraftUI();
        }
        function materialSelection(){
          if(tuneEnabled())materialScope.value=String(tuneCurrent());
          var k=materialShape.value,m=state.materialDesign,layer=materialTarget(),r=materialMap()[k];
          if(!r)r=layer==="all"?(m.global[k]||m.global["*"]):materialRule(k,Number(layer));
          materialDraft=(r||legacyMaterialWeights(state.materials)).slice();syncMaterialUI();
        }
        function materialCommit(clear){
          if(!materialEditable()||!clear&&!materialDraft.some(function(n){return n>0;}))return;
          var old=normalizeMaterialDesign(state.materialDesign),k=materialShape.value,map=materialMap(),scope=materialTarget();
          if(clear)delete map[k];else map[k]=materialDraft.slice();
          reassignMaterials(scope,k,old,false);materialSelection();document.getElementById("materialDesignStatus").textContent="素材の指定を反映しました。";poke();
        }
        document.getElementById("materialDesignToggle").addEventListener("click",function(){if(tuneEnabled())return;var old=normalizeMaterialDesign(state.materialDesign);state.materialDesign.enabled=!state.materialDesign.enabled;reassignMaterials("all","*",old,false);materialSelection();poke();});
        [materialScope,materialShape].forEach(function(el){el.addEventListener("change",materialSelection);});
        materialInputs.forEach(function(el,i){el.addEventListener("input",function(){materialDraft[i]=Math.max(0,Math.min(100,Math.round(Number(el.value)||0)));materialDraftUI();});});
        document.getElementById("materialApply").addEventListener("click",function(){materialCommit(false);});
        document.getElementById("materialClear").addEventListener("click",function(){materialCommit(true);});
        document.getElementById("materialDefault").addEventListener("click",function(){if(materialEditable()){materialDraft=legacyMaterialWeights(state.materials);materialDraftUI();}});
        materialSelection();
        var sizeScope=document.getElementById("sizeScope"),sizeScale=document.getElementById("sizeScale"),sizeSpread=document.getElementById("sizeSpread");
        sizeScope.value="all";
        function sizeTarget(){return tuneEnabled()?String(tuneCurrent()):sizeScope.value;}
        function sizeEditable(){return !tuneEnabled()||tuneMovable(tuneCurrent());}
        function sizeDraftUI(){
          document.getElementById("sizeScaleVal").textContent=sizeScale.value+"%";document.getElementById("sizeSpreadVal").textContent=sizeSpread.value+"%";
          var rule={scale:Number(sizeScale.value),spread:Number(sizeSpread.value)};
          document.getElementById("sizeRangeVal").textContent="半径（筒の半径に対して）約 "+(sizeRadius(rule,0)*100).toFixed(1)+"〜"+(sizeRadius(rule,1)*100).toFixed(1)+"%";
        }
        function sizeSelection(){
          if(tuneEnabled())sizeScope.value=String(tuneCurrent());
          var scope=sizeTarget(),editable=sizeEditable(),rule=scope==="all"?state.sizeDesign.global:sizeRule(Number(scope));
          sizeScope.disabled=tuneEnabled();sizeScale.disabled=sizeSpread.disabled=!editable;
          sizeScale.value=String(rule.scale);sizeSpread.value=String(rule.spread);
          document.getElementById("sizeApply").disabled=!editable;document.getElementById("sizeReset").disabled=!editable;
          document.getElementById("sizeRuleInfo").textContent=(scope==="all"?"全層共通":state.sizeDesign.layers[Number(scope)]?"層別指定":"共通設定を継承")+(editable?"":" ／ 固定済み");
          document.getElementById("sizeDesignVal").textContent=sizeDesignRecipe()?"調整済み":"標準";sizeDraftUI();
        }
        function sizeCommit(reset){
          if(!sizeEditable())return;
          var prior=normalizeSizeDesign(state.sizeDesign),scope=sizeTarget(),r=reset?defaultSizeRule():{scale:Number(sizeScale.value),spread:Number(sizeSpread.value)};
          if(!Number.isInteger(r.scale)||r.scale<25||r.scale>175||!Number.isInteger(r.spread)||r.spread<0||r.spread>150)return;
          if(scope==="all")state.sizeDesign.global=r;else state.sizeDesign.layers[Number(scope)]=reset?null:r;
          resizeFragments(scope,prior);sizeSelection();document.getElementById("sizeStatus").textContent="サイズを反映しました。欠片数は変更していません。";poke();
        }
        sizeScope.addEventListener("change",sizeSelection);[sizeScale,sizeSpread].forEach(function(el){el.addEventListener("input",sizeDraftUI);});
        document.getElementById("sizeApply").addEventListener("click",function(){sizeCommit(false);});
        document.getElementById("sizeReset").addEventListener("click",function(){sizeCommit(true);});
        sizeSelection();
        var mutateMsg = document.getElementById("mutateMsg");
        function shuffleArr(arr) {
          for (var i = arr.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
          }
          return arr;
        }
        document.getElementById("mutateBtn").addEventListener("click", function () {
          if(tuneGuard())return;
          var ops = [
            function () { // 分割をわずかにずらす
              if (state.mirror === "three" || state.mirror === "four") return null;
              var d = Math.random() < 0.5 ? -1 : 1;
              var nv = Math.max(3, Math.min(state.segments>24?48:24, state.segments + d));
              if (nv === state.segments) return null;
              var old = state.segments;
              state.segments = nv;
              document.querySelectorAll("[data-seg]").forEach(function (b) {
                b.setAttribute("aria-pressed", String(parseFloat(b.getAttribute("data-seg")) === nv));
              });
              [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function (list) { list.forEach(function (p) { foldPieceIntoSector(p); }); });
              return "分割が " + old.toFixed(1) + " → " + nv.toFixed(1);
            },
            function () { // 速さを少しだけ
              var d = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.floor(Math.random() * 7));
              var nv = Math.max(0, Math.min(100, parseInt(speedInput.value, 10) + d));
              if (nv === parseInt(speedInput.value, 10)) return null;
              speedInput.value = String(nv);
              applySpeed();
              return "巡る速さが「" + speedVal.textContent + "」に";
            },
            function () { // 粘度を少しだけ
              var d = (Math.random() < 0.5 ? -1 : 1) * (8 + Math.floor(Math.random() * 8));
              var nv = Math.max(0, Math.min(100, parseInt(viscInput.value, 10) + d));
              if (nv === parseInt(viscInput.value, 10)) return null;
              viscInput.value = String(nv);
              applyVisc();
              return "粘度が「" + viscVal.textContent + "」に";
            },
            function () { // 欠片の数を少しだけ
              var d = (Math.random() < 0.5 ? -1 : 1) * (3 + Math.floor(Math.random() * 4));
              var nv = Math.max(8, Math.min(56, pieces.length + d));
              if (nv === pieces.length) return null;
              countInput.value = String(nv);
              countVal.textContent = nv + " 個";
              setCount(nv);
              return "欠片が " + nv + " 個に";
            },
            function () { // 外装を別のものへ
              var keys = Object.keys(SHELLS).filter(function (k) { return k !== state.shell; });
              var nk = keys[Math.floor(Math.random() * keys.length)];
              state.shell = nk;
              document.querySelectorAll("[data-shell]").forEach(function (x) {
                x.setAttribute("aria-pressed", String(x.getAttribute("data-shell") === nk));
              });
              return "外装が「" + SHELLS[nk].name + "」に";
            },
            function () { // 光を別のものへ（自動は外れる）
              var keys = Object.keys(LIGHT_NAMES).filter(function (k) { return k !== state.light; });
              var nk = keys[Math.floor(Math.random() * keys.length)];
              setLight(nk);
              return "光が「" + LIGHT_NAMES[nk] + "」に";
            },
            function () { // 形をひとつ付け外し
              var s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
              var on = state.shapesOn[s];
              if (on && activeShapes().length <= 1) return null;
              state.shapesOn[s] = !on;
              syncShapeChips();
              [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function (list,layer) {
                function replace(j,shape){var prior=list[j],np=makePiece(false,shape,layer);np.x=prior.x;np.y=prior.y;np.r=prior.r;list[j]=np;}
                if(on){for(var j=0;j<list.length;j++)if(list[j].shape===s)replace(j);}
                else{var n=Math.max(1,Math.floor(list.length*.3)),indices=list.map(function(_,j){return j;});for(var i=0;i<n&&indices.length;i++)replace(indices.splice(Math.floor(Math.random()*indices.length),1)[0],s);}
              
              });
              var names = SHAPE_NAMES;
              return on ? ("形から「" + names[s] + "」が外れた") : ("形に「" + names[s] + "」が加わった");
            }
          ];
          var order = shuffleArr(ops.map(function (_, i) { return i; }));
          var want = 1 + Math.floor(Math.random() * 3); // 1〜3項目
          var descs = [];
          for (var k = 0; k < order.length && descs.length < want; k++) {
            var d = ops[order[k]]();
            if (d) descs.push(d);
          }
          mutateMsg.textContent = descs.length ? ("変異しました：" + descs.join(" ／ ")) : "今回は変わりませんでした。もう一度押してみてください。";
          refreshStatus();
          ensureAudio(); chime(4, 0.4);
          poke();
        });


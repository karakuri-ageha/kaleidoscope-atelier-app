"use strict";
        /* ================= 色調仕上げ：sRGBの画面後処理 ================= */
        var GRADE_DEFAULT = {enabled:false,space:"hsl",amount:100,exposure:0,contrast:0,saturation:0,temp:0,tint:0,balance:0,shadowHue:0,shadowSat:0,shadowLift:0,midHue:0,midSat:0,midLift:0,highHue:0,highSat:0,highLift:0};
        var GRADE_RANGES = {"amount":[0,100],"exposure":[-200,200],"contrast":[-100,100],"saturation":[-100,100],"temp":[-100,100],"tint":[-100,100],"balance":[-100,100],"shadowHue":[0,359],"shadowSat":[0,100],"shadowLift":[-100,100],"midHue":[0,359],"midSat":[0,100],"midLift":[-100,100],"highHue":[0,359],"highSat":[0,100],"highLift":[-100,100]};
        var GRADE_TONES = ["shadow","mid","high"];
        var GRADE_PRESETS = {
          none: {},
          cinema: {enabled:true,contrast:28,saturation:-18,shadowHue:195,shadowSat:38,highHue:38,highSat:28},
          amber: {enabled:true,temp:37,contrast:10,midHue:36,midSat:28,highHue:49,highSat:22},
          night: {enabled:true,exposure:-35,contrast:22,temp:-25,shadowHue:220,shadowSat:40,midHue:245,midSat:18},
          violet: {enabled:true,shadowHue:264,shadowSat:40,midHue:295,midSat:22,highHue:330,highSat:18},
          ice: {enabled:true,temp:-42,saturation:12,shadowHue:214,shadowSat:36,highHue:184,highSat:22},
          festival: {enabled:true,saturation:45,contrast:24,highHue:48,highSat:16},
          dream: {enabled:true,exposure:15,contrast:-24,shadowHue:275,shadowSat:25,midHue:322,midSat:22,highLift:20},
          nostalgia: {enabled:true,contrast:-26,saturation:-44,temp:22,shadowLift:16,midHue:43,midSat:24}
        };
        function gradeClamp(v,lo,hi) { return Math.max(lo,Math.min(hi,v)); }
        function normalizeGrade(value) {
          var g = Object.assign({},GRADE_DEFAULT);
          if (value == null) return g;
          if (typeof value !== "object" || Array.isArray(value)) throw new Error("grade");
          if (typeof value.enabled !== "boolean") throw new Error("grade enabled");
          g.enabled=value.enabled;
          if(value.space!==undefined && value.space!=="hsl" && value.space!=="oklch") throw new Error("grade space");
          g.space=value.space===undefined?"hsl":value.space;
          Object.keys(GRADE_RANGES).forEach(function(k){
            var v=value[k], bounds=GRADE_RANGES[k];
            if (!Number.isInteger(v) || v<bounds[0] || v>bounds[1]) throw new Error("grade "+k);
            g[k]=v;
          });
          return g;
        }
        function gradeRecipe(g) { return JSON.stringify(g) === JSON.stringify(GRADE_DEFAULT) ? undefined : Object.assign({},g); }
        function gradeActive(g) {
          return g.enabled && g.amount>0 && (g.exposure!==0 || g.contrast!==0 || g.saturation!==0 || g.temp!==0 || g.tint!==0 || GRADE_TONES.some(function(k){return g[k+"Sat"]!==0 || g[k+"Lift"]!==0;}));
        }
        function gradeColor(h,l) {
          var c=1-Math.abs(2*l-1), x=c*(1-Math.abs((h/60)%2-1)), m=l-c/2;
          var rgb=[[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(h/60)];
          return rgb.map(function(v){return v+m;});
        }
        // OKLCH (D65) -> linear sRGB; gamut mapping reduces C at fixed L and H.
        var GRADE_OK_LIGHT=[.40,.65,.82], gradeWheelImages={};
        function gradeOklchLinear(L,C,h) {
          var a=C*Math.cos(h*Math.PI/180), b=C*Math.sin(h*Math.PI/180);
          var l=Math.pow(L+.3963377774*a+.2158037573*b,3);
          var m=Math.pow(L-.1055613458*a-.0638541728*b,3);
          var s=Math.pow(L-.0894841775*a-1.2914855480*b,3);
          return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.7076147010*s];
        }
        function gradeInGamut(rgb) { return rgb.every(function(v){return v>=-1e-7&&v<=1+1e-7;}); }
        function gradeMaxChroma(L,h) {
          var lo=0,hi=.5;
          for(var i=0;i<16;i++){var mid=(lo+hi)/2;if(gradeInGamut(gradeOklchLinear(L,mid,h)))lo=mid;else hi=mid;}
          return lo;
        }
        function gradeOklchRGB(L,C,h) {
          var rgb=gradeOklchLinear(L,C,h);
          if(!gradeInGamut(rgb)) rgb=gradeOklchLinear(L,Math.min(C,gradeMaxChroma(L,h)),h);
          return rgb.map(function(v){v=gradeClamp(v,0,1);return v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055;});
        }
        function gradeRgbCSS(rgb) {return "rgb("+rgb.map(function(v){return Math.round(v*255);}).join(",")+")";}
        function gradeToneChroma(g,k,i) {return gradeMaxChroma(GRADE_OK_LIGHT[i],g[k+"Hue"])*g[k+"Sat"]/100;}
        function gradeToneColor(g,k,i) {return g.space==="oklch"?gradeOklchRGB(GRADE_OK_LIGHT[i],gradeToneChroma(g,k,i),g[k+"Hue"]):gradeColor(g[k+"Hue"],[.28,.5,.75][i]);}
        // Cached sampled wheel: center C=0; edge is the sRGB gamut boundary for that L/H.
        function gradeWheelImage(i) {
          if(gradeWheelImages[i])return gradeWheelImages[i];
          var L=GRADE_OK_LIGHT[i], svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">';
          for(var k=0;k<60;k++){
            var h=k*6+3,max=gradeMaxChroma(L,h), a=k*Math.PI/30,b=(k+1)*Math.PI/30;
            for(var j=0;j<12;j++){
              var r=j*100/12,R=(j+1)*100/12;
              function point(radius,angle){return (100+radius*Math.cos(angle)).toFixed(2)+','+(100+radius*Math.sin(angle)).toFixed(2);}
              var c=gradeRgbCSS(gradeOklchRGB(L,max*(j+.5)/12,h));
              svg+='<path fill="'+c+'" stroke="'+c+'" stroke-width="0.4" d="M'+point(r,a)+' L'+point(R,a)+' A'+R+','+R+' 0 0 1 '+point(R,b)+' L'+point(r,b)+(r?' A'+r+','+r+' 0 0 0 '+point(r,a):'')+' Z"/>';
            }
          }
          svg+='</svg>';
          return gradeWheelImages[i]='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
        }
        function gradePlan(g) {
          if (!gradeActive(g)) return null;
          var amount=g.amount/100, sat=1+g.saturation/100, contrast=1+g.contrast/200;
          var gain=Math.pow(2,g.exposure/100)*contrast, weights=[.2126,.7152,.0722];
          var offsets=[g.temp*.0012+g.tint*.0005,-g.tint*.0009,-g.temp*.0012+g.tint*.0005];
          var matrix=[];
          for(var r=0;r<3;r++){
            for(var c=0;c<3;c++) matrix.push((r===c?1-amount:0)+amount*gain*((r===c?sat:0)+(1-sat)*weights[c]));
            matrix.push(0,amount*(.5*(1-contrast)+offsets[r]));
          }
          // Work on opaque RGB; the final SVG composite restores SourceGraphic alpha once.
          matrix.push(0,0,0,0,1);
          var tone=GRADE_TONES.map(function(k,i){
            var hue=gradeToneColor(g,k,i), a=g[k+"Sat"]/100*.55*amount;
            var lift=g[k+"Lift"]/100, b=Math.abs(lift)*.45*amount, opacity=a+b-a*b;
            var rgb=hue.map(function(v){return opacity?gradeClamp((v*a*(1-b)+(lift>0?1:0)*b)/opacity,0,1):0;});
            // feFlood accepts 8-bit sRGB; use the same quantized values for captures.
            rgb=rgb.map(function(v){return Math.round(v*255)/255;});
            var table=[];
            for(var j=0;j<=16;j++){
              var t=gradeClamp(j/16+g.balance*.0025,0,1);
              table.push(i===0?Math.max(0,1-2*t):i===1?1-Math.abs(2*t-1):Math.max(0,2*t-1));
            }
            return {rgb:rgb,opacity:opacity,table:table};
          });
          return {matrix:matrix,tone:tone};
        }
        function gradeApplyPixel(plan,r,g,b) {
          var m=plan.matrix, rgb=[r,g,b].map(function(_,i){var k=i*5;return gradeClamp(m[k]*r+m[k+1]*g+m[k+2]*b+m[k+4],0,1);});
          var luma=gradeClamp(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2],0,1)*16;
          var j=Math.min(15,Math.floor(luma)), f=luma-j;
          plan.tone.forEach(function(t){
            var a=t.opacity*(t.table[j]*(1-f)+t.table[j+1]*f);
            for(var k=0;k<3;k++) rgb[k]=rgb[k]*(1-a)+t.rgb[k]*a;
          });
          return rgb;
        }
        function gradeCaptureRegion(c,source,x,y,w,h,sourceRect) {
          var plan=gradePlan(state.grade);
          function draw(target,dx,dy){if(sourceRect)target.drawImage(source,sourceRect.x,sourceRect.y,sourceRect.w,sourceRect.h,dx,dy,w,h);else target.drawImage(source,dx,dy,w,h);}
          if(!plan){draw(c,x,y);return;}
          // Preserve fractional placement while grading transparent pixels before the JPEG backdrop.
          var x0=Math.floor(x), y0=Math.floor(y), x1=Math.ceil(x+w), y1=Math.ceil(y+h);
          if(x1<=x0||y1<=y0)return;
          var layer=document.createElement("canvas");
          layer.width=x1-x0;layer.height=y1-y0;
          var lc=layer.getContext("2d",{willReadFrequently:true});
          draw(lc,x-x0,y-y0);
          var data=lc.getImageData(0,0,layer.width,layer.height), p=data.data;
          for(var i=0;i<p.length;i+=4){
            if(p[i+3]===0)continue;
            var rgb=gradeApplyPixel(plan,p[i]/255,p[i+1]/255,p[i+2]/255);
            p[i]=Math.round(rgb[0]*255);p[i+1]=Math.round(rgb[1]*255);p[i+2]=Math.round(rgb[2]*255);
          }
          lc.putImageData(data,0,0);
          c.drawImage(layer,x0,y0);
        }
        function gradePresetValue(key,space) { return Object.assign({},GRADE_DEFAULT,GRADE_PRESETS[key],{space:space||"hsl"}); }
        function gradePresetName(g) {
          return Object.keys(GRADE_PRESETS).find(function(k){return JSON.stringify(gradePresetValue(k,g.space))===JSON.stringify(g);}) || "custom";
        }
        function syncGradeUI() {
          var g=state.grade, plan=gradePlan(g), toggle=document.getElementById("gradeToggle"), preset=document.getElementById("gradePreset");
          toggle.setAttribute("aria-pressed",String(g.enabled));toggle.textContent="色調仕上げ："+(g.enabled?"オン":"オフ");
          preset.value=gradePresetName(g);
          document.getElementById("gradeSpace").value=g.space;
          document.getElementById("gradeSpaceNote").textContent=g.space==="oklch"?"OKLCH：階調ごとの知覚明度を固定し、半径で表示可能なクロマと着色の強さを選びます。出力はsRGBです。":"従来方式：HSLの色相と着色の強さを選びます。";
          document.getElementById("gradeVal").textContent=!g.enabled?"なし":plan?"調整中":"標準";
          document.querySelectorAll("[data-grade-field]").forEach(function(el){
            var k=el.getAttribute("data-grade-field");el.value=String(g[k]);
            document.getElementById("grade-val-"+k).textContent=k==="exposure"?(g[k]/100).toFixed(2)+" EV":String(g[k])+(k.endsWith("Hue")?"°":"");
          });
          GRADE_TONES.forEach(function(k,i){
            var a=g[k+"Hue"]*Math.PI/180, r=g[k+"Sat"]/2, marker=document.getElementById("grade-marker-"+k);
            marker.style.left=(50+Math.cos(a)*r)+"%";marker.style.top=(50+Math.sin(a)*r)+"%";
            var isOK=g.space==="oklch", c=gradeToneChroma(g,k,i);
            document.getElementById("grade-wheel-"+k).style.backgroundImage=isOK?gradeWheelImage(i):"";
            document.getElementById("grade-strength-"+k).textContent=isOK?"クロマ / 着色の強さ":"色の強さ";
            if(isOK)document.getElementById("grade-val-"+k+"Sat").textContent=c.toFixed(3)+" / "+g[k+"Sat"]+"%";
            document.getElementById("grade-swatch-"+k).style.background=isOK?gradeRgbCSS(gradeToneColor(g,k,i)):"hsl("+g[k+"Hue"]+" "+g[k+"Sat"]+"% "+[28,50,75][i]+"%)";
          });
          var filter=plan?"url(#workshopGradeFilter)":"none";
          if(plan){
            document.getElementById("gradeMatrix").setAttribute("values",plan.matrix.join(" "));
            plan.tone.forEach(function(t,i){
              var k=GRADE_TONES[i], flood=document.getElementById("grade-flood-"+k);
              document.getElementById("grade-mask-"+k).setAttribute("tableValues",t.table.join(" "));
              flood.setAttribute("flood-color","rgb("+t.rgb.map(function(v){return Math.round(v*255);}).join(",")+")");
              flood.setAttribute("flood-opacity",String(t.opacity));
            });
          }
          document.getElementById("scope").style.filter=filter;
          document.getElementById("scope2").style.filter=filter;
        }
        function setGrade(value) { state.grade=normalizeGrade(value);syncGradeUI();if(typeof frameDirty!=="undefined")frameDirty=true; }
        function editGrade(changes) { setGrade(Object.assign({},state.grade,changes,{enabled:true}));poke(); }
        state.grade=normalizeGrade(null);
        function initGrade(){
          syncGradeUI();
          document.getElementById("gradeToggle").addEventListener("click",function(){setGrade(Object.assign({},state.grade,{enabled:!state.grade.enabled}));poke();});
          document.getElementById("gradeSpace").addEventListener("change",function(){if(this.value==="hsl"||this.value==="oklch"){setGrade(Object.assign({},state.grade,{space:this.value}));poke();}});
          document.getElementById("gradeReset").addEventListener("click",function(){setGrade(gradePresetValue("none",state.grade.space));poke();});
          document.getElementById("gradePreset").addEventListener("change",function(){if(Object.prototype.hasOwnProperty.call(GRADE_PRESETS,this.value)){setGrade(gradePresetValue(this.value,state.grade.space));poke();}});
          document.querySelectorAll("[data-grade-field]").forEach(function(el){el.addEventListener("input",function(){
            var k=el.getAttribute("data-grade-field"),v=Number(el.value);if(Number.isInteger(v)&&v>=GRADE_RANGES[k][0]&&v<=GRADE_RANGES[k][1]){var change={};change[k]=v;editGrade(change);}
          });});
          document.querySelectorAll("[data-grade-wheel]").forEach(function(wheel){
            var pointer=null,k=wheel.getAttribute("data-grade-wheel");
            function update(e){
              var r=wheel.getBoundingClientRect(), radius=Math.min(r.width,r.height)/2;if(radius<=0)return;
              var x=(e.clientX-r.left-r.width/2)/radius,y=(e.clientY-r.top-r.height/2)/radius,d=Math.hypot(x,y);
              var change={};change[k+"Hue"]=d<.01?state.grade[k+"Hue"]:(Math.round(Math.atan2(y,x)*180/Math.PI)+360)%360;change[k+"Sat"]=Math.round(Math.min(1,d)*100);
              editGrade(change);
            }
            wheel.addEventListener("pointerdown",function(e){if(pointer!==null||(e.button!=null&&e.button!==0))return;pointer=e.pointerId;if(wheel.setPointerCapture)wheel.setPointerCapture(pointer);update(e);});
            wheel.addEventListener("pointermove",function(e){if(pointer===e.pointerId)update(e);});
            ["pointerup","pointercancel","lostpointercapture"].forEach(function(name){wheel.addEventListener(name,function(e){if(pointer===e.pointerId)pointer=null;});});
          });
        }

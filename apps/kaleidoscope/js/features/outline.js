"use strict";

        /* 輪郭調整。初期値では従来描画を維持する。 */
        var OUTLINE_KEY="mangekyo-koubou:outline:v1";
        var OUTLINE_FIELDS=["sharp","soft","width","opacity","contrast","protect","micro"];
        var OUTLINE_PRESETS={dream:[0,80,35,45,0,0,0],soft:[0,40,45,60,0,10,15],natural:[0,0,50,70,0,0,0],crisp:[45,0,55,75,35,45,65],sharp:[80,0,65,85,65,75,85]};
        var OUTLINE_LABELS={dream:"ドリーム",soft:"ソフト",natural:"ナチュラル",crisp:"クリスプ",sharp:"シャープ",custom:"カスタム"};
        function normalizeOutline(raw){
          raw=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw:{};
          var mode=Object.prototype.hasOwnProperty.call(OUTLINE_LABELS,raw.mode)?raw.mode:"natural",values=OUTLINE_PRESETS[mode]||OUTLINE_PRESETS.natural,out={mode:mode};
          OUTLINE_FIELDS.forEach(function(k,i){var v=raw[k];out[k]=mode==="custom"&&Number.isInteger(v)&&v>=0&&v<=100?v:values[i];});return out;
        }
        var outlineSettings=normalizeOutline(null),outlineEnabled=false,outlineMaskCanvas=null,outlineBloomCanvas=null,outlineScratch=null;
        function outlineActive(){return outlineEnabled;}
        function outlineSync(){
          outlineEnabled=OUTLINE_FIELDS.some(function(k,i){return outlineSettings[k]!==OUTLINE_PRESETS.natural[i];});
          document.getElementById("outlineVal").textContent=OUTLINE_LABELS[outlineSettings.mode];
          document.querySelectorAll("[data-outline-mode]").forEach(function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-outline-mode")===outlineSettings.mode));});
          OUTLINE_FIELDS.forEach(function(k){document.getElementById("outline-"+k).value=String(outlineSettings[k]);document.getElementById("outline-"+k+"-value").textContent=outlineSettings[k]+"%";});
          if(!outlineSettings.protect){outlineMaskCanvas=null;outlineBloomCanvas=null;outlineScratch=null;}
        }
        function outlineSave(){
          outlineSync();frameDirty=true;if(typeof frameFailed!=="undefined")frameFailed=false;
          try{localStorage.setItem(OUTLINE_KEY,JSON.stringify(outlineSettings));document.getElementById("outlineStatus").textContent="端末設定に保存済み";}catch(e){document.getElementById("outlineStatus").textContent="保存できませんでした（画面内のみ有効）";}
        }
        function initOutline(){
          try{outlineSettings=normalizeOutline(JSON.parse(localStorage.getItem(OUTLINE_KEY)||"null"));}catch(e){outlineSettings=normalizeOutline(null);}
          document.querySelectorAll("[data-outline-mode]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-outline-mode");if(k==="custom")outlineSettings.mode="custom";else if(Object.prototype.hasOwnProperty.call(OUTLINE_PRESETS,k))outlineSettings=normalizeOutline({mode:k});else return;outlineSave();});});
          OUTLINE_FIELDS.forEach(function(k){var el=document.getElementById("outline-"+k);function apply(){var v=Number(el.value);if(!Number.isInteger(v)||v<0||v>100||v===outlineSettings[k])return;outlineSettings[k]=v;outlineSettings.mode="custom";outlineSave();}el.addEventListener("input",apply);el.addEventListener("change",apply);});
          document.getElementById("outlineReset").addEventListener("click",function(){outlineSettings=normalizeOutline(null);outlineSave();});outlineSync();
        }
        function outlinePiecePlan(r){
          var small=1-Math.min(1,Math.max(0,r-2)/12),micro=outlineSettings.micro/100*small;
          return {blur:Math.min(3.2,r*.24)*outlineSettings.soft/100*(1-micro*.9),width:Math.min(Math.max(.45,r*.18),Math.max(.5,r*.075)*(outlineSettings.width/50)),opacity:outlineSettings.opacity/100,sharp:Math.min(1,outlineSettings.sharp/100+micro*.55),contrast:outlineSettings.contrast/100};
        }
        function outlineBeginPiece(c,r){
          if(!outlineActive())return null;
          var plan=outlinePiecePlan(r);c.save();
          if(plan.blur>0){var m=typeof c.getTransform==="function"?c.getTransform():null,d=m?Math.max(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d)):1;c.filter="blur("+Math.min(5,plan.blur*d).toFixed(3)+"px)";}
          return plan;
        }
        function outlineBaseStroke(c){
          if(!outlineActive()){c.stroke();return;}var a=c.globalAlpha,w=c.lineWidth;
          if(outlineSettings.width>0&&outlineSettings.opacity>0){c.lineWidth=Math.max(.15,w*outlineSettings.width/50);c.globalAlpha=Math.min(1,a*outlineSettings.opacity/70);c.stroke();}
          c.globalAlpha=a;c.lineWidth=w;
        }
        function outlineFinishPiece(c,p,r,alpha,marble,plan){
          if(!plan)return;c.restore();
          if(outlineSettings.width<=0||plan.opacity<=0||!(plan.sharp>0||plan.contrast>0||marble&&(outlineSettings.width!==50||outlineSettings.opacity!==70)))return;
          c.save();try{
            c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;c.shadowColor="transparent";c.filter="none";
            if(marble){c.beginPath();c.arc(0,0,r,0,Math.PI*2);}else shapePath(c,p.shape,r);
            var n=/^#([0-9a-f]{6})$/i.exec(p.color||""),v=n?parseInt(n[1],16):0x808080,l=.2126*((v>>16)&255)+.7152*((v>>8)&255)+.0722*(v&255);
            c.lineJoin="round";c.lineCap="round";
            if(plan.contrast>0){c.lineWidth=plan.width*1.65;c.globalAlpha=alpha*plan.opacity*plan.contrast*.85;c.strokeStyle=l>140?"#101626":"#eef4ff";c.stroke();}
            if(plan.sharp>0||marble){c.lineWidth=plan.width;c.globalAlpha=alpha*plan.opacity*Math.max(plan.sharp,marble?.3:0);c.strokeStyle=l>195?"#34435b":"#e6f2ff";c.stroke();}
          }finally{c.restore();}
        }
        // 縮小画像の輝度・色・透明度の差を用い、ブルームの境界への重なりを抑える。
        function outlineEdgeMask(data,w,h,amount,scratch){
          if(data.length!==w*h*4)return null;
          var luminance=scratch&&scratch.luminance.length===w*h?scratch.luminance:new Float32Array(w*h),out=scratch&&scratch.out.length===data.length?scratch.out:new Uint8ClampedArray(data.length);
          for(var i=0;i<luminance.length;i++){var k=i*4;luminance[i]=(.2126*data[k]+.7152*data[k+1]+.0722*data[k+2])*data[k+3]/255;}
          for(var y=0;y<h;y++)for(var x=0;x<w;x++){
            var i=y*w+x,l=y*w+Math.max(0,x-1),r=y*w+Math.min(w-1,x+1),u=Math.max(0,y-1)*w+x,d=Math.min(h-1,y+1)*w+x;
            var edge=Math.max(Math.abs(luminance[r]-luminance[l]),Math.abs(luminance[d]-luminance[u]),Math.abs(data[r*4+3]-data[l*4+3]),Math.abs(data[d*4+3]-data[u*4+3]));
            for(var ch=0;ch<3;ch++)edge=Math.max(edge,.65*Math.abs(data[r*4+ch]*data[r*4+3]/255-data[l*4+ch]*data[l*4+3]/255),.65*Math.abs(data[d*4+ch]*data[d*4+3]/255-data[u*4+ch]*data[u*4+3]/255));
            var t=Math.max(0,Math.min(1,(edge-6)/64));out[i*4+3]=Math.round(255*amount*t*t*(3-2*t));
          }return out;
        }
        function outlineBloomMask(w,h,image){
          if(!outlineSettings.protect||!image||image.data.length!==w*h*4)return null;
          try{
            if(!outlineMaskCanvas)outlineMaskCanvas=document.createElement("canvas");
            if(outlineMaskCanvas.width!==w)outlineMaskCanvas.width=w;if(outlineMaskCanvas.height!==h)outlineMaskCanvas.height=h;
            var m=outlineMaskCanvas.getContext("2d");if(!m)return null;
            if(!outlineScratch||outlineScratch.w!==w||outlineScratch.h!==h){
              var maskImage=m.createImageData(w,h);
              outlineScratch={w:w,h:h,luminance:new Float32Array(w*h),out:maskImage.data,image:maskImage};
            }
            if(!outlineEdgeMask(image.data,w,h,outlineSettings.protect/100,outlineScratch))return null;
            m.putImageData(outlineScratch.image,0,0);return outlineMaskCanvas;
          }catch(e){return null;}
        }
        function outlineComposeBloom(c,source,mask,pw,ph,w,h,tier,strength){
          if(!mask)return false;
          try{
            if(!outlineBloomCanvas)outlineBloomCanvas=document.createElement("canvas");var a=outlineBloomCanvas;
            if(a.width!==pw)a.width=pw;if(a.height!==ph)a.height=ph;
            var m=a.getContext("2d");if(!m)return false;
            m.save();try{m.setTransform(1,0,0,1,0,0);m.globalAlpha=1;m.globalCompositeOperation="source-over";m.filter="none";m.clearRect(0,0,pw,ph);
              m.filter="blur("+Math.max(.25,(tier>=3?12:tier>=2?9:6)*pw/w).toFixed(3)+"px) brightness(1.12)";m.drawImage(source,0,0,pw,ph);
              m.filter="none";m.globalCompositeOperation="destination-out";m.drawImage(mask,0,0,pw,ph);
            }finally{m.restore();}
            c.save();try{c.globalCompositeOperation="screen";c.globalAlpha=strength*(tier>=3?.62:tier>=2?.52:.42);c.filter="none";c.drawImage(a,0,0,pw,ph,0,0,w,h);}finally{c.restore();}return true;
          }catch(e){return false;}
        }

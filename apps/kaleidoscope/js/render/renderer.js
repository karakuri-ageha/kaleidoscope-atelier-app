"use strict";
        /* ================= 描画 ================= */
        function shapePath(c, shape, r) {
          var i, a;
          c.beginPath();
          if (shape === "circle") {
            c.arc(0, 0, r, 0, Math.PI * 2);
          } else if (shape === "triangle") {
            for (i = 0; i < 3; i++) {
              a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
              if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            c.closePath();
          } else if (shape === "diamond") {
            c.moveTo(0, -r); c.lineTo(r * 0.66, 0); c.lineTo(0, r); c.lineTo(-r * 0.66, 0);
            c.closePath();
          } else if (shape === "star") {
            for (i = 0; i < 10; i++) {
              a = -Math.PI / 2 + i * Math.PI / 5;
              var rad = (i % 2 === 0) ? r : r * 0.48;
              if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
              else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
            }
            c.closePath();
          } else if (shape === "drop") {
            c.moveTo(0, -r);
            c.bezierCurveTo(r * 0.85, -r * 0.1, r * 0.72, r * 0.55, 0, r * 0.95);
            c.bezierCurveTo(-r * 0.72, r * 0.55, -r * 0.85, -r * 0.1, 0, -r);
          } else if (shape === "square" || shape === "hexagon" || shape === "octagon") {
            var sides=shape==="square"?4:shape==="hexagon"?6:8;
            for(i=0;i<sides;i++){a=-Math.PI/2+(shape==="square"?Math.PI/4:0)+i*Math.PI*2/sides;if(i===0)c.moveTo(Math.cos(a)*r,Math.sin(a)*r);else c.lineTo(Math.cos(a)*r,Math.sin(a)*r);}
            c.closePath();
          } else if (shape === "ring") {
            c.arc(0,0,r,0,Math.PI*2);c.closePath();c.moveTo(r*.53,0);c.arc(0,0,r*.53,0,Math.PI*2,true);c.closePath();
          } else if (shape === "crescent") {
            c.moveTo(0,-r);c.bezierCurveTo(-r,-r*.9,-r,r*.9,0,r);c.bezierCurveTo(-r*.42,r*.32,-r*.42,-r*.32,0,-r);c.closePath();
          } else if (shape === "heart") {
            c.moveTo(0,r*.9);c.bezierCurveTo(-r*.65,r*.25,-r*.96,-r*.35,-r*.55,-r*.67);c.bezierCurveTo(-r*.32,-r*.84,-r*.08,-r*.62,0,-r*.34);c.bezierCurveTo(r*.08,-r*.62,r*.32,-r*.84,r*.55,-r*.67);c.bezierCurveTo(r*.96,-r*.35,r*.65,r*.25,0,r*.9);c.closePath();
          } else if (shape === "butterfly") {
            c.moveTo(0,-r*.12);c.bezierCurveTo(-r*.95,-r*1.1,-r*1.02,r*.18,-r*.28,r*.12);c.bezierCurveTo(-r*.9,r*.87,-r*.16,r*.94,0,r*.35);c.bezierCurveTo(r*.16,r*.94,r*.9,r*.87,r*.28,r*.12);c.bezierCurveTo(r*1.02,r*.18,r*.95,-r*1.1,0,-r*.12);c.closePath();
          } else if (shape === "leaf") {
            c.moveTo(0,-r);c.bezierCurveTo(r*.75,-r*.38,r*.64,r*.36,0,r);c.bezierCurveTo(-r*.25,r*.38,-r*.86,-r*.25,0,-r);c.closePath();
          } else if (shape === "cross" || shape === "needle" || shape === "crystal" || shape === "irregular") {
            var points=shape==="cross"?[[-.25,-.92],[.25,-.92],[.25,-.25],[.92,-.25],[.92,.25],[.25,.25],[.25,.92],[-.25,.92],[-.25,.25],[-.92,.25],[-.92,-.25],[-.25,-.25]]:shape==="needle"?[[0,-1],[.19,0],[0,1],[-.19,0]]:shape==="crystal"?[[-.26,-.86],[.38,-.89],[.72,-.27],[.26,.9],[-.39,.86],[-.75,.12]]:[[-.45,-.8],[.37,-.85],[.95,-.1],[.59,.65],[-.08,.98],[-.85,.42],[-.72,-.34]];
            points.forEach(function(p,j){if(j===0)c.moveTo(p[0]*r,p[1]*r);else c.lineTo(p[0]*r,p[1]*r);});c.closePath();
          } else if(shape==="pentagon"||shape==="gear"||shape==="sakura"||shape==="snowflake"){
            var count=shape==="pentagon"?5:shape==="gear"?48:shape==="sakura"?20:36;
            for(i=0;i<count;i++){
              a=-Math.PI/2+i*Math.PI*2/count;
              var scale=shape==="pentagon"?1:shape==="gear"?(i%4===1||i%4===2?.98:.75):shape==="sakura"?[.93,1,.58,1][i%4]:[1,.34,.62,.23,.62,.34][i%6];
              if(i===0)c.moveTo(Math.cos(a)*r*scale,Math.sin(a)*r*scale);else c.lineTo(Math.cos(a)*r*scale,Math.sin(a)*r*scale);
            }
            c.closePath();
          } else if(shape==="rectangle"){
            c.rect(-r*.9,-r*.36,r*1.8,r*.72);
          } else if(shape==="ellipse"){
            c.ellipse(0,0,r*.58,r,0,0,Math.PI*2);c.closePath();
          } else if(shape==="fan"){
            c.moveTo(0,r*.85);c.lineTo(-r*.85,-r*.38);c.quadraticCurveTo(0,-r*1.35,r*.85,-r*.38);c.closePath();
          } else if(shape==="feather"){
            c.moveTo(-r*.7,r*.7);c.bezierCurveTo(-r*.95,-r*.28,r*.15,-r*.98,r*.7,-r*.7);c.bezierCurveTo(r*.99,-r*.12,r*.15,r*.3,-r*.7,r*.7);c.closePath();
          } else if(shape==="magatama"){
            c.moveTo(r*.65,-r*.65);c.bezierCurveTo(-r*.95,-r*1.03,-r*1.1,r*.77,-r*.25,r*.88);c.bezierCurveTo(r*.2,r*1.03,r*.65,r*.7,r*.66,r*.18);c.bezierCurveTo(-r*.1,r*.6,-r*.16,-r*.12,r*.4,-r*.16);c.bezierCurveTo(r*.9,-r*.25,r*.95,-r*.52,r*.65,-r*.65);c.closePath();
            c.moveTo(-r*.19+r*.14,-r*.47);c.arc(-r*.19,-r*.47,r*.14,0,Math.PI*2,true);c.closePath();
          } else if(shape==="dropring"){
            c.moveTo(0,-r);c.bezierCurveTo(r*.95,r*.05,r*.94,r*.95,0,r*.95);c.bezierCurveTo(-r*.94,r*.95,-r*.95,r*.05,0,-r);c.closePath();
            c.moveTo(0,-r*.38);c.bezierCurveTo(-r*.42,r*.12,-r*.43,r*.58,0,r*.58);c.bezierCurveTo(r*.43,r*.58,r*.42,r*.12,0,-r*.38);c.closePath();
          } else if(shape==="spiral"){
            // Filled ribbon rather than open stroked line: retains material and clipping.
            for(i=0;i<=28;i++){a=i/28*Math.PI*3.4;var q=r*(.13+.85*i/28);if(i===0)c.moveTo(q*Math.cos(a),q*Math.sin(a));else c.lineTo(q*Math.cos(a),q*Math.sin(a));}
            for(i=28;i>=0;i--){a=i/28*Math.PI*3.4;var q2=r*(.025+.85*i/28);c.lineTo(q2*Math.cos(a),q2*Math.sin(a));}c.closePath();
          } else if(shape==="wave"){
            c.moveTo(-r*.93,-r*.24);c.quadraticCurveTo(-r*.45,-r*.76,0,-r*.24);c.quadraticCurveTo(r*.45,r*.28,r*.93,-r*.24);
            c.lineTo(r*.93,r*.12);c.quadraticCurveTo(r*.45,r*.64,0,r*.12);c.quadraticCurveTo(-r*.45,-r*.4,-r*.93,r*.12);c.closePath();
          } else if(shape==="maple"){ // 紅葉
    var pts=[[0,-1],[.16,-.48],[.42,-.83],[.39,-.34],[.90,-.39],[.61,-.05],[.83,.16],[.36,.18],[.43,.63],[.13,.44],[.09,.96],[-.09,.96],[-.13,.44],[-.43,.63],[-.36,.18],[-.83,.16],[-.61,-.05],[-.90,-.39],[-.39,-.34],[-.42,-.83],[-.16,-.48]];
    pts.forEach(function(p,j){if(!j)c.moveTo(p[0]*r,p[1]*r);else c.lineTo(p[0]*r,p[1]*r);});c.closePath();
  } else if(shape==="lightning"){ // 稲妻
    var pts=[[-.22,-.96],[.59,-.96],[.05,-.17],[.71,-.17],[-.45,.96],[-.16,.15],[-.72,.15]];
    pts.forEach(function(p,j){if(!j)c.moveTo(p[0]*r,p[1]*r);else c.lineTo(p[0]*r,p[1]*r);});c.closePath();
  } else if(shape==="chevron"){ // 矢羽根
    var pts=[[0,-.96],[.30,-.15],[.83,-.48],[.42,.15],[.70,.73],[0,.43],[-.70,.73],[-.42,.15],[-.83,-.48],[-.30,-.15]];
    pts.forEach(function(p,j){if(!j)c.moveTo(p[0]*r,p[1]*r);else c.lineTo(p[0]*r,p[1]*r);});c.closePath();
  } else if(shape==="clover"){ // 四つ葉
    for(i=0;i<32;i++){a=i*Math.PI*2/32;var cr=r*(.56+.40*Math.cos(4*(a-Math.PI/4)));if(!i)c.moveTo(Math.cos(a)*cr,Math.sin(a)*cr);else c.lineTo(Math.cos(a)*cr,Math.sin(a)*cr);}c.closePath();
  } else if(shape==="shell-shard"){ // 貝殻
    c.moveTo(0,r*.88);c.lineTo(-r*.78,r*.38);
    c.quadraticCurveTo(-r*1.0,r*.12,-r*.87,-r*.13);
    c.quadraticCurveTo(-r*.99,-r*.47,-r*.61,-r*.53);
    c.quadraticCurveTo(-r*.63,-r*.91,-r*.27,-r*.73);
    c.quadraticCurveTo(0,-r*1.04,r*.27,-r*.73);
    c.quadraticCurveTo(r*.63,-r*.91,r*.61,-r*.53);
    c.quadraticCurveTo(r*.99,-r*.47,r*.87,-r*.13);
    c.quadraticCurveTo(r*1.0,r*.12,r*.78,r*.38);c.closePath();
  } else if(shape==="breaker"){ // 波頭
    c.moveTo(-r*.96,r*.74);c.bezierCurveTo(-r*.65,r*.31,-r*.27,-r*.05,r*.08,-r*.13);
    c.bezierCurveTo(r*.53,-r*.20,r*.58,-r*.55,r*.19,-r*.62);
    c.bezierCurveTo(r*.31,-r*.91,r*.78,-r*.86,r*.96,-r*.52);
    c.bezierCurveTo(r*1.01,r*.07,r*.38,r*.65,-r*.23,r*.76);c.closePath();
  } else if(shape==="fourray"){ // 四光星
    for(i=0;i<8;i++){a=-Math.PI/2+i*Math.PI/4;var rr=i%2===0?r:r*.18;if(!i)c.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);else c.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}c.closePath();
  } else if(shape==="morningglory"){ // 第2段階：朝顔（なめらかな五弁）
    for(i=0;i<30;i++){a=-Math.PI/2+i*Math.PI*2/30;var flower=r*(.78+.18*Math.cos(5*(a+Math.PI/2)));if(!i)c.moveTo(Math.cos(a)*flower,Math.sin(a)*flower);else c.lineTo(Math.cos(a)*flower,Math.sin(a)*flower);}c.closePath();
  } else if(shape==="snowring"){ // 雪輪：六つのふくらみ＋透かし
    for(i=0;i<36;i++){a=-Math.PI/2+i*Math.PI*2/36;var snowr=r*(.75+.20*Math.cos(6*(a+Math.PI/2)));if(!i)c.moveTo(Math.cos(a)*snowr,Math.sin(a)*snowr);else c.lineTo(Math.cos(a)*snowr,Math.sin(a)*snowr);}c.closePath();
    c.moveTo(r*.30,0);c.arc(0,0,r*.30,0,Math.PI*2,true);c.closePath();
  } else if(shape==="beads"){ // 連珠：つながる三つの小円
    for(i=-1;i<=1;i++){c.moveTo(r*(i*.48+.34),0);c.arc(i*r*.48,0,r*.34,0,Math.PI*2);c.closePath();}
  } else if(shape==="asanoha"){ // 麻の葉：六方向の尖った切れ込み
    for(i=0;i<24;i++){a=-Math.PI/2+i*Math.PI*2/24;var w=[1,.44,.29,.44][i%4];if(!i)c.moveTo(Math.cos(a)*r*w,Math.sin(a)*r*w);else c.lineTo(Math.cos(a)*r*w,Math.sin(a)*r*w);}c.closePath();
    c.moveTo(r*.21,0);for(i=1;i<6;i++){a=i*Math.PI/3;c.lineTo(Math.cos(a)*r*.21,Math.sin(a)*r*.21);}c.closePath();
  } else if(shape==="mizuhiki"){ // 第3段階：水引結び、左右の輪と中央の結び目
    c.ellipse(-r*.38,0,r*.52,r*.60,0,0,Math.PI*2);c.closePath();
    c.moveTo(-r*.12,0);c.ellipse(-r*.38,0,r*.26,r*.31,0,0,Math.PI*2,true);c.closePath();
    c.ellipse(r*.38,0,r*.52,r*.60,0,0,Math.PI*2);c.closePath();
    c.moveTo(r*.64,0);c.ellipse(r*.38,0,r*.26,r*.31,0,0,Math.PI*2,true);c.closePath();
    c.moveTo(-r*.22,0);c.lineTo(0,-r*.30);c.lineTo(r*.22,0);c.lineTo(0,r*.30);c.closePath();
  } else { // petal
            c.moveTo(0, -r);
            c.quadraticCurveTo(r * 0.95, 0, 0, r);
            c.quadraticCurveTo(-r * 0.95, 0, 0, -r);
          }
        }

        // New materials are bounded-cost stylized appearances; no real optical ray tracing.
        function drawSpecialMaterial(c,p,r,alpha,marble){
          var m=p.mat,col=p.color,g;
          function linear(stops){var g=c.createLinearGradient(-r,-r,r,r);stops.forEach(function(x){g.addColorStop(x[0],x[1]);});return g;}
          function radial(stops){var g=c.createRadialGradient(-r*.3,-r*.35,0,0,0,r);stops.forEach(function(x){g.addColorStop(x[0],x[1]);});return g;}
          var opacity=.9,shine=.25;
          if(m==="clear"){g=col;opacity=.27;shine=.6;}
          else if(m==="frost"){g=radial([[0,"#edf2ef"],[.55,col],[1,"#a8b3b3"]]);opacity=.58;shine=.08;}
          else if(m==="gem"){g=linear([[0,"#ffffff"],[.28,col],[.5,"#20212b"],[.66,col],[1,"#eeeaff"]]);shine=.45;}
          else if(m==="pearl"){g=radial([[0,"#ffffff"],[.38,"#f4e4ed"],[.72,col],[1,"#9190a0"]]);shine=.3;}
          else if(m==="aurora"){g=linear([[0,"#c5f3e2"],[.25,col],[.52,"#c6a5ed"],[.78,"#8ccee3"],[1,col]]);opacity=.76;}
          else if(m==="glitter"){g=col;shine=.2;}
          else if(m==="mirror"){g=linear([[0,"#a9b7c8"],[.31,"#ffffff"],[.48,"#657488"],[.51,col],[.76,"#e6edf7"],[1,"#526477"]]);shine=.5;}
          else if(m==="ceramic"){g=radial([[0,"#fff5de"],[.38,col],[1,col]]);opacity=1;shine=.06;}
          else if(m==="opal"){g=radial([[0,"#fffdf5"],[.57,"#eee9e2"],[1,col]]);opacity=.86;shine=.12;}
          else if(m==="amber"){g=radial([[0,"#ffe8a2"],[.35,col],[.76,"#b9782b"],[1,"#6b3917"]]);opacity=.77;shine=.42;}
          else if(m==="foil"){g=linear([[0,col],[.19,"#fff2b6"],[.36,col],[.5,"#96723d"],[.61,"#f7e6a6"],[.8,col],[1,"#fff6d4"]]);shine=.32;}
          else if(m==="polar"){var hue=(Math.round((p.rot%(2*Math.PI)+2*Math.PI)%(2*Math.PI)*180/Math.PI))%360;var a=fragmentHex(fragmentRGB(hue,.65,.64,"hsl")),b=fragmentHex(fragmentRGB((hue+115)%360,.62,.64,"hsl"));g=linear([[0,col],[.32,a],[.7,b],[1,col]]);opacity=.68;shine=.28;}
          else return false;
          if(marble){c.beginPath();c.arc(0,0,r,0,Math.PI*2);}else shapePath(c,p.shape,r);
          c.globalAlpha=opacity*alpha;c.fillStyle=g;c.fill();
          c.globalAlpha=alpha;c.strokeStyle=m==="clear"?"rgba(255,255,255,.62)":"rgba(255,255,255,.33)";c.lineWidth=Math.max(.65,r*.065);outlineBaseStroke(c);c.clip();
          if(m==="gem"||m==="foil"){c.beginPath();c.moveTo(-r*.72,-r*.45);c.lineTo(r*.1,-r*.18);c.lineTo(r*.75,-r*.58);c.moveTo(r*.1,-r*.18);c.lineTo(r*.28,r*.8);c.strokeStyle="rgba(255,255,255,.48)";c.lineWidth=Math.max(.5,r*.055);c.stroke();}
          if(m==="glitter"||m==="frost"){
            c.fillStyle=m==="glitter"?"#fff4d0":"#ffffff";c.globalAlpha=alpha*(m==="glitter"?.75:.22);
            for(var j=0;j<7;j++){var x=((j*37+13)%89)/44.5-1,y=((j*61+19)%91)/45.5-1;c.beginPath();c.arc(x*r*.8,y*r*.8,Math.max(.45,r*.045),0,Math.PI*2);c.fill();}
          }
          c.globalAlpha=alpha*shine;c.beginPath();c.ellipse(-r*.3,-r*.38,r*.28,r*.13,-.6,0,Math.PI*2);c.fillStyle="#ffffff";c.fill();return true;
        }
        
        /* 硝子の擬似的な厚みと回転に追従する小さな反射光 */
        function drawGlassHighlights(c,p,r,alpha,marble) {
          var tier=opticEffectTier("glass"),manual=opticSettings.manualMode||opticSettings.manualEffects.length>0;
          if((!manual&&effectiveOpticTier()===0)||r<=(manual?.8:2.5)||alpha<=0)return;
          var m=p.mat||"glass",matte=m==="black"||m==="ceramic",clear=m==="clear"||m==="frost"||m==="opal";
          var glass=opticalAmount("glass"),edge=(matte?.24:clear?.76:.62)*alpha*glass;
          var sparkle=matte?0:opticalAmount("sparkle"),amount=matte?0:opticalAmount("dispersion"),light=matte||r<=(manual?1.5:4)?0:opticalAmount("caustics");
          if(!glass&&!sparkle&&!amount&&!light)return;
          c.save();
          if(glass>0){
            c.globalAlpha=edge*Math.min(1,tier*.45+.45);
            c.strokeStyle=matte?"#b3a8a0":"#e4f3ff";
            c.lineWidth=Math.max(.75,r*(clear?.16:.115));
            if(marble){c.beginPath();c.arc(0,0,r,0,Math.PI*2);}
            else shapePath(c,p.shape,r);
            c.stroke();
            if(marble){c.beginPath();c.arc(0,0,r*.86,0,Math.PI*2);}
            else shapePath(c,p.shape,r*.86);
            c.globalAlpha=edge*.68;c.strokeStyle="rgba(19,25,45,.8)";
            c.lineWidth=Math.max(.6,r*.045);c.stroke();
          }
          if(marble){c.beginPath();c.arc(0,0,r,0,Math.PI*2);}
          else shapePath(c,p.shape,r);
          c.clip();
          if(glass>0){
            c.globalAlpha=alpha*(matte?.12:.42)*Math.min(1,tier*.4+.35)*glass;
            var shine=c.createLinearGradient(-r,-r,r,r);
            shine.addColorStop(0,"rgba(255,255,255,.9)");shine.addColorStop(.55,"rgba(255,255,255,.28)");shine.addColorStop(1,"rgba(120,165,220,.04)");
            c.fillStyle=shine;c.beginPath();c.ellipse(-r*.27,-r*.40,r*.46,r*.15,-.48,0,Math.PI*2);c.fill();
          }
          if(sparkle>0){
            var a=p.rot*.85,x=Math.cos(a)*r*.44,y=Math.sin(a)*r*.44;
            c.globalAlpha=alpha*((m==="mirror"||m==="gem"||m==="foil")?.90:.72)*sparkle;
            var halo=Math.max(1.1,r*.21),glint=c.createRadialGradient(x,y,0,x,y,halo);
            glint.addColorStop(0,"#ffffff");glint.addColorStop(.35,"rgba(255,255,255,.92)");glint.addColorStop(1,"rgba(255,244,219,0)");
            c.fillStyle=glint;c.beginPath();c.arc(x,y,halo,0,Math.PI*2);c.fill();
            c.lineWidth=Math.max(.75,r*.055);c.strokeStyle="rgba(255,255,255,.86)";
            c.beginPath();c.moveTo(x-r*.24,y);c.lineTo(x+r*.24,y);
            c.moveTo(x,y-r*.24);c.lineTo(x,y+r*.24);c.stroke();
          }

          if(amount>0){
            c.globalAlpha=alpha*amount*.62;c.lineWidth=Math.max(.85,r*.085);
            c.save();c.translate(-r*.09,0);
            if(marble){c.beginPath();c.arc(0,0,r*.9,0,Math.PI*2);}else shapePath(c,p.shape,r*.9);
            c.strokeStyle="#5de6ff";c.stroke();c.restore();
            c.save();c.translate(r*.09,0);
            if(marble){c.beginPath();c.arc(0,0,r*.9,0,Math.PI*2);}else shapePath(c,p.shape,r*.9);
            c.strokeStyle="#ff87ce";c.stroke();c.restore();
          }

          if(light>0){
            c.globalAlpha=alpha*light*.64;c.lineWidth=Math.max(.85,r*.085);
            c.strokeStyle="rgba(251,255,236,.9)";
            c.beginPath();c.ellipse(-r*.03,r*.19,r*.57,r*.30,-.5,-1.35,1.65);c.stroke();
            c.globalAlpha=alpha*light*.31;
            c.beginPath();c.ellipse(r*.19,-r*.08,r*.33,r*.14,.5,0,Math.PI*2);
            c.fillStyle="#fff7e3";c.fill();
          }
          c.restore();
        }

        function drawPieces(c, list, alphaMul) {
          list = list || pieces;
          alphaMul = (alphaMul === undefined) ? 1 : alphaMul;
          for (var i = 0; i < list.length; i++) {
            var p = list[i];
            var mat = p.mat || "glass";
            var px = p.x, py = p.y, rScale = 1;
            if (state.mirror === "taper") {
              // 先細り鏡：中心が膨らむ球面ワープ
              var wd = Math.sqrt(px * px + py * py);
              if (wd > 0.0001) {
                var nd = Math.pow(wd, 0.7) * 0.99;
                px *= nd / wd; py *= nd / wd;
                rScale = 0.72 + nd * 0.55;
              }
            }
            c.save();
            c.translate(px * R, py * R);
            c.rotate(p.rot);
            var outlineR=p.r*R*rScale*(state.object==="marble"?1.4:1),outlinePlan=outlineBeginPiece(c,outlineR);
            var depth=opticalAmount("depth");
            if(depth>0){
              c.shadowColor="rgba(4,5,12,"+(depth*.56).toFixed(3)+")";
              c.shadowBlur=opticEffectTier("depth")>=3?Math.min(12,p.r*R*.7)*depth:0;
              c.shadowOffsetY=Math.min(6,p.r*R*.35)*depth;
            }
            if(MATS.indexOf(mat)>=4&&drawSpecialMaterial(c,p,p.r*R*rScale*(state.object==="marble"?1.4:1),alphaMul,state.object==="marble")){drawGlassHighlights(c,p,p.r*R*rScale*(state.object==="marble"?1.4:1),alphaMul,state.object==="marble");outlineFinishPiece(c,p,outlineR,alphaMul,state.object==="marble",outlinePlan);c.restore();continue;}
            if (state.object === "marble") {
              // マーブル式：大きなガラス玉として描く
              var mr = p.r * R * 1.4 * rScale;
              var mgrad = c.createRadialGradient(-mr * 0.35, -mr * 0.4, mr * 0.1, 0, 0, mr);
              mgrad.addColorStop(0, "#ffffff");
              mgrad.addColorStop(0.25, p.color);
              mgrad.addColorStop(0.8, p.color);
              mgrad.addColorStop(1, "rgba(0,0,0,0.45)");
              c.beginPath();
              c.arc(0, 0, mr, 0, Math.PI * 2);
              c.globalAlpha = 0.95 * alphaMul;
              c.fillStyle = mgrad;
              c.fill();
              c.globalAlpha = alphaMul;
              c.beginPath();
              c.ellipse(-mr * 0.34, -mr * 0.42, mr * 0.26, mr * 0.14, -0.6, 0, Math.PI * 2);
              c.fillStyle = "rgba(255,255,255,0.75)";
              c.fill();
              drawGlassHighlights(c,p,mr,alphaMul,true);
              outlineFinishPiece(c,p,mr,alphaMul,true,outlinePlan);
              c.restore();
              continue;
            }
            if (mat === "glow") {
              c.shadowColor = p.color;
              c.shadowBlur = p.r * R * 0.9;
            }
            shapePath(c, p.shape, p.r * R * rScale);
            if (mat === "black") {
              c.fillStyle = "#0a0a0c";
              c.globalAlpha = 0.94 * alphaMul;
            } else if (mat === "metal") {
              var mg = c.createLinearGradient(-p.r * R, -p.r * R, p.r * R, p.r * R);
              mg.addColorStop(0, "#f3e5c3");
              mg.addColorStop(0.45, p.color);
              mg.addColorStop(0.55, "#8a7a52");
              mg.addColorStop(1, "#e8d9ae");
              c.fillStyle = mg;
              c.globalAlpha = 0.96 * alphaMul;
            } else if (mat === "glow") {
              c.fillStyle = p.color;
              c.globalAlpha = 0.95 * alphaMul;
            } else {
              c.fillStyle = p.color;
              c.globalAlpha = 0.88 * alphaMul;
            }
            c.fill();
            c.shadowBlur = 0;
            c.globalAlpha = alphaMul;
            c.lineWidth = Math.max(1, p.r * R * 0.07);
            c.strokeStyle = mat === "black" ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.35)";
            outlineBaseStroke(c);
            // 質感の艶
            if(SHAPES.indexOf(p.shape)>=6)c.clip(); // 新形状の穴・輪郭を艶で埋めない
            c.beginPath();
            c.ellipse(-p.r * R * 0.3, -p.r * R * 0.38, p.r * R * 0.3, p.r * R * 0.16, -0.6, 0, Math.PI * 2);
            c.fillStyle = mat === "metal" ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.4)";
            c.fill();
            drawGlassHighlights(c,p,p.r*R*rScale,alphaMul,false);
            outlineFinishPiece(c,p,outlineR,alphaMul,false,outlinePlan);
            c.restore();
          }
        }


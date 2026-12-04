"use strict";
        /* 欠片42種類の名前・読み・カテゴリ・選択状態による絞り込み。
           隠すのはUIだけ。欠片・レシピ・描画状態は書き換えない。 */
        var SHAPE_READINGS={"circle":"まる","triangle":"さんかく","diamond":"ひし","star":"ほし","drop":"しずく","petal":"はなびら","square":"しかく","hexagon":"ろっかくけい","octagon":"はっかくけい","crescent":"みかづき","heart":"はーと","cross":"じゅうじ","needle":"はりじょうがらす","crystal":"けっしょう","irregular":"ふていけいがらす","ring":"りんぐ","butterfly":"ちょう","leaf":"は","snowflake":"ゆきのけっしょう","sakura":"さくら","pentagon":"ごかくけい","gear":"はぐるま","feather":"はね","rectangle":"ちょうほうけい","spiral":"らせん","wave":"はもん","fan":"おうぎ","magatama":"まがたま","dropring":"しずくのわ","ellipse":"だえん","maple":"もみじ","lightning":"いなずま","chevron":"やばね","clover":"よつばのくろーばー","shell-shard":"かいがら","breaker":"なみがしら","fourray":"しこうせい","morningglory":"あさがお","snowring":"ゆきわ","beads":"れんじゅ","asanoha":"あさのは","mizuhiki":"みずひきむすび"};
        var shapeSearchInput=document.getElementById("shapeSearch");
        var shapeFamilySelect=document.getElementById("shapeFamilyFilter");
        var shapeSelectedOnly=document.getElementById("shapeSelectedOnly");
        var shapeClearFilters=document.getElementById("shapeClearFilters");
        var shapeFilterStatus=document.getElementById("shapeFilterStatus");
        var shapeFilterButtons=Array.prototype.slice.call(document.querySelectorAll("[data-shape]"));
        var shapeFilterGroups=Array.prototype.slice.call(document.querySelectorAll("[data-shape-group]"));
        var shapeOpenSnapshot=null;
        function refreshShapeBrowser(){
          var query=(shapeSearchInput.value||"").trim().normalize("NFKC").toLocaleLowerCase("ja");
          var family=shapeFamilySelect.value||"all";
          var selected=!!shapeSelectedOnly.checked;
          var filtering=!!query||family!=="all"||selected;
          if(filtering&&shapeOpenSnapshot===null){
            shapeOpenSnapshot={};
            shapeFilterGroups.forEach(function(group){
              if(group.tagName==="DETAILS")shapeOpenSnapshot[group.getAttribute("data-shape-group")]=group.getAttribute("open")!==null;
            });
          }
          var shown={},visibleCount=0,enabledCount=0;
          shapeFilterButtons.forEach(function(button){
            var id=button.getAttribute("data-shape"),group=button.getAttribute("data-shape-family");
            var enabled=!!state.shapesOn[id];
            if(enabled)enabledCount++;
            var keywords=((SHAPE_NAMES[id]||"")+" "+(SHAPE_READINGS[id]||"")+" "+id).normalize("NFKC").toLocaleLowerCase("ja");
            var matches=(family==="all"||group===family)&&(!selected||enabled)&&(!query||keywords.indexOf(query)>=0);
            button.hidden=!matches;
            if(matches){shown[group]=true;visibleCount++;}
          });
          shapeFilterGroups.forEach(function(group){
            var groupId=group.getAttribute("data-shape-group");
            group.hidden=!shown[groupId];
            if(group.tagName==="DETAILS"&&filtering&&!group.hidden)group.setAttribute("open","");
          });
          if(!filtering&&shapeOpenSnapshot!==null){
            shapeFilterGroups.forEach(function(group){
              if(group.tagName!=="DETAILS")return;
              var key=group.getAttribute("data-shape-group");
              if(shapeOpenSnapshot[key])group.setAttribute("open","");
              else group.removeAttribute("open");
            });
            shapeOpenSnapshot=null;
          }
          shapeFilterStatus.textContent=visibleCount+" / "+SHAPES.length+"種類を表示（選択中 "+enabledCount+"種類）"+(visibleCount===0?" ・ 条件に一致する欠片はありません":"");
        }
        shapeSearchInput.addEventListener("input",refreshShapeBrowser);
        shapeFamilySelect.addEventListener("change",refreshShapeBrowser);
        shapeSelectedOnly.addEventListener("change",refreshShapeBrowser);
        shapeClearFilters.addEventListener("click",function(){
          shapeSearchInput.value="";shapeFamilySelect.value="all";shapeSelectedOnly.checked=false;
          refreshShapeBrowser();
          shapeSearchInput.focus();
        });
        shapeFilterButtons.forEach(function(button){button.addEventListener("click",refreshShapeBrowser);});
        refreshShapeBrowser();

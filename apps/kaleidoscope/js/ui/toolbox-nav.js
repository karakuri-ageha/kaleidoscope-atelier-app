"use strict";
        /* 道具箱のカテゴリ切り替え：DOM・作品データ・描画は保持する */
        var TOOLBOX_CATEGORY_EFFECT_KEY = "mangekyo-koubou:toolbox-category-effect:v1";
        var toolboxCategories = [
          {key:"basic",name:"基本操作・設定",ids:["toolbox","quality","render-engine","outline","optical","optical-details","performance","finish"]},
          {key:"scope",name:"鏡と筒",ids:["seg","mirror","angle","object","cell","parlor","mode","visc","shell"]},
          {key:"pieces",name:"欠片と色彩",ids:["pieces","fragment-size","palette","fragment","season","material","fragment-material","dye"]},
          {key:"layers",name:"層と動き",ids:["layers","tune","disp","speed"]},
          {key:"view",name:"鑑賞と演出",ids:["internal","compare","show","light","grade"]},
          {key:"experimental",name:"実験的機能",ids:["experimental"]},
          {key:"saved",name:"作品と保存",ids:["storage","recipe","shelf","breed","book"],storage:true}
        ];
        var categoryPanel=document.getElementById("workshopPanel");
        var categoryHome=document.getElementById("toolboxCategoryHome");
        var categoryHeader=document.getElementById("toolboxCategoryHeader");
        var categoryBack=document.getElementById("toolboxCategoryBack");
        var categoryTitle=document.getElementById("toolboxCategoryTitle");
        var categorySummary=document.getElementById("toolboxCategorySummary");
        var categoryLead=document.getElementById("toolboxLead");
        var categoryStorage=document.getElementById("toolboxStorageBlock");
        var categorySections=Array.prototype.slice.call(document.querySelectorAll("[data-acc]"));
        var categoryButtons=Array.prototype.slice.call(document.querySelectorAll("[data-toolbox-category]"));
        var categoryEffectSelect=document.getElementById("toolboxCategoryEffect");
        var categoryEffect="fade",currentToolboxCategory=null;
        var mobileToolboxBack=document.getElementById("toolboxMobileBack"),mobileToolboxTitle=document.getElementById("toolboxMobileTitle"),mobileToolboxSize=document.getElementById("toolboxMobileSize");
        var toolboxWasMobile=null;
        function syncMobileToolbox() {
          var mobile=toolboxMobile();
          if(mobile!==toolboxWasMobile){var recovery=document.getElementById("storageRecoveryTools");if(!mobile||storageBlocked)recovery.setAttribute("open","");else recovery.removeAttribute("open");toolboxWasMobile=mobile;}
          mobileToolboxBack.hidden=!currentToolboxCategory;
          mobileToolboxTitle.textContent=currentToolboxCategory?categoryTitle.textContent:"道具箱";
          var expanded=document.body.classList.contains("toolbox-expanded");
          mobileToolboxSize.textContent=expanded?"半分に戻す":"大きく表示";
          mobileToolboxSize.setAttribute("aria-pressed",String(expanded));
          mobileToolboxSize.setAttribute("aria-label",expanded?"道具箱を半分の高さに戻す":"道具箱を大きく表示");
        }
        mobileToolboxBack.addEventListener("click",function(){navigateToolboxCategory(null,false);});
        mobileToolboxSize.addEventListener("click",function(){
          if(!toolboxMobile())return;
          document.body.classList.toggle("toolbox-expanded");syncMobileToolbox();resize();frameDirty=true;
        });
        window.addEventListener("resize",syncMobileToolbox);
        function setToolboxCategoryEffect(value,save) {
          if(["slide","fade","instant","zoom"].indexOf(value)<0)value="fade";
          categoryEffect=value;categoryEffectSelect.value=value;
          if(save)try{localStorage.setItem(TOOLBOX_CATEGORY_EFFECT_KEY,value);}catch(e){}
        }
        function navigateToolboxCategory(key,initial) {
          var cat=key==null?null:toolboxCategories.filter(function(x){return x.key===key;})[0];
          if(key!=null&&!cat)return;
          if(!initial&&key===currentToolboxCategory)return;
          var prev=currentToolboxCategory;currentToolboxCategory=cat?key:null;
          if(initial)categoryPanel.removeAttribute("data-toolbox-motion");
          else{categoryPanel.setAttribute("data-toolbox-motion",categoryEffect);categoryPanel.setAttribute("data-toolbox-direction",cat?"forward":"back");}
          categoryHome.hidden=!!cat;categoryHeader.hidden=!cat;categoryLead.hidden=!!cat;
          categorySections.forEach(function(section){section.hidden=!cat||cat.ids.indexOf(section.getAttribute("data-acc"))<0;});
          categoryStorage.hidden=!cat||!cat.storage;
          if(cat){categoryTitle.textContent=cat.name;categorySummary.textContent=cat.ids.length+"項目の道具";}
          syncMobileToolbox();
          categoryPanel.scrollTop=0;
          if(!initial){
            if(cat)(toolboxMobile()?mobileToolboxBack:categoryBack).focus();
            else{var old=categoryButtons.filter(function(b){return b.getAttribute("data-toolbox-category")===prev;})[0];if(old)old.focus();}
          }
        }
        try{setToolboxCategoryEffect(localStorage.getItem(TOOLBOX_CATEGORY_EFFECT_KEY),false);}
        catch(e){setToolboxCategoryEffect("fade",false);}
        categoryEffectSelect.addEventListener("change",function(){setToolboxCategoryEffect(categoryEffectSelect.value,true);});
        categoryButtons.forEach(function(button){button.addEventListener("click",function(){navigateToolboxCategory(button.getAttribute("data-toolbox-category"),false);});});
        categoryBack.addEventListener("click",function(){navigateToolboxCategory(null,false);});
        categoryPanel.addEventListener("keydown",function(e){
          if(e.key!=="Escape"||!currentToolboxCategory)return;
          if(e.preventDefault)e.preventDefault();if(e.stopPropagation)e.stopPropagation();
          navigateToolboxCategory(null,false);
        });
        [["toolboxQuickShake","shakeBtn"],["toolboxQuickPause","pauseBtn"],["toolboxQuickCapture","captureBtn"]].forEach(function(pair){
          document.getElementById(pair[0]).addEventListener("click",function(){
            var original=document.getElementById(pair[1]);if(original&&!original.disabled)original.click();
          });
        });
        navigateToolboxCategory(null,true);

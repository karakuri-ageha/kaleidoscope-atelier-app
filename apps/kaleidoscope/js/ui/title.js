"use strict";
        /* ================= スタート画面 ================= */
        var TITLE_PREF_KEY = "mangekyo-koubou:title:v1";
        var titleDialog = document.getElementById("titleDialog");
        var workshopLayout = document.getElementById("workshopLayout");
        var titleSkip = document.getElementById("titleSkip");
        var titlePrefStatus = document.getElementById("titlePrefStatus");
        var titleActive = false, titlePage = "menu", titleReturnFocus = null, titleNativeModal = false, titleEntered = false;
        var historyReturn = null;
        // 本体と背景演出の状態を分離する。描画中だけ複製を既存レンダラーに渡す。
        var titlePreview = null;
        function createTitlePreview() {
          var copy = JSON.parse(JSON.stringify(state));
          copy.sound = false; copy.show = false;
          return {
            state: copy,
            lists: [pieces, piecesBack, piecesMid, pieces4, pieces5, pieces2].map(function (list) {
              return list.map(function (p) { return Object.assign({}, p); });
            }),
            rot2: viewRot2, failed: false
          };
        }
        function renderTitlePreview(dt) {
          var preview = titlePreview;
          if (!preview || preview.failed || (preview.state.paused && !frameDirty)) return;
          var workState = state, workLists = [pieces, piecesBack, piecesMid, pieces4, pieces5, pieces2];
          var workRot2 = viewRot2, workDt = dt60, workR = R;
          state = preview.state;
          pieces = preview.lists[0]; piecesBack = preview.lists[1]; piecesMid = preview.lists[2];
          pieces4 = preview.lists[3]; pieces5 = preview.lists[4]; pieces2 = preview.lists[5];
          viewRot2 = preview.rot2;
          try {
            if (!state.paused) step(dt);
            drawScene(dt);
            preview.rot2 = viewRot2;
          } catch (e) {
            // 背景の描画失敗は作品本体の停止状態・保存内容に波及させない。
            preview.failed = true;
            tileCanvas = null;
            canvas.width = canvas.width; canvas2.width = canvas2.width;
            console.error("Kaleidoscope title preview stopped", e);
          } finally {
            state = workState;
            pieces = workLists[0]; piecesBack = workLists[1]; piecesMid = workLists[2];
            pieces4 = workLists[3]; pieces5 = workLists[4]; pieces2 = workLists[5];
            viewRot2 = workRot2; dt60 = workDt; R = workR;
          }
        }
        var titleViews = {
          menu: document.getElementById("titleMenu"),
          help: document.getElementById("titleHelpView"),
          purpose: document.getElementById("purposeGuideView"),
          about: document.getElementById("titleAboutView"),
          credits: document.getElementById("titleCreditsView"),
          history: document.getElementById("titleHistoryView"),
          glossary: document.getElementById("titleGlossaryView"),
          guideline: document.getElementById("titleGuidelineView")
        };
        var titleFocusTargets = {
          menu: document.getElementById("titleEnter"),
          help: document.getElementById("titleHelpHeading"),
          purpose: document.getElementById("purposeGuideHeading"),
          about: document.getElementById("titleAboutHeading"),
          credits: document.getElementById("titleCreditsHeading"),
          history: document.getElementById("titleHistoryHeading"),
          glossary: document.getElementById("titleGlossaryHeading"),
          guideline: document.getElementById("titleGuidelineHeading")
        };
        function readTitlePreference() {
          try { return localStorage.getItem(TITLE_PREF_KEY) === "skip"; }
          catch (e) { return false; }
        }
        function saveTitlePreference() {
          try {
            localStorage.setItem(TITLE_PREF_KEY, titleSkip.checked ? "skip" : "show");
            titlePrefStatus.textContent = "";
          } catch (e) {
            titlePrefStatus.textContent = "表示設定を保存できませんでした。次回もスタート画面が開く場合があります。";
          }
        }
        function showTitlePage(page, focusTarget) {
          titlePage = Object.prototype.hasOwnProperty.call(titleViews, page) ? page : "menu";
          Object.keys(titleViews).forEach(function (key) { titleViews[key].hidden = key !== titlePage; });
          if (titlePage === "credits") {
            var creditsBackLabel = "工房へ戻る";
            document.getElementById("titleCreditsBack").textContent = creditsBackLabel;
            document.getElementById("titleCreditsDismiss").setAttribute("aria-label", creditsBackLabel);
          }
          titleDialog.classList.toggle("credits-open", titlePage === "credits");
          titleDialog.classList.toggle("changelog-open", titlePage === "history");
          titleDialog.setAttribute("aria-labelledby", titlePage === "history" ? "titleHistoryHeading" : "titleName");
          if (titlePage === "history") {
            var historyBackLabel = historyReturn && historyReturn.workshop ? "工房へ戻る" : "スタート画面へ戻る";
            document.getElementById("titleHistoryBack").textContent = historyBackLabel;
            document.getElementById("titleHistoryDismiss").setAttribute("aria-label", historyBackLabel);
          }
          titleDialog.classList.toggle("glossary-open", titlePage === "glossary");
          titleDialog.classList.toggle("guide-open", titlePage === "help" || titlePage === "purpose");
          if (titlePage !== "glossary") clearGlossarySample();
          titleDialog.scrollTop = 0;
          if (titleActive) (focusTarget || titleFocusTargets[titlePage]).focus();
        }
        function openTitle(page, returnFocus) {
          if (titleActive) { showTitlePage(page); return; }
          cancelWorkshopPointers();
          titlePreview = createTitlePreview();
          titleActive = true;
          updateMasterVolume();
          titleReturnFocus = returnFocus || document.getElementById("titleOpen");
          titleSkip.checked = readTitlePreference();
          titlePrefStatus.textContent = "";
          document.body.classList.add("title-open");
          workshopLayout.inert = true;
          showTitlePage(page);
          titleNativeModal = false;
          if (typeof titleDialog.showModal === "function") {
            try { titleDialog.showModal(); titleNativeModal = true; } catch (e) {}
          }
          if (!titleNativeModal) {
            titleDialog.setAttribute("open", "");
            titleDialog.setAttribute("aria-modal", "true");
            workshopLayout.setAttribute("aria-hidden", "true");
          }
          titleFocusTargets[titlePage].focus();
          resize(); poke();
        }
        function finishTitle() {
          if (!titleActive) return;
          titleActive = false;
          titlePreview = null;
          clearGlossarySample();
          titleDialog.classList.remove("glossary-open");
          titleDialog.classList.remove("guide-open");
          titleDialog.classList.remove("credits-open");
          titleDialog.classList.remove("changelog-open");
          titleDialog.setAttribute("aria-labelledby", "titleName");
          historyReturn = null;
          guideGlossaryReturn = null;
          updateMasterVolume();
          titleEntered = true;
          document.body.classList.remove("title-open");
          workshopLayout.inert = false;
          workshopLayout.removeAttribute("aria-hidden");
          titleDialog.removeAttribute("aria-modal");
          resize(); poke();
          if (titleReturnFocus) titleReturnFocus.focus({preventScroll:true});
          titleReturnFocus = null;
        }
        function closeTitle() {
          if (!titleActive) return;
          if (titleNativeModal && typeof titleDialog.close === "function") titleDialog.close();
          else titleDialog.removeAttribute("open");
          finishTitle();
        }
        function backTitlePage() {
          var from = titlePage;
          if (from === "history") { closeHistoryView(); return; }
          if (from === "glossary") { closeGlossaryView(); return; }
          if (from === "credits" || from === "purpose" || (from === "help" && titleReturnFocus === document.getElementById("titleHelpOpen")) || (from === "guideline" && titleReturnFocus === document.getElementById("guidelineOpen"))) { closeTitle(); return; }
          var target = from === "guideline" ? document.getElementById("titleGuideline") : from === "help" ? document.getElementById("titleHelp") : from === "about" ? document.getElementById("titleAbout") : document.getElementById("titleEnter");
          showTitlePage("menu", target);
        }
        function titleEscape(e) {
          if (!titleActive) return;
          e.preventDefault();
          if (titlePage === "menu") closeTitle(); else backTitlePage();
        }
        titleDialog.addEventListener("cancel", titleEscape);
        titleDialog.addEventListener("close", function () { if (!titleDialog.open && titleActive) finishTitle(); });
        titleDialog.addEventListener("keydown", function (e) {
          // Native dialog manages focus and Escape. Fallback keeps focus inside the current view.
          if (titleNativeModal) return;
          if (e.key === "Escape") { titleEscape(e); return; }
          if (e.key !== "Tab") return;
          var items = Array.prototype.slice.call(titleViews[titlePage].querySelectorAll("button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, a[href]")).filter(function (el) { return !el.closest || !el.closest("[hidden]"); });
          if (!items.length) return;
          var first = items[0], last = items[items.length - 1];
          if (e.shiftKey && (document.activeElement === first || items.indexOf(document.activeElement) < 0)) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        });
        titleSkip.addEventListener("change", saveTitlePreference);
        document.getElementById("titleEnter").addEventListener("click", closeTitle);
        document.getElementById("titleHelpEnter").addEventListener("click", closeTitle);
        document.getElementById("titleHelp").addEventListener("click", function () { setHelpOrigin(false); showTitlePage("help"); });
        document.getElementById("titleAbout").addEventListener("click", function () { showTitlePage("about"); });
        ["titleHelpBack", "titleAboutBack", "titleCreditsBack", "titleCreditsDismiss", "titleGuidelineBack", "titleGuidelineEndBack"].forEach(function (id) {
          document.getElementById(id).addEventListener("click", backTitlePage);
        });
        document.getElementById("titleOpen").addEventListener("click", function () { openTitle("menu", this); });
        document.getElementById("creditsOpen").addEventListener("click", function () { openTitle("credits", this); });
        function closeHistoryView() {
          var previous = historyReturn;
          historyReturn = null;
          if (previous && previous.workshop) {
            closeTitle();
            document.getElementById("workshopPanel").scrollTop = previous.scroll;
          } else {
            showTitlePage("menu", previous && previous.focus || document.getElementById("titleHistory"));
            titleDialog.scrollTop = previous && previous.scroll || 0;
          }
        }
        document.getElementById("titleHistory").addEventListener("click", function () {
          historyReturn = {workshop:false, focus:this, scroll:titleDialog.scrollTop || 0};
          showTitlePage("history");
        });
        document.getElementById("historyOpen").addEventListener("click", function () {
          historyReturn = {workshop:true, scroll:document.getElementById("workshopPanel").scrollTop || 0};
          openTitle("history", this);
        });
        document.getElementById("titleHistoryBack").addEventListener("click", closeHistoryView);
        document.getElementById("titleHistoryDismiss").addEventListener("click", closeHistoryView);
        document.getElementById("titleHelpOpen").addEventListener("click", function () { setHelpOrigin(true); openTitle("help", this); });
        document.getElementById("titleGuideline").addEventListener("click", function () {
          document.getElementById("titleGuidelineBack").textContent = "スタート画面へ戻る";
          showTitlePage("guideline");
        });
        document.getElementById("guidelineOpen").addEventListener("click", function () {
          document.getElementById("titleGuidelineBack").textContent = "道具箱へ戻る";
          openTitle("guideline", this);
        });
        /* 読むだけのガイド：作品・保存データに触れない */
        var purposeCategory=null,guideGlossaryReturn=null;
        var purposeButtons=Array.prototype.slice.call(document.querySelectorAll("[data-guide-category]"));
        var purposeSections=Array.prototype.slice.call(document.querySelectorAll("[data-guide-section]"));
        function setHelpOrigin(workshop){
          var label=workshop?"工房へ戻る":"スタート画面へ戻る";
          document.getElementById("titleHelpBack").textContent=label;
          document.getElementById("titleHelpDismiss").setAttribute("aria-label",label);
          document.getElementById("titleHelpEnter").textContent=workshop?"工房へ戻る":"工房に入る";
        }
        function showPurposeCategory(key){
          var prev=purposeCategory;
          var section=key==null?null:purposeSections.find(function(el){return el.getAttribute("data-guide-section")===key;});
          if(key!=null&&!section)return;
          purposeCategory=key;
          document.getElementById("purposeGuideHome").hidden=!!section;
          document.getElementById("purposeGuideBack").hidden=!section;
          purposeSections.forEach(function(el){el.hidden=el!==section;});
          titleDialog.scrollTop=0;
          var focus=section?document.getElementById("purpose-heading-"+key):purposeButtons.find(function(el){return el.getAttribute("data-guide-category")===prev;})||titleFocusTargets.purpose;
          if(titleActive&&titlePage==="purpose")focus.focus({preventScroll:true});
        }
        function closeGlossaryView(){
          if(!guideGlossaryReturn){closeTitle();return;}
          var previous=guideGlossaryReturn;guideGlossaryReturn=null;
          document.getElementById("glossaryDismiss").setAttribute("aria-label","工房へ戻る");
          document.getElementById("glossaryDismiss").setAttribute("title","工房へ戻る");
          document.getElementById("glossaryClose").textContent="工房に戻る";
          showTitlePage("purpose",previous.focus);titleDialog.scrollTop=previous.scroll;
        }
        document.getElementById("titleHelpDismiss").addEventListener("click",backTitlePage);
        document.getElementById("purposeGuideOpen").addEventListener("click",function(){openTitle("purpose",this);showPurposeCategory(null);});
        document.getElementById("purposeGuideBack").addEventListener("click",function(){showPurposeCategory(null);});
        document.getElementById("purposeGuideDismiss").addEventListener("click",closeTitle);
        document.getElementById("purposeGuideClose").addEventListener("click",closeTitle);
        purposeButtons.forEach(function(b){b.addEventListener("click",function(){showPurposeCategory(b.getAttribute("data-guide-category"));});});
        document.querySelectorAll("[data-guide-term]").forEach(function(b){b.addEventListener("click",function(){
          var id=b.getAttribute("data-guide-term");if(titlePage!=="purpose"||!document.getElementById("term-"+id))return;
          guideGlossaryReturn={focus:b,scroll:titleDialog.scrollTop||0};
          openGlossary(b,id);
          document.getElementById("glossaryDismiss").setAttribute("aria-label","目的別ガイドへ戻る");
          document.getElementById("glossaryDismiss").setAttribute("title","目的別ガイドへ戻る");
          document.getElementById("glossaryClose").textContent="目的別ガイドへ戻る";
        });});
        /* 今の設定：初期値との比較。作品や設定を変更せず、開いた時点の値を読む。 */
        var settingsInitialState = JSON.parse(JSON.stringify(state));
        var settingsRows = [], settingsGroups = ["今の万華鏡","層ごとの設定","見た目・描画","道具箱・撮影"];
        var SETTINGS_LAYOUT_KEY="mangekyo-koubou:settings-layout:v1";
        function normalizeSettingsLayout(value){
          value=value||{};return {width:Number.isFinite(value.width)?Math.max(240,Math.min(900,Math.round(value.width/10)*10)):360,columns:[1,2,3].indexOf(value.columns)>=0?value.columns:1};
        }
        var settingsLayout=normalizeSettingsLayout(null),settingsOpen=false,settingsTab="settings",settingsDrag=null,settingsUpdateTimer=null,settingsLastSignature="",settingsToolsScroll=0,settingsWasCompact=false;
        var settingsPanel=document.getElementById("currentSettingsView"),settingsResize=document.getElementById("currentSettingsResize"),settingsTabs=document.getElementById("currentSettingsTabs");
        var settingsRenderedButtons=[];
        try{settingsLayout=normalizeSettingsLayout(JSON.parse(localStorage.getItem(SETTINGS_LAYOUT_KEY)||"null"));}catch(e){}
        function settingsCompact(){return toolboxMobile()||(window.innerWidth||1600)<1060;}
        function settingsWidthMax(){return Math.max(240,Math.min(900,Math.floor(((window.innerWidth||1600)-toolboxWidth()-256)/10)*10));}
        function settingsWidth(){return Math.min(settingsLayout.width,settingsWidthMax());}
        function saveSettingsLayout(){
          try{localStorage.setItem(SETTINGS_LAYOUT_KEY,JSON.stringify(settingsLayout));document.getElementById("currentSettingsLayoutStatus").textContent="幅と列数をこのブラウザに保存しました。";}
          catch(e){document.getElementById("currentSettingsLayoutStatus").textContent="幅と列数を保存できませんでした。画面内では変更できます。";}
        }
        function syncSettingsLayout(){
          if(!settingsLayout||!settingsPanel)return;
          var compact=settingsCompact(),width=settingsWidth(),layout=document.getElementById("workshopLayout"),visible=settingsOpen&&(!compact||settingsTab==="settings");
          if(settingsOpen&&compact&&!settingsWasCompact)settingsToolsScroll=categoryPanel.scrollTop||0;
          settingsWasCompact=compact;
          document.body.classList.toggle("settings-open",settingsOpen);document.body.classList.toggle("settings-tools-tab",settingsOpen&&compact&&settingsTab==="tools");
          if(layout.style.setProperty)layout.style.setProperty("--settings-width",width+"px");
          if(settingsPanel.style.setProperty)settingsPanel.style.setProperty("--settings-columns",String(settingsLayout.columns));
          settingsPanel.setAttribute("data-columns",String(settingsLayout.columns));settingsPanel.hidden=!visible;settingsTabs.hidden=!settingsOpen||!compact;settingsResize.hidden=!settingsOpen||compact;
          document.getElementById("currentSettingsOpen").setAttribute("aria-expanded",String(visible));
          document.getElementById("currentSettingsToolsTab").setAttribute("aria-pressed",String(settingsTab==="tools"));document.getElementById("currentSettingsListTab").setAttribute("aria-pressed",String(settingsTab==="settings"));
          document.getElementById("currentSettingsColumns").value=String(settingsLayout.columns);
          var slider=document.getElementById("currentSettingsWidth");slider.max=String(settingsWidthMax());slider.value=String(width);slider.disabled=compact;
          document.getElementById("currentSettingsWidthValue").textContent=compact?"指定 "+settingsLayout.width+" px":width+" px"+(width!==settingsLayout.width?"（指定 "+settingsLayout.width+" px）":"");
          document.getElementById("currentSettingsWidthNote").textContent=compact?"狭い画面では道具箱と切り替えて表示します。横幅の指定は広い画面で使われます。列数は1・2・3列から選べます。":"左側の境界線をドラッグして横幅を変更できます。幅と列数は端末設定として保存します。";
          settingsResize.setAttribute("aria-valuemax",String(settingsWidthMax()));settingsResize.setAttribute("aria-valuenow",String(width));
          resize();frameDirty=true;
        }
        function setSettingsWidth(value,save){
          settingsLayout.width=Math.max(240,Math.min(settingsWidthMax(),Math.round((Number(value)||360)/10)*10));syncSettingsLayout();if(save)saveSettingsLayout();
        }
        function setSettingsTab(tab,focus){
          if(tab!=="tools"&&tab!=="settings")return;
          if(settingsCompact()&&settingsTab==="tools")settingsToolsScroll=categoryPanel.scrollTop||0;
          settingsTab=tab;syncSettingsLayout();
          if(tab==="tools"){categoryPanel.scrollTop=settingsToolsScroll;if(focus)document.getElementById("currentSettingsToolsTab").focus();}
          else{refreshCurrentSettings();if(focus)document.getElementById("currentSettingsHeading").focus({preventScroll:true});}
        }
        function openCurrentSettings(){
          if(titleActive)return;
          toolboxShowNow();settingsToolsScroll=categoryPanel.scrollTop||0;settingsOpen=true;settingsTab="settings";
          syncSettingsLayout();refreshCurrentSettings();scheduleToolbox();document.getElementById("currentSettingsHeading").focus({preventScroll:true});
        }
        function closeCurrentSettings(focus){
          if(!settingsOpen)return;
          if(settingsUpdateTimer!==null){clearTimeout(settingsUpdateTimer);settingsUpdateTimer=null;}
          if(settingsDrag){var dragId=settingsDrag.id;settingsDrag=null;try{if(settingsResize.releasePointerCapture)settingsResize.releasePointerCapture(dragId);}catch(e){}saveSettingsLayout();}
          var restoreTools=settingsCompact()&&settingsTab==="settings";
          settingsOpen=false;syncSettingsLayout();if(restoreTools)categoryPanel.scrollTop=settingsToolsScroll;
          scheduleToolbox();if(focus!==false)document.getElementById("currentSettingsOpen").focus({preventScroll:true});
        }
        function refreshCurrentSettings(){
          if(settingsUpdateTimer!==null){clearTimeout(settingsUpdateTimer);settingsUpdateTimer=null;}
          if(!settingsOpen||titleActive)return;
          var rows=collectCurrentSettings(),signature=JSON.stringify(rows);
          if(signature!==settingsLastSignature){settingsRows=rows;settingsLastSignature=signature;renderCurrentSettings();}
        }
        function queueSettingsUpdate(){
          if(!settingsOpen||titleActive)return;
          if(settingsUpdateTimer!==null)clearTimeout(settingsUpdateTimer);
          settingsUpdateTimer=setTimeout(refreshCurrentSettings,120);
        }
        function settingsLabel(id,fallback) {
          var label=document.querySelector('label[for="'+id+'"]');
          var span=label&&label.querySelector("span");
          return span&&span.textContent.trim()||fallback;
        }
        function collectCurrentSettings() {
          var rows=[],d=settingsInitialState;
          function add(group,label,value,changed,scope,target,note) {
            rows.push({group:group,label:label,value:String(value),changed:!!changed,scope:scope,target:target,note:note||""});
          }
          function work(label,value,changed,target,note){add(0,label,value,changed,"作品",target,note);}
          function view(label,value,changed,target,note){add(2,label,value,changed,"端末設定",target,note);}
          function on(value){return value?"ON":"OFF";}
          function percent(value){return Math.round(value)+"%";}
          function shapes(map){return SHAPES.filter(function(k){return map[k];}).map(function(k){return SHAPE_NAMES[k];}).join("・");}
          work("鏡システム",MIRROR_NAMES[state.mirror],state.mirror!==d.mirror,"mirror");
          work("分割数",primarySegments()+"分割",primarySegments()!==d.segments,"seg",state.mirror==="three"||state.mirror==="four"?"この鏡では固定。自由指定の保存値は"+state.segments+"分割です。":"奇数は回転対称、偶数は鏡映対称です。");
          work("オブジェクト",OBJECT_NAMES[state.object],state.object!==d.object,"object",state.object==="wand"?"流れる向き："+(state.wandFlipSign<0?"反転":"通常"):"");
          work("筒の中身",state.mode==="oil"?"オイル式":"ドライ式",state.mode!==d.mode,"mode");
          work("粘度",percent(state.viscosity*100),state.viscosity!==d.viscosity,"visc",state.mode==="oil"?"流れに反映中":"ドライ式のため、現在の流れには反映されません。");
          work("扱い方",state.parlor?"台座付き・パーラー":"手持ち",state.parlor!==d.parlor,"parlor");
          work("筒の外装",SHELLS[state.shell].name,state.shell!==d.shell,"shell");
          work("色硝子",state.palette.name,state.palette.name!==d.palette.name,"palette");
          work("季節の欠片",state.seasonName||"個別に設定",!!state.seasonName,"season");
          work("選択中の形",shapes(state.shapesOn),shapes(state.shapesOn)!==shapes(d.shapesOn),"pieces");
          work("欠片の数",pieces.length+"個／層",pieces.length!==26,"pieces","層ごとの実際の個数は「層ごとの設定」で確認できます。");
          work("欠片の質感",["通常硝子"].concat(MATS.slice(1).filter(function(k){return state.materials[k];}).map(function(k){return MATERIAL_NAMES[k];})).join("・"),JSON.stringify(state.materials)!==JSON.stringify(d.materials),"material","フラグメントマテリアルに個別指定がある場合はそちらが優先されます。");
          work("巡る速さ",percent(state.speed*100),state.speed!==d.speed,"speed");
          work("重ねと流れ",state.layerCount+"層",requestedLayerCount!==d.layerCount,"layers",requestedLayerCount>state.layerCount?"元の"+requestedLayerCount+"層の設定を保持中。広い表示で復元します。":"表示上限："+maxLayerCount()+"層");
          work("層の見せ方",splitActive()?"分割表示":"重ね表示",state.disp!==d.disp||state.layerCount>=4||tuneEnabled(),tuneEnabled()?"tune":"disp",tuneEnabled()?"層別調律の表示設定を使用中。変更は「層別調律」で行います。":state.layerCount>=4?"4〜5層の通常表示は分割で固定です。":"");
          work("層別調律",tuneEnabled()?"第"+(tuneCurrent()+1)+"層を選択中":"OFF",!!state.tune,"tune",state.tune&&!tuneEnabled()?"調律データは保持中。2層以上で使用できます。":"");
          work("光源",LIGHT_NAMES[state.light]+(lightAuto?"（実時刻で自動）":""),state.light!==d.light||lightAuto,"light");
          work("内部ビュー",on(state.internal),state.internal!==d.internal,"internal");
          work("二筒見比べ",on(state.compare),state.compare!==d.compare,"compare",state.compare&&(state.internal||splitActive())?"内部ビュー・分割表示中のため、二の筒は一時的に非表示です。":"");
          work("二の筒の色",state.palette2.name,state.palette2.name!==d.palette2.name,"compare",state.compare?"":"見比べがOFFのため非表示です。");
          work("二の筒の分割数",state.segments2+"分割",state.segments2!==d.segments2,"compare");
          work("ワンドの向き",state.wandFlipSign<0?"反転":"通常",state.wandFlipSign!==d.wandFlipSign,"object",state.object!=="wand"?"ワンド式を選ぶと使われます。":"");
          [["動き",state.paused?"一時停止中":"再生中",state.paused!==d.paused],["音",on(state.sound),state.sound!==d.sound],["音量",percent(state.volume),state.volume!==d.volume]].forEach(function(a){add(0,a[0],a[1],a[2],a[0]==="動き"?"作品":"動作状態","finish",a[0]==="音量"&&!state.sound?"音がOFFのため消音中です。":"");});
          add(0,"ショーモード",on(state.show),state.show!==d.show,"動作状態","show");
          var f=state.fragment,m=state.materialDesign,sz=state.sizeDesign;
          work("フラグメントカラー",on(f.enabled),f.enabled!==d.fragment.enabled,"fragment");
          work("フラグメントマテリアル",on(m.enabled),m.enabled!==d.materialDesign.enabled,"fragment-material");
          function rules(map,scope,kind,enabled,hidden) {
            SHAPES.forEach(function(shape){
              if(!map[shape])return;
              var rule=map[shape],value=kind==="色"?rule.colors.join("・")+" ／ 染まり："+(rule.dye?"許可":"維持"):MATS.filter(function(k,i){return rule[MATS.indexOf(k)]>0;}).map(function(k){return MATERIAL_NAMES[k]+" "+rule[MATS.indexOf(k)];}).join("・");
              add(1,scope+"・"+SHAPE_NAMES[shape]+"の"+kind,value,true,"作品",kind==="色"?"fragment":"fragment-material",hidden?"現在の表示対象外。個別指定を保持しています。":enabled?"層別指定 → 全層共通 → 通常設定の順で適用します。":"機能がOFFのため、個別指定は保持のみです。");
            });
            if(kind==="素材"&&map["*"])add(1,scope+"・全形状の素材",MATS.filter(function(k,i){return map["*"][i]>0;}).map(function(k){return MATERIAL_NAMES[k]+" "+map["*"][MATS.indexOf(k)];}).join("・"),true,"作品","fragment-material",hidden?"現在の表示対象外。個別指定を保持しています。":enabled?"数値は混合比率です。形状の個別指定が優先されます。":"機能がOFFのため保持のみです。");
          }
          add(1,"全層共通・欠片のサイズ",percent(sz.global.scale)+" ／ ばらつき "+percent(sz.global.spread),sz.global.scale!==100||sz.global.spread!==100,"作品","fragment-size","層に個別指定がある場合は、個別指定が優先されます。");
          rules(f.global,"全層共通","色",f.enabled);rules(m.global,"全層共通","素材",m.enabled);
          for(var i=0;i<5;i++){
            if(i>=requestedLayerCount&&!Object.keys(f.layers[i]).length&&!Object.keys(m.layers[i]).length&&!sz.layers[i])continue;
            var prefix="第"+(i+1)+"層",hidden=i>=state.layerCount,rule=sz.layers[i]||sz.global;
            add(1,prefix+"・欠片の数",layerList(i).length+"個",layerList(i).length!==26,"作品","pieces",hidden?"現在の表示対象外。データを保持しています。":"表示中");
            add(1,prefix+"・欠片のサイズ",percent(rule.scale)+" ／ ばらつき "+percent(rule.spread),!!sz.layers[i],"作品","fragment-size",sz.layers[i]?"この層の個別指定":"全層共通の値を使用");
            add(1,prefix+"・色の指定",Object.keys(f.layers[i]).length?Object.keys(f.layers[i]).length+"形状を個別指定":"全層共通／色硝子を使用",!!Object.keys(f.layers[i]).length,"作品","fragment",f.enabled?"個別指定のない形状は共通設定を使います。":"フラグメントカラーがOFFのため、色硝子を使用します。");
            add(1,prefix+"・素材の指定",Object.keys(m.layers[i]).length?Object.keys(m.layers[i]).length+"件の個別指定":"全層共通／欠片の質感を使用",!!Object.keys(m.layers[i]).length,"作品","fragment-material",m.enabled?"個別指定のない形状は共通設定を使います。":"フラグメントマテリアルがOFFのため、欠片の質感を使用します。");
            if(state.tune)add(1,prefix+"・調律",state.tune.locked[i]?"固定済み":"未固定",true,"作品","tune",hidden?"現在の表示対象外":"角度 "+Math.round(((state.tune.angles[i]*180/Math.PI)%360+360)%360)+"°");
            rules(f.layers[i],prefix,"色",f.enabled,hidden);rules(m.layers[i],prefix,"素材",m.enabled,hidden);
          }
          var g=state.grade;
          add(2,"色調仕上げ",on(g.enabled),g.enabled!==GRADE_DEFAULT.enabled,"作品","grade",gradeActive(g)?"映像に反映中":g.enabled?"中立の値／強さ0のため、映像への色補正はありません。":"設定値は保持しています。");
          add(2,"色選択の色空間",g.space.toUpperCase(),g.space!==GRADE_DEFAULT.space,"作品","grade","出力はsRGBです。");
          var gradeLabels={amount:"仕上げの強さ",exposure:"露出",contrast:"コントラスト",saturation:"彩度",temp:"色温度",tint:"色かぶり",balance:"階調バランス",shadowHue:"暗部・色相",shadowSat:"暗部・着色の強さ",shadowLift:"暗部・明るさ",midHue:"中間調・色相",midSat:"中間調・着色の強さ",midLift:"中間調・明るさ",highHue:"明部・色相",highSat:"明部・着色の強さ",highLift:"明部・明るさ"};
          Object.keys(GRADE_RANGES).forEach(function(k){add(2,"色調・"+gradeLabels[k],k==="exposure"?(g[k]/100).toFixed(2)+" EV":g[k]+(k.indexOf("Hue")>=0?"°":""),g[k]!==GRADE_DEFAULT[k],"作品","grade",g.enabled?"":"色調仕上げがOFFのため保持のみです。");});
          view("描画品質",QUALITY_PRESETS[renderQuality].label,renderQuality!=="balance","quality",opticPerfDrop?"自動調整で負荷を軽減中（"+opticPerfDrop+"段階）":"");
          view("描画エンジンの選択",ENGINE_NAMES[renderEngineRequested],renderEngineRequested!=="canvas2d","render-engine");
          view("実際の描画エンジン",ENGINE_NAMES[renderEngineActive],renderEngineActive!==renderEngineRequested,"render-engine",document.getElementById("engineStatus").textContent);
          view("光の表情",({natural:"自然光学",fantasy:"宝石幻想",harmony:"調和",custom:"カスタム"})[opticSettings.mode],opticSettings.mode!==OPTIC_DEFAULT.mode||opticSettings.manualMode,"optical",opticSettings.manualMode?"手動指定":"画質プリセットの標準演出");
          OPTIC_SLIDERS.forEach(function(k){var target=k==="natural"||k==="fantasy"?"optical":"optical-details",active=target==="optical"?opticSettings.mode==="custom":opticalAmount(k)>0;view(settingsLabel("optic-"+k,k),percent(opticSettings[k]),opticSettings[k]!==OPTIC_DEFAULT[k]||opticSettings.manualEffects.indexOf(k)>=0,target,active?"演出に反映中":"現在の光の表情・画質・強さでは、この値による演出はありません。");});
          view("美麗化の自動調整",on(opticSettings.auto),opticSettings.auto!==OPTIC_DEFAULT.auto,"performance");
          view("輪郭プリセット",OUTLINE_LABELS[outlineSettings.mode],outlineSettings.mode!=="natural","outline","すべての画質・描画エンジンで共通です。");
          OUTLINE_FIELDS.forEach(function(k,i){view(settingsLabel("outline-"+k,k),percent(outlineSettings[k]),outlineSettings[k]!==OUTLINE_PRESETS.natural[i],"outline");});
          view("実験的光学システム",on(expSettings.enabled),expSettings.enabled,"experimental");
          view("実験的光学の自動調整",on(expSettings.auto),expSettings.auto!==true,"experimental",expDrop?"負荷を軽減中（"+expDrop+"段階）":"");
          var expNames={liquid:"液体光学",photon:"擬似フォトンマッピング",ssr:"SSR風反射",fresnel:"フレネル風反射",gi:"擬似グローバルイルミネーション",volume:"擬似ボリューメトリックライト",film:"薄膜干渉",multi:"多重反射"};
          EXP_GROUPS.forEach(function(k){view(expNames[k],on(expSettings.effects[k]),expSettings.effects[k],"exp-"+k,expSettings.enabled&&expSettings.effects[k]?"有効":"親システムまたは個別機能がOFFです。");});
          Object.keys(EXP_FIELDS).forEach(function(k){var spec=EXP_FIELDS[k],active=expSettings.enabled&&(spec[3]==="master"||expSettings.effects[spec[3]]);view((expNames[spec[3]]||"実験的光学")+"・"+settingsLabel("exp-"+k,k),k==="ior"?(expSettings[k]/100).toFixed(2):expSettings[k]+(k==="bounces"?"回":"%"),expSettings[k]!==spec[2],spec[3]==="master"?"experimental":"exp-"+spec[3],active?"":"現在は無効。設定値は保持しています。");});
          view("液体光学の色",expSettings.color,expSettings.color!=="#75cbea","exp-liquid",expSettings.enabled&&expSettings.effects.liquid?"":"現在は無効。設定値は保持しています。");
          var cap=readCaptureSettings(),capNames={fit:"切り取り範囲",size:"撮影サイズ",format:"画像形式",background:"PNGの背景",target:"4層分割の撮影対象",quality:"撮影時の画質"};
          Object.keys(CAPTURE_DEFAULT).forEach(function(k){var value=({fit:{standard:"標準（正方形）",auto:"自動フィット"},background:{dark:"黒系背景",transparent:"透明"},target:{all:"全体",layers:"各層のみ（2×2）",composite:"合成のみ"},quality:{screen:"画面と同じ",high:"高品質で再描画"}})[k];add(3,capNames[k],value?value[cap[k]]:k==="size"?cap[k]+" px":cap[k].toUpperCase(),cap[k]!==CAPTURE_DEFAULT[k],"端末設定","finish",k==="background"&&cap.format!=="png"?"PNGを選ぶと使用されます。":k==="target"&&!captureFourAvailable()?"通常の4層分割表示で使用されます。":"");});
          var tb=normalizeToolbox(null),tbNames={width:"道具箱の横幅",mode:"道具箱の表示",delay:"自動非表示まで",effect:"非表示の演出"};
          Object.keys(tbNames).forEach(function(k){var value=k==="width"?toolboxSettings[k]+" px":k==="delay"?toolboxSettings[k]+"秒":({always:"常時表示",auto:"一定時間で自動非表示",manual:"手動で表示・非表示",fade:"透過して消える",slide:"スライドして消える",instant:"即座に非表示"})[toolboxSettings[k]];add(3,tbNames[k],value,toolboxSettings[k]!==tb[k],"端末設定","toolbox",k==="width"?"現在の表示："+(toolboxMobile()?"スマホ1列":toolboxWidth()+" px"):k==="delay"&&toolboxSettings.mode!=="auto"?"自動非表示のときに使用されます。":"");});
          add(3,"カテゴリ切り替えの演出",({fade:"フェード",slide:"スライド",instant:"即時",zoom:"ズーム"})[categoryEffect],categoryEffect!=="fade","端末設定","toolbox");
          return rows;
        }
        function settingsJump(target) {
          var key=target.indexOf("exp-")===0?"experimental":target;
          var cat=toolboxCategories.find(function(c){return c.ids.indexOf(key)>=0;});
          var btn=document.getElementById("acc-btn-"+target),parent=document.getElementById("acc-btn-"+key);
          if(!cat||!btn||!parent)return;
          if(settingsCompact())setSettingsTab("tools",false);
          navigateToolboxCategory(cat.key,false);
          if(parent.getAttribute("aria-expanded")!=="true")parent.click();
          if(btn!==parent&&btn.getAttribute("aria-expanded")!=="true")btn.click();
          btn.focus({preventScroll:true});if(btn.scrollIntoView)btn.scrollIntoView({block:"nearest"});
          var chrome=document.getElementById("toolboxCategoryChrome").getBoundingClientRect(),top=btn.getBoundingClientRect().top;
          if(top<chrome.top+chrome.height+8)categoryPanel.scrollTop=Math.max(0,categoryPanel.scrollTop-(chrome.top+chrome.height+8-top));
        }
        function renderCurrentSettings() {
          var all=document.getElementById("currentSettingsFilter").value==="all",query=document.getElementById("currentSettingsSearch").value.trim().toLowerCase();
          var rows=settingsRows.filter(function(r){return (all||r.changed)&&(!query||(settingsGroups[r.group]+r.label+r.value+r.scope+r.note).toLowerCase().indexOf(query)>=0);});
          var focused=document.activeElement,focusKey=focused&&focused.getAttribute?focused.getAttribute("data-settings-key"):null,scroll=settingsPanel.scrollTop||0;
          var content=document.getElementById("currentSettingsContent");while(content.firstChild)content.removeChild(content.firstChild);settingsRenderedButtons=[];
          settingsGroups.forEach(function(name,index){
            var groupRows=rows.filter(function(r){return r.group===index;});if(!groupRows.length)return;
            var section=document.createElement("section"),heading=document.createElement("h3"),list=document.createElement("div");section.className="current-settings-group";heading.textContent=name;list.className="current-settings-list";section.appendChild(heading);section.appendChild(list);
            groupRows.forEach(function(row){
              var button=document.createElement("button");button.type="button";button.className="current-setting";button.setAttribute("data-settings-key",row.group+"|"+row.label);settingsRenderedButtons.push(button);button.setAttribute("data-changed",String(row.changed));button.setAttribute("aria-label",row.label+"："+row.value+"。"+row.scope+"。"+row.note+" 設定場所を開く");
              [["current-setting-label",row.label],["current-setting-value",row.value],["current-setting-meta",row.scope+(row.changed?" ・ 変更あり":" ・ 初期値")],["current-setting-note",row.note]].forEach(function(pair){if(!pair[1])return;var span=document.createElement("span");span.className=pair[0];span.textContent=pair[1];button.appendChild(span);});
              button.addEventListener("click",function(){settingsJump(row.target);});list.appendChild(button);
            });content.appendChild(section);
          });
          document.getElementById("currentSettingsCount").textContent=rows.length+"項目を表示 ／ 全"+settingsRows.length+"項目";
          document.getElementById("currentSettingsEmpty").hidden=rows.length!==0;
          if(focusKey){var replacement=settingsRenderedButtons.find(function(b){return b.getAttribute("data-settings-key")===focusKey;});if(replacement)replacement.focus({preventScroll:true});else document.getElementById("currentSettingsSearch").focus({preventScroll:true});}
          settingsPanel.scrollTop=scroll;
        }
        document.getElementById("currentSettingsOpen").addEventListener("click",function(){
          if(settingsOpen&&(!settingsCompact()||settingsTab==="settings"))closeCurrentSettings();else openCurrentSettings();
        });
        document.getElementById("currentSettingsFilter").addEventListener("change",renderCurrentSettings);
        document.getElementById("currentSettingsSearch").addEventListener("input",renderCurrentSettings);
        document.getElementById("currentSettingsRefresh").addEventListener("click",function(){refreshCurrentSettings();renderCurrentSettings();});
        ["currentSettingsDismiss","currentSettingsClose"].forEach(function(id){document.getElementById(id).addEventListener("click",function(){closeCurrentSettings();});});
        document.getElementById("currentSettingsToolsTab").addEventListener("click",function(){setSettingsTab("tools",true);});
        document.getElementById("currentSettingsListTab").addEventListener("click",function(){setSettingsTab("settings",true);});
        document.getElementById("currentSettingsColumns").addEventListener("change",function(){settingsLayout.columns=normalizeSettingsLayout({columns:Number(this.value)}).columns;syncSettingsLayout();saveSettingsLayout();});
        document.getElementById("currentSettingsWidth").addEventListener("input",function(){if(!settingsCompact())setSettingsWidth(this.value,true);});
        settingsResize.addEventListener("pointerdown",function(e){if(settingsCompact()||e.button!==0)return;settingsDrag={id:e.pointerId,x:e.clientX,width:settingsWidth()};try{settingsResize.setPointerCapture(e.pointerId);}catch(err){}if(e.preventDefault)e.preventDefault();});
        settingsResize.addEventListener("pointermove",function(e){if(settingsDrag&&settingsDrag.id===e.pointerId)setSettingsWidth(settingsDrag.width+settingsDrag.x-e.clientX,false);});
        function endSettingsDrag(e){if(settingsDrag&&settingsDrag.id===e.pointerId){settingsDrag=null;saveSettingsLayout();}}
        ["pointerup","pointercancel","lostpointercapture"].forEach(function(type){settingsResize.addEventListener(type,endSettingsDrag);});
        settingsResize.addEventListener("keydown",function(e){if(["ArrowLeft","ArrowRight","Home","End"].indexOf(e.key)<0||settingsCompact())return;setSettingsWidth(e.key==="Home"?240:e.key==="End"?settingsWidthMax():settingsWidth()+(e.key==="ArrowLeft"?20:-20),true);if(e.preventDefault)e.preventDefault();});
        [settingsPanel,settingsTabs,document.getElementById("currentSettingsOpen")].forEach(function(el){el.addEventListener("keydown",function(e){if(e.key!=="Escape"||!settingsOpen||titleActive)return;if(e.preventDefault)e.preventDefault();if(e.stopPropagation)e.stopPropagation();closeCurrentSettings();});});
        ["input","change","click"].forEach(function(type){categoryPanel.addEventListener(type,queueSettingsUpdate);});
        window.addEventListener("resize",function(){syncSettingsLayout();queueSettingsUpdate();});
        window.addEventListener("blur",function(){if(settingsDrag){settingsDrag=null;saveSettingsLayout();}});
        document.getElementById("currentSettingsFilter").value="changed";
        syncSettingsLayout();
        function initTitle() {
          if (readTitlePreference()) { titleEntered = true; return; }
          openTitle("menu");
        }


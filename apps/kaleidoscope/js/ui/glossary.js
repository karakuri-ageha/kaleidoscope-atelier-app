"use strict";
        /* ================= 工房の用語帳：ローカル電子辞書 ================= */
        var GLOSSARY_PREF_KEY="mangekyo-koubou:glossary:v1";
        var glossarySearch=document.getElementById("glossarySearch"),glossaryCategory=document.getElementById("glossaryCategory"),glossarySort=document.getElementById("glossarySort");
        var glossaryCards=Array.prototype.slice.call(document.querySelectorAll("[data-term]"));
        var glossaryNames=["鏡の仕組み","オブジェクト","硝子と素材","動きと構造","光と鑑賞","工房独自の機能","色彩と映像"],glossaryEntries=[],glossaryIndex=Object.create(null);
        var glossarySampleCanvas=null,glossarySampleHost=null,glossaryTileCanvas=null;
        var glossaryPage="home",glossaryMode="all",glossaryId=null,glossaryTrail=[],glossaryRecent=[],glossaryFavorites=[],glossaryRemember=false;
        var glossaryLastControls=null,glossaryListContext=false,glossaryRecommended=["mirror","segments","palette","layers","light","recipe","backup","quality","toolbox"];
        var glossaryList=document.getElementById("glossaryList"),glossaryListPane=document.getElementById("glossaryListPane"),glossaryWorkspace=document.getElementById("glossaryWorkspace");
        function glossaryNormalize(s) {
          return String(s || "").normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g,function(ch){return String.fromCharCode(ch.charCodeAt(0)-96);});
        }
        glossaryCards.forEach(function(card,i){
          var id=card.getAttribute("data-term"),reading=card.getAttribute("data-reading")||"",heading=card.querySelector("h3"),name=heading?heading.textContent.trim():id;
          if(reading&&name.endsWith(reading))name=name.slice(0,-reading.length).trim();
          var summary=card.querySelector("h3 + p"),entry={id:id,card:card,category:card.getAttribute("data-category"),reading:reading,name:name,order:i,lookup:glossaryNormalize(card.getAttribute("data-lookup")+" "+name+" "+reading)};
          var button=document.createElement("button");button.type="button";button.className="glossary-index-item";button.setAttribute("data-glossary-item",id);
          var label=document.createElement("strong");label.textContent=name;button.appendChild(label);
          var kana=document.createElement("span");kana.textContent=reading;button.appendChild(kana);
          if(summary){var hint=document.createElement("span");hint.textContent=summary.textContent.trim();button.appendChild(hint);}
          button.addEventListener("click",function(){jumpGlossary(id,button);});
          entry.button=button;glossaryEntries.push(entry);glossaryIndex[id]=entry;card.hidden=true;
        });
        function glossaryValidIds(raw,limit){
          if(!Array.isArray(raw))return [];
          return raw.filter(function(id,i){return typeof id==="string"&&!!glossaryIndex[id]&&raw.indexOf(id)===i;}).slice(0,limit);
        }
        try{
          var glossarySaved=JSON.parse(localStorage.getItem(GLOSSARY_PREF_KEY)||"null");
          if(glossarySaved&&typeof glossarySaved==="object"){
            glossaryFavorites=glossaryValidIds(glossarySaved.favorites,glossaryCards.length);
            glossaryRemember=glossarySaved.remember===true;
            glossaryRecent=glossaryRemember?glossaryValidIds(glossarySaved.recent,20):[];
          }
        }catch(e){}
        function saveGlossaryPrefs(){
          try{localStorage.setItem(GLOSSARY_PREF_KEY,JSON.stringify({favorites:glossaryFavorites,remember:glossaryRemember,recent:glossaryRemember?glossaryRecent:[]}));document.getElementById("glossarySaveStatus").textContent="";}
          catch(e){document.getElementById("glossarySaveStatus").textContent="端末保存ができません。今回の閲覧中のみ反映します。";}
        }
        function glossaryHomeCounts(){
          glossaryNames.forEach(function(name,i){document.getElementById("glossaryCount-"+i).textContent=glossaryEntries.filter(function(e){return e.category===String(i);}).length+"語";});
          document.getElementById("glossaryCount-all").textContent=glossaryCards.length+"語";
          document.getElementById("glossaryEntryCount").textContent=glossaryCards.length+"語";
          document.getElementById("glossaryFavoriteCount").textContent=glossaryFavorites.length+"語";
          document.getElementById("glossaryRecentCount").textContent=glossaryRecent.length+"語";
          document.getElementById("glossaryRemember").checked=glossaryRemember;
        }
        function glossaryMatches(){
          var query=glossaryNormalize(glossarySearch.value).trim(),words=query.split(/\s+/).filter(Boolean),category=glossaryCategory.value||"all";
          var subset=glossaryMode==="favorites"?glossaryFavorites:glossaryMode==="recent"?glossaryRecent:glossaryMode==="recommended"?glossaryRecommended:null;
          var entries=glossaryEntries.filter(function(e){return (!subset||subset.indexOf(e.id)!==-1)&&(category==="all"||category===e.category)&&words.every(function(w){return e.lookup.indexOf(w)!==-1;});});
          function categoryOrder(a,b){return Number(a.category)-Number(b.category)||a.order-b.order;}
          function score(e){var name=glossaryNormalize(e.name),reading=glossaryNormalize(e.reading);return name===query||reading===query?0:name.indexOf(query)===0||reading.indexOf(query)===0?1:name.indexOf(query)!==-1||reading.indexOf(query)!==-1?2:3;}
          var sort=glossarySort.value||"category";
          if(sort==="kana")entries.sort(function(a,b){return a.reading.localeCompare(b.reading,"ja")||categoryOrder(a,b);});
          else if(sort==="relevance"&&query)entries.sort(function(a,b){return score(a)-score(b)||categoryOrder(a,b);});
          else if(sort==="collection"&&subset)entries.sort(function(a,b){return subset.indexOf(a.id)-subset.indexOf(b.id);});
          else entries.sort(categoryOrder);
          return entries;
        }
        function glossaryListLabel(){return glossaryMode==="favorites"?"お気に入り":glossaryMode==="recent"?"最近見た用語":glossaryMode==="recommended"?"はじめに知っておく用語":glossaryCategory.value==="all"||!glossaryCategory.value?"すべての用語":glossaryNames[Number(glossaryCategory.value)]||"すべての用語";}
        function glossaryRenderList(){
          var entries=glossaryMatches(),label=glossaryListLabel();
          while(glossaryList.firstChild)glossaryList.removeChild(glossaryList.firstChild);
          entries.forEach(function(e){e.button.setAttribute("aria-current",String(glossaryPage==="detail"&&e.id===glossaryId));glossaryList.appendChild(e.button);});
          document.getElementById("glossaryListHeading").textContent=label;
          document.getElementById("glossaryResult").textContent=entries.length?entries.length+" / "+glossaryCards.length+"語":"該当する用語はありません。条件を変更してください。";
          return entries.length;
        }
        function glossaryLayout(){
          var wide=!(window.matchMedia&&window.matchMedia("(max-width:900px)").matches);
          var split=glossaryPage==="detail"&&glossaryListContext&&wide;
          glossaryWorkspace.classList.toggle("glossary-split",split);
          glossaryListPane.hidden=glossaryPage!=="list"&&!split;
          document.getElementById("glossarySearchBox").hidden=glossaryPage==="detail"&&!split;
          document.getElementById("glossaryFilters").hidden=glossaryPage==="home";
        }
        function glossaryRender(){
          var entry=glossaryIndex[glossaryId],detail=glossaryPage==="detail"&&!!entry;
          glossaryCards.forEach(function(card){card.hidden=!detail||card!==entry.card;});
          document.getElementById("glossaryHome").hidden=glossaryPage!=="home";
          glossaryWorkspace.hidden=glossaryPage==="home";
          document.getElementById("glossaryDetailPane").hidden=!detail;
          var listBack=document.getElementById("glossaryListBack");listBack.hidden=!detail;listBack.textContent=glossaryTrail.some(function(s){return s.page==="list";})?"一覧へ":"用語帳ホームへ";
          var collectionSort=document.getElementById("glossaryCollectionSort");collectionSort.hidden=glossaryMode==="all";collectionSort.disabled=glossaryMode==="all";collectionSort.textContent=glossaryMode==="recent"?"閲覧順":glossaryMode==="favorites"?"登録順":"おすすめ順";
          document.getElementById("titleGlossaryBack").disabled=glossaryPage==="home"&&!glossaryTrail.length;
          document.getElementById("glossaryPath").textContent=glossaryPage==="home"?"ホーム":detail?"用語詳細 / "+entry.name:"用語一覧 / "+glossaryListLabel();
          glossaryHomeCounts();glossaryLayout();
          if(glossaryPage==="home")document.getElementById("glossaryResult").textContent=glossaryCards.length+"語";
          else if(glossaryPage==="list"||glossaryListContext)glossaryRenderList();
          else document.getElementById("glossaryResult").textContent=detail?glossaryNames[Number(entry.category)]:"";
          glossaryLastControls={query:glossarySearch.value,category:glossaryCategory.value,sort:glossarySort.value};
          var fav=document.getElementById("glossaryFavorite"),saved=detail&&glossaryFavorites.indexOf(glossaryId)!==-1;
          fav.setAttribute("aria-pressed",String(!!saved));fav.textContent=saved?"★ お気に入りから解除":"☆ お気に入りに追加";
        }
        function glossarySnapshot(focus){
          return {page:glossaryPage,mode:glossaryMode,id:glossaryId,query:glossarySearch.value,category:glossaryCategory.value,sort:glossarySort.value,listContext:glossaryListContext,scroll:titleDialog.scrollTop||0,listScroll:glossaryListPane.scrollTop||0,focus:focus||document.activeElement};
        }
        function glossaryPush(focus){glossaryTrail.push(glossarySnapshot(focus));if(glossaryTrail.length>80)glossaryTrail.shift();}
        function clearGlossarySample(){if(glossarySampleHost)glossarySampleHost.hidden=true;glossarySampleHost=null;}
        function glossaryFocus(el){if(el)el.focus({preventScroll:true});}
        function glossaryRestore(s){
          clearGlossarySample();glossaryPage=s.page;glossaryMode=s.mode;glossaryId=s.id;glossaryListContext=s.listContext;glossarySearch.value=s.query;glossaryCategory.value=s.category;glossarySort.value=s.sort;
          glossaryRender();var target=s.focus;
          if(!target||target.hidden||(target.closest&&target.closest("[hidden]"))||(typeof target.isConnected==="boolean"&&!target.isConnected))target=glossaryPage==="detail"?glossaryIndex[glossaryId].card:glossaryPage==="list"?document.getElementById("glossaryListHeading"):titleFocusTargets.glossary;
          glossaryFocus(target);titleDialog.scrollTop=s.scroll;glossaryListPane.scrollTop=s.listScroll;
        }
        function glossaryHome(){
          clearGlossarySample();glossaryTrail=[];glossaryPage="home";glossaryMode="all";glossaryId=null;glossaryListContext=false;glossarySearch.value="";glossaryCategory.value="all";glossarySort.value="category";
          glossaryRender();titleDialog.scrollTop=0;glossaryFocus(titleFocusTargets.glossary);
        }
        function glossaryBack(){
          if(glossaryTrail.length)glossaryRestore(glossaryTrail.pop());else glossaryHome();
        }
        function glossaryToList(){
          for(var i=glossaryTrail.length-1;i>=0;i--)if(glossaryTrail[i].page==="list"){var s=glossaryTrail[i];glossaryTrail.length=i;glossaryRestore(s);return;}
          glossaryHome();
        }
        function glossaryOpenList(mode,category,focus){
          glossaryPush(focus);clearGlossarySample();glossaryPage="list";glossaryId=null;glossaryMode=mode;glossaryListContext=true;
          glossarySearch.value="";glossaryCategory.value=category;glossarySort.value=mode==="all"?"category":"collection";glossaryRender();titleDialog.scrollTop=0;glossaryListPane.scrollTop=0;glossaryFocus(document.getElementById("glossaryListHeading"));
        }
        function filterGlossary(source){
          if(glossaryPage!=="list"){
            var query=glossarySearch.value,category=glossaryCategory.value,sort=glossarySort.value;
            // ホームからの入力は全分類検索。戻るとホームの初期状態へ復帰する。
            var prior=glossarySnapshot();if(glossaryLastControls){prior.query=glossaryLastControls.query;prior.category=glossaryLastControls.category;prior.sort=glossaryLastControls.sort;}if(glossaryPage==="home"){prior.query="";prior.category="all";prior.sort="category";glossaryMode="all";category="all";}
            glossaryTrail.push(prior);if(glossaryTrail.length>80)glossaryTrail.shift();clearGlossarySample();glossaryPage="list";glossaryId=null;glossaryListContext=true;glossarySearch.value=query;glossaryCategory.value=category;glossarySort.value=sort;
          }
          if(source==="search"&&glossarySearch.value.trim())glossarySort.value="relevance";
          glossaryRender();glossaryListPane.scrollTop=0;return glossaryMatches().length;
        }
        function jumpGlossary(id,focus){
          var entry=glossaryIndex[id];if(!entry||glossaryPage==="detail"&&glossaryId===id)return;
          glossaryPush(focus);glossaryShowDetail(id);
        }
        function glossaryShowDetail(id){
          var entry=glossaryIndex[id];if(!entry)return;
          clearGlossarySample();glossaryListContext=glossaryPage==="list"||glossaryPage==="detail"&&glossaryListContext;glossaryPage="detail";glossaryId=id;
          glossaryRecent=[id].concat(glossaryRecent.filter(function(k){return k!==id;})).slice(0,20);if(glossaryRemember)saveGlossaryPrefs();
          glossaryRender();glossaryFocus(entry.card);if(entry.card.scrollIntoView)entry.card.scrollIntoView({block:"start"});else titleDialog.scrollTop=0;
        }
        function openGlossary(returnFocus,id){
          document.getElementById("glossaryDismiss").setAttribute("aria-label","工房へ戻る");
          document.getElementById("glossaryDismiss").setAttribute("title","工房へ戻る");
          document.getElementById("glossaryClose").textContent="工房に戻る";
          openTitle("glossary",returnFocus);glossaryHome();if(id)glossaryShowDetail(id);
        }
        function drawGlossarySample(id) {
          var mirror = {two:"two",three:"three",four:"four",taper:"taper"}[id];
          if (!mirror) return false;
          var host = document.getElementById("glossary-sample-" + id);
          if (!host) return false;
          clearGlossarySample();
          if (!glossarySampleCanvas) {
            glossarySampleCanvas = document.createElement("canvas");
            glossarySampleCanvas.width = 300; glossarySampleCanvas.height = 240;
            glossarySampleCanvas.setAttribute("role", "img");
            glossarySampleCanvas.setAttribute("aria-label", "工房の描画エンジンによる模様の静止見本");
          }
          var c = glossarySampleCanvas.getContext("2d");
          if (!c) return false;
          // 同じ欠片の組を用いるため、鏡だけの違いを見比べられる。
          // 本体・タイトルプレビュー・タイルキャッシュを必ず元に戻す。
          var keepState = state, keepPieces = pieces, keepR = R, keepTile = tileCanvas;
          try {
            state = Object.assign({}, state, {palette:PALETTES[0], mirror:mirror, segments:12, layerCount:1, viewRot:0, object:"cell", shell:"brass"});
            pieces = [
              {x:.24,y:.035,r:.105,rot:.2,shape:"diamond",color:"#2dd4bf",mat:"glass"},
              {x:.43,y:-.05,r:.12,rot:.6,shape:"petal",color:"#e9c46a",mat:"metal"},
              {x:.62,y:.065,r:.10,rot:1.2,shape:"drop",color:"#38bdf8",mat:"glow"},
              {x:.81,y:-.08,r:.075,rot:.5,shape:"star",color:"#f4f1de",mat:"glass"},
              {x:.55,y:.10,r:.06,rot:0,shape:"circle",color:"#1e6fd9",mat:"glass"}
            ];
            tileCanvas = glossaryTileCanvas;
            c.setTransform(1,0,0,1,0,0);
            c.clearRect(0,0,300,240); c.fillStyle="#17140f"; c.fillRect(0,0,300,240);
            if (mirror === "three" || mirror === "four") renderTiles(c,150,120,150,120);
            else render(c,240,150,120,104);
            host.appendChild(glossarySampleCanvas);
            glossarySampleHost = host;
            host.hidden = false;
            return true;
          } catch (e) {
            console.error("Glossary sample rendering stopped", e);
            return false;
          } finally {
            glossaryTileCanvas = tileCanvas;
            tileCanvas = keepTile; state = keepState; pieces = keepPieces; R = keepR;
          }
        }
        glossarySearch.addEventListener("input",function(){filterGlossary("search");});
        glossaryCategory.addEventListener("change",function(){filterGlossary();});
        glossarySort.addEventListener("change",function(){filterGlossary();});
        document.getElementById("glossaryClearSearch").addEventListener("click",function(){glossarySearch.value="";if(glossaryPage!=="home")filterGlossary();glossaryFocus(glossarySearch);});
        document.getElementById("glossaryOpen").addEventListener("click",function(){openGlossary(this);});
        document.getElementById("titleGlossaryBack").addEventListener("click",glossaryBack);
        document.getElementById("glossaryListBack").addEventListener("click",glossaryToList);
        document.getElementById("glossaryDismiss").addEventListener("click",closeGlossaryView);
        document.getElementById("glossaryClose").addEventListener("click",closeGlossaryView);
        document.getElementById("glossaryTop").addEventListener("click",glossaryHome);
        document.getElementById("glossaryDismiss").setAttribute("aria-label","工房へ戻る");
        document.getElementById("glossaryDismiss").setAttribute("title","工房へ戻る");
        document.querySelectorAll("[data-glossary-category]").forEach(function(b){b.addEventListener("click",function(){glossaryOpenList("all",b.getAttribute("data-glossary-category"),b);});});
        document.querySelectorAll("[data-glossary-mode]").forEach(function(b){b.addEventListener("click",function(){glossaryOpenList(b.getAttribute("data-glossary-mode"),"all",b);});});
        document.getElementById("glossaryFavorite").addEventListener("click",function(){
          if(!glossaryIndex[glossaryId])return;
          if(glossaryFavorites.indexOf(glossaryId)<0)glossaryFavorites.push(glossaryId);else glossaryFavorites=glossaryFavorites.filter(function(id){return id!==glossaryId;});
          saveGlossaryPrefs();glossaryRender();
        });
        document.getElementById("glossaryRemember").addEventListener("change",function(){glossaryRemember=!!this.checked;saveGlossaryPrefs();glossaryHomeCounts();});
        document.getElementById("glossaryClearRecent").addEventListener("click",function(){glossaryRecent=[];saveGlossaryPrefs();glossaryRender();});
        document.querySelectorAll("[data-glossary-open]").forEach(function(b){b.addEventListener("click",function(){openGlossary(b,b.getAttribute("data-glossary-open"));});});
        document.querySelectorAll("[data-glossary-jump]").forEach(function(b){b.addEventListener("click",function(){jumpGlossary(b.getAttribute("data-glossary-jump"),b);});});
        document.querySelectorAll("[data-glossary-example]").forEach(function(b){b.addEventListener("click",function(){if(!drawGlossarySample(b.getAttribute("data-glossary-example")))document.getElementById("glossaryResult").textContent="描画見本を表示できませんでした。用語の説明はそのまま読めます。";});});
        window.addEventListener("resize",function(){if(titleActive&&titlePage==="glossary")glossaryLayout();});
        glossaryHomeCounts();


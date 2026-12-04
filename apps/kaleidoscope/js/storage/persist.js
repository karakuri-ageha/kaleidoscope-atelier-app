"use strict";
        /* ================= 端末内への保存（ハイブリッド・外部通信なし） ================= */
        var STORE_KEY = "mangekyo-koubou:v1";
        var storageBlocked = false, lastStored = null, recoveryRaw = null, saveDirty = true;
        // 24枚×300万文字にレシピ・メタ情報分の余裕を加えた書き出し互換上限。
        var STORE_IMPORT_MAX_BYTES = 96000000;
        var storageStatus = document.getElementById("storageStatus");
        var storageBackup = document.getElementById("storageBackup");
        var storageReload = document.getElementById("storageReload");
        var storageAdapter = { restore: restoreSelectedWorkspace, save: persistSelectedWorkspace, replace: replaceSelectedWorkspace };
        var storageReady = false, storageReplacing = false, storageGeneration = 0, storageSavedGeneration = -1;
        var storagePending = 0, storageJobTail = null, storageQueuedAuto = null, storageLastSavedAt = null;
        var storageBackend = "legacy", storageMigrating = false, storageResumeAvailable = false, storageCanCancelUpdate = false;
        var storageDatabase = null, storageBlobStore = null, storageCoordinator = null, storageWatch = null, storageMeta = null, storageChannel = null;
        var storageRemotePending = false;
        var storageLegacyProbe = null;
        // 旧方式で復旧原本のロールバックまで拒否された場合の、画面を閉じる前の救出用。
        var legacyRecoveryRetained = null;
        function supportsWorkspaceUpdate() { try{return typeof indexedDB!=="undefined"&&typeof crypto!=="undefined"&&!!crypto.subtle&&typeof structuredClone==="function"&&typeof Blob==="function"&&typeof TextEncoder==="function";}catch(e){return false;} }
        function workspaceStorageFrozen() { return !storageReady || storageReplacing || storageMigrating; }
        function syncWorkspaceSaveState() {
          var el = document.getElementById("storageSaveState");
          if (!el) return;
          el.textContent = !storageReady ? "端末保存：準備中" : storageMigrating ? "端末保存：保存方式を更新中" : storageReplacing ? "端末保存：復元中" : storageBlocked ? "端末保存：自動保存を停止中" : storagePending ? "端末保存：保存中" : saveDirty ? "端末保存：未保存の変更があります" : storageLastSavedAt ? "端末保存：直前の保存が完了しました" : "端末保存：準備できました";
          syncStorageControls();
        }
        function markStorageDirty() {
          if (typeof storageGeneration === "number") storageGeneration++;
          saveDirty = true;
          if (typeof storageReady !== "undefined") syncWorkspaceSaveState();
        }
        function cloneStorageSnapshot(src) {
          // 画像文字列は不変なので共有し、操作で変わる配列とレシピだけ複製する。
          return { shelf: JSON.parse(JSON.stringify(src.shelf)), book: src.book.map(function(en) {
            return Object.assign({ name: en.name, img: en.img, date: en.date, meta: en.meta, data: JSON.parse(JSON.stringify(en.data)) }, en.id ? {id:en.id,imageId:en.imageId,width:en.width,height:en.height} : {});
          }), current: JSON.parse(JSON.stringify(src.current)), slot: src.slot };
        }
        function syncStorageControls() {
          var busy=!storageReady||storageMigrating||storageReplacing;
          var upgraded=storageBackend==="indexeddb",protectedMode=storageBackend==="protected";
          document.getElementById("storageBackend").textContent=storageMigrating?"保存方式を更新しています…":protectedMode?"保存方式：保護のため書き込み停止中":upgraded?"保存方式：新しい端末保存":"保存方式：従来の端末保存";
          var upgrade=document.getElementById("storageUpgrade"),resume=document.getElementById("storageResume");
          upgrade.hidden=storageBackend!=="legacy";upgrade.disabled=busy||storageBlocked||!supportsWorkspaceUpdate();
          resume.hidden=!storageResumeAvailable;resume.disabled=busy;
          var cancel=document.getElementById("storageCancelUpdate");cancel.hidden=!storageCanCancelUpdate||!window.navigator||!window.navigator.locks||typeof window.navigator.locks.request!=="function";cancel.disabled=busy;
          document.getElementById("storageRetainedPrevious").hidden=!legacyRecoveryRetained||legacyRecoveryRetained.raw===null;
          document.getElementById("storageMigrationInfo").hidden=upgraded;
          if(!storageMigrating)document.getElementById("storageMigrationInfo").textContent=protectedMode?"書き込みを止めて作品を保護しています。画面内・新方式側・旧方式の作品や原本を個別に控えられます。JSONは画面内にだけ読み込めます。":!supportsWorkspaceUpdate()?"このブラウザでは従来の端末保存を使います。JSONを書き出して別のブラウザへ移せます。":"画像と作品を分けて端末内に保存する方式へ更新できます。更新前の原本は残ります。先にJSONを書き出せます。ほかのタブは閉じてから開始してください。";
          document.getElementById("storageDatabaseTools").hidden=storageBackend==="legacy";
          document.getElementById("storageRepair").disabled=busy||protectedMode||upgraded&&storageBlocked;
          document.getElementById("storageClearPrevious").disabled=busy||protectedMode||upgraded&&storageBlocked;
          document.getElementById("storagePrevious").textContent=upgraded||protectedMode?"全置換前の作品を書き出す":"復旧用原本を書き出す";
          document.getElementById("storageClearPrevious").textContent=upgraded||protectedMode?"全置換前の作品を削除":"復旧用原本を削除";
        }
        function storageFailureMessage(code) {
          if(code==="quota"||code==="marker-write")return "保存領域の容量が足りない可能性があります。今の作品と原本を控えてください。更新前の原本は削除していません。";
          if(code==="snapshot-required"||code==="snapshot-changed")return "更新を始めた時点の作品が必要です。控えたJSONを画面内へ読み込み、更新を再試行してください。保存先は上書きしていません。";
          if(code==="legacy-damaged")return "旧保存の一部を確認できません。原本を控え、正常なバックアップから復旧してから更新してください。";
          if(code==="legacy-changed"||code==="conflict"||code==="marker-changed")return "別のタブまたは保存先の更新を検出しました。自動保存を停止しています。画面内・保存済み・旧方式それぞれの作品を控え、ほかのタブを閉じてください。";
          return "保存先を安全に確認できないため書き込みを停止しています。今の作品と読み出せる原本を控えて再読み込みしてください。改善しない場合は、別のブラウザでJSONから復元できます。";
        }
        function protectSelectedStorage(code) {
          storageBackend="protected";
          var raw=null;try{raw=localStorage.getItem(STORE_KEY);}catch(ignore){}
          blockStorage(raw,storageFailureMessage(code));
        }
        function workspaceCoordinator() {
          if(!storageCoordinator)storageCoordinator=createWorkspaceMigration({onState:function(state){
            if(storageMigrating){var message={waiting:"ほかの保存処理の完了を待っています…",preparing:"更新前の原本を確かめています…",staged:"作品と画像を保存しました。内容を確認しています…",verified:"照合が完了しました。保存先を切り替えています…"}[state];if(message)document.getElementById("storageMigrationInfo").textContent=message;}
          }});
          return storageCoordinator;
        }
        function storageConflict(event) { protectSelectedStorage(event.reason||"conflict"); }
        function storageAnnouncement() {
          if(storageChannel&&storageMeta)try{storageChannel.postMessage({databaseId:storageMeta.databaseId,revision:storageMeta.revision});}catch(ignore){}
        }
        function listenStorageAnnouncements() {
          if(storageChannel||typeof BroadcastChannel!=="function")return;
          try{storageChannel=new BroadcastChannel("mangekyo-koubou:workspace-events:v1");storageChannel.onmessage=function(event){var value=event.data;if(!value||!storageMeta||value.databaseId!==storageMeta.databaseId||value.revision===storageMeta.revision)return;storageRemotePending=true;checkRemoteStorage();};}catch(ignore){}
        }
        function checkRemoteStorage() {
          if(!storageRemotePending||storagePending||storageMigrating||!storageWatch)return;
          storageRemotePending=false;storageWatch.check();
        }
        async function attachIndexedWorkspace(expected,keepCurrent) {
          if(storageWatch){storageWatch.dispose();storageWatch=null;}
          var prior=storageDatabase;storageDatabase=null;if(prior)prior.close();
          var connection=createWorkspaceDatabase({existingOnly:true,onState:function(state){if(storageDatabase===connection&&(state==="versionchange"||state==="closed"))protectSelectedStorage("closed");}});
          storageDatabase=connection;storageBlobStore=createWorkspaceBlobStore(connection);
          var loaded=await storageBlobStore.load();
          if(!loaded||loaded.meta.phase!=="verified"||loaded.meta.databaseId!==expected.meta.databaseId||loaded.meta.migration.id!==expected.meta.migration.id||loaded.meta.revision<expected.meta.revision)throw workspaceMigrationError("identity-mismatch");
          storageBackend="indexeddb";storageMeta=loaded.meta;storageBlocked=false;storageResumeAvailable=false;storageCanCancelUpdate=false;
          applyStore(keepCurrent?Object.assign({},loaded.data,{current:null}):loaded.data);
          saveDirty=false;storageSavedGeneration=storageGeneration;storageLastSavedAt=new Date(loaded.meta.savedAt);
          storageWatch=workspaceCoordinator().watch(loaded.meta,storageConflict);await storageWatch.ready;
          if(storageBlocked)throw workspaceMigrationError("conflict");
          listenStorageAnnouncements();storageAnnouncement();syncWorkspaceSaveState();return true;
        }
        function restoreSelectedWorkspace() {
          var marker;
          try{marker=localStorage.getItem(WORKSPACE_MIGRATION_KEY);}catch(e){protectSelectedStorage("storage-unavailable");return;}
          // 非対応ブラウザの未移行データは従来方式を維持する。移行記録があれば復帰しない。
          if(typeof indexedDB==="undefined"){if(marker!==null)protectSelectedStorage("unsupported");else restoreStore();return;}
          return (async function(){
            var state=await workspaceCoordinator().inspect();
            if(state.mode==="legacy"){storageBackend="legacy";restoreStore();return;}
            if(!supportsWorkspaceUpdate()){protectSelectedStorage("unsupported");return;}
            if(state.mode==="blocked"){protectSelectedStorage(state.reason);return;}
            try{
              if(state.mode==="resume"){storageBackend="protected";storageMigrating=true;storageResumeAvailable=true;syncWorkspaceSaveState();state=await workspaceCoordinator().resume();}
              await attachIndexedWorkspace(state,false);storageMessage("保存済みの作品を新しい端末保存から読み込みました。");
            }catch(e){var pending=await workspaceCoordinator().inspect();storageResumeAvailable=pending.mode==="resume";storageCanCancelUpdate=!!pending.canCancel;protectSelectedStorage(e.code);}
            finally{storageMigrating=false;syncWorkspaceSaveState();}
          })();
        }
        function checkLegacyStorageMode() {
          if(storageBackend!=="legacy"||!storageReady||storageMigrating||typeof indexedDB==="undefined")return Promise.resolve();
          if(storageLegacyProbe)return storageLegacyProbe;
          storageLegacyProbe=workspaceCoordinator().inspect().then(function(state){if(storageBackend==="legacy"&&!storageMigrating&&state.mode!=="legacy"){storageResumeAvailable=state.mode==="resume";storageCanCancelUpdate=!!state.canCancel;protectSelectedStorage(state.reason||"marker-changed");}}).catch(function(){protectSelectedStorage("storage-unavailable");});
          storageLegacyProbe.finally(function(){storageLegacyProbe=null;});return storageLegacyProbe;
        }
        window.addEventListener("focus",checkLegacyStorageMode);
        window.addEventListener("pageshow",checkLegacyStorageMode);
        document.addEventListener("visibilitychange",function(){if(!document.hidden)checkLegacyStorageMode();});
        async function indexedWorkspaceWrite(work) {
          if(storageBlocked||storageBackend!=="indexeddb"||!storageWatch||!storageWatch.beginWrite())return false;
          var committed=false;
          try{
            var result=await work();committed=true;storageMeta=result.meta;storageWatch.endWrite(result.meta);storageAnnouncement();
            if(!storageBlocked)storageMessage("");return result;
          }catch(e){
            try{storageWatch.endWrite();}catch(ignore){}
            if(committed){protectSelectedStorage("view");storageMessage("作品の保存は完了しましたが、状態を更新できませんでした。再読み込みしてください。");return result;}
            if(["conflict","closed","missing","schema","schema-version","integrity","invalid-meta","identity-mismatch","migration-pending"].indexOf(e.code)>=0)protectSelectedStorage(e.code);
            else storageMessage(committed?"保存は完了しましたが画面を更新できません。再読み込みしてください。":"端末への保存に失敗しました。以前の保存は変更していません。今の作品をバックアップしてください。");
            return false;
          }
        }
        function persistSelectedWorkspace(snapshot,generation) {
          if(storageBackend==="legacy")return persist(snapshot,generation);
          if(storageBackend!=="indexeddb")return false;
          return indexedWorkspaceWrite(function(){return storageBlobStore.save(snapshot);}).then(function(result){
            if(!result)return false;
            result.data.book.forEach(function(saved){var current=bookEntries.find(function(en){return en.id===saved.id;}),original=snapshot.book.find(function(en){return en.id===saved.id;});if(current&&original&&current.img===original.img)current.img=saved.img;});return true;
          });
        }
        function replaceSelectedWorkspace(raw,keepCurrent) {
          if(storageBackend==="legacy")return replaceStore(raw,keepCurrent);
          if(storageBackend!=="indexeddb"||storageBlocked){storageMessage("保存先を保護しています。JSONは画面内へ読み込めますが、保存先は変更できません。");return false;}
          return indexedWorkspaceWrite(function(){return storageBlobStore.replaceJSON(raw);}).then(function(result){
            if(!result)return false;
            try{applyStore(keepCurrent?Object.assign({},result.data,{current:null}):result.data);storageMessage("作品を置き換えました。全置換前の作品は1世代分残しています。");}
            catch(e){protectSelectedStorage("view");storageMessage("作品の保存は完了しましたが、画面へ反映できませんでした。自動保存を停止しています。再読み込みしてください。");}
            return true;
          });
        }
        async function updateWorkspaceStorage(resume) {
          if(!storageReady||storageMigrating||storageReplacing||capturePending)return false;
          if(!supportsWorkspaceUpdate()){storageMessage("このブラウザでは保存方式を更新できません。JSONを控えて対応するブラウザへ移せます。");return false;}
          if(!resume&&(storageBackend!=="legacy"||storageBlocked))return false;
          if(!window.confirm(resume?"中断した更新を再試行します。更新開始時の作品と原本を確認します。ほかのタブを閉じてから続けてください。":"今の画面内の棚・図鑑・現在の筒を新しい端末保存へ移します。更新前の原本は残します。先にJSONを控える場合はキャンセルしてください。ほかのタブを閉じてから更新しますか？"))return false;
          var layout=document.getElementById("workshopLayout"),wasInert=layout.inert,wasBlocked=storageBlocked;
          storageMigrating=true;layout.inert=true;bookEpoch++;syncWorkspaceSaveState();
          try{
            if(storageJobTail)await storageJobTail;
            if(storageBackend!=="legacy"&&!resume)throw workspaceMigrationError("conflict");
            if(!resume&&(storageBlocked||localStorage.getItem(STORE_KEY)!==lastStored))throw workspaceMigrationError("legacy-changed");
            var copy=cloneStorageSnapshot(storeSnapshot()),coordinator=workspaceCoordinator();
            var result=resume?await coordinator.resume(copy):await coordinator.migrate(copy);
            await attachIndexedWorkspace(result,true);storageMessage("保存方式を更新しました。更新前の原本は保持しています。");return true;
          }catch(e){
            var state=await workspaceCoordinator().inspect();storageResumeAvailable=state.mode==="resume";storageCanCancelUpdate=!!state.canCancel;
            if(state.mode==="legacy"){storageBackend="legacy";storageBlocked=wasBlocked||storageBlocked||e.code==="legacy-changed";if(storageBlocked)blockStorage(localStorage.getItem(STORE_KEY),storageFailureMessage(e.code));else storageMessage(storageFailureMessage(e.code));}
            else protectSelectedStorage(e.code);
            return false;
          }finally{storageMigrating=false;layout.inert=wasInert||!!titleActive;syncWorkspaceSaveState();checkRemoteStorage();}
        }
        async function cancelWorkspaceUpdate() {
          if(!storageReady||storageMigrating||storageReplacing||!storageCanCancelUpdate)return;
          if(!window.confirm("DBに作品を保存する前の更新を取りやめ、従来方式の保存済み作品を読み直します。画面内の未保存作品は先に書き出してください。取りやめますか？"))return;
          var layout=document.getElementById("workshopLayout"),wasInert=layout.inert;storageMigrating=true;layout.inert=true;bookEpoch++;syncWorkspaceSaveState();
          try{if(storageJobTail)await storageJobTail;await workspaceCoordinator().cancelBeforeStage();storageBackend="legacy";storageBlocked=false;storageResumeAvailable=false;storageCanCancelUpdate=false;restoreStore();storageSavedGeneration=storageGeneration;saveDirty=false;storageMessage("仮保存前の更新を取りやめました。従来方式の原本は残っています。");}
          catch(e){var state=await workspaceCoordinator().inspect();storageResumeAvailable=state.mode==="resume";storageCanCancelUpdate=!!state.canCancel;protectSelectedStorage(e.code);}
          finally{storageMigrating=false;layout.inert=wasInert||!!titleActive;syncWorkspaceSaveState();}
        }
        async function readDatabaseBackup(action) {
          var db=createWorkspaceDatabase({existingOnly:true});
          try{
            if(action==="current"){var store=createWorkspaceBlobStore(db),saved=await store.load();if(!saved)throw Error("missing");downloadStore(await store.exportJSON(saved.data),"mangekyo-saved.json");}
            else if(action==="previous"){var previous=await createWorkspaceBlobStore(db).previous();if(previous)downloadStore(JSON.stringify(await legacyWorkspaceSnapshot(previous)),"mangekyo-previous.json");else storageMessage("全置換前の作品はありません。");}
            else{var row=await db.readRecovery(action);if(row&&row.kind==="legacy-json")downloadStore(row.data,action==="legacy-current"?"mangekyo-before-update.json":"mangekyo-before-update-recovery.json");else storageMessage("該当する更新前の原本はありません。");}
          }catch(e){storageMessage("その保存データを読み出せません。今の作品や旧方式の原本を控えてください。");}finally{db.close();}
        }
        function initializeWorkspaceStorage() {
          storageReady = false; syncWorkspaceSaveState();
          function done(ok) { if (ok === false) { failed(); return; } storageReady = true; syncWorkspaceSaveState(); }
          function failed() {
            var raw = recoveryRaw || lastStored;
            if (raw == null) try { raw = localStorage.getItem(STORE_KEY); } catch (e) {}
            blockStorage(raw, "保存済み作品を復元できませんでした。自動保存を停止しています。原本を控えて再読み込みしてください。");
            done();
          }
          try {
            var result = storageAdapter.restore();
            if (result && typeof result.then === "function") return Promise.resolve(result).then(done, failed);
            done();
          } catch (e) { failed(); }
        }
        function submitWorkspaceStorage(job) {
          storagePending++; syncWorkspaceSaveState();
          function finish(ok) {
            if (job.done) return ok === true;
            job.done = true; storagePending--;
            if (ok === true && job.kind !== "maintenance") {
              storageLastSavedAt = new Date(); storageSavedGeneration = job.kind === "replace" ? storageGeneration : job.generation;
              // 全置換中は編集・物理・ショー・自動光源を止め、反映による世代変更を含めて保存済みにする。
              if (job.kind === "replace") saveDirty = false;
              else saveDirty = storageGeneration !== job.generation;
            } else if(ok !== true && job.kind !== "maintenance") saveDirty = true;
            if (job.kind === "replace") {
              storageReplacing = false;
              document.getElementById("workshopLayout").inert = job.wasInert || !!titleActive;
              frameDirty = true;
            }
            syncWorkspaceSaveState(); checkRemoteStorage(); return ok === true;
          }
          function failed() {
            storageMessage("端末への保存処理に失敗しました。画面内の作品をバックアップしてください。");
            return finish(false);
          }
          function execute() {
            job.running = true;
            if (storageQueuedAuto === job) storageQueuedAuto = null;
            if (!storageReady || (storageBlocked && job.kind !== "replace")) return finish(false);
            try {
              var result = job.kind === "maintenance" ? job.run() : job.kind === "replace" ? job.raw && typeof job.raw.then === "function" ? job.raw.then(function(raw) { return storageAdapter.replace(raw,job.keepCurrent); }) : storageAdapter.replace(job.raw, job.keepCurrent) : storageAdapter.save(job.snapshot, job.generation);
              if (result && typeof result.then === "function") return Promise.resolve(result).then(finish, failed);
              return finish(result);
            } catch (e) { return failed(); }
          }
          // 同期アダプターは即時に完了する。実行中のPromiseがある場合だけ順に待つ。
          var result = storageJobTail ? storageJobTail.then(execute, execute) : execute();
          var promise = Promise.resolve(result);
          if (result && typeof result.then === "function") {
            storageJobTail = promise;
            promise.then(function() { if (storageJobTail === promise) storageJobTail = null; });
          }
          job.promise = promise; return promise;
        }
        function saveWorkspace(reason) {
          if (!storageReady || storageReplacing || storageMigrating || storageBlocked) return Promise.resolve(false);
          var snapshot;
          try { snapshot = cloneStorageSnapshot(storeSnapshot()); }
          catch (e) { storageMessage("作品の保存データを作成できませんでした。バックアップを控えてください。"); return Promise.resolve(false); }
          if (reason === "auto" && storageQueuedAuto && !storageQueuedAuto.running) {
            storageQueuedAuto.snapshot = snapshot; storageQueuedAuto.generation = storageGeneration;
            return storageQueuedAuto.promise;
          }
          // 明示保存をまたいで古い自動保存を更新すると、保存順が逆転してしまう。
          if (reason !== "auto") storageQueuedAuto = null;
          var job = { kind: "save", snapshot: snapshot, generation: storageGeneration };
          if (reason === "auto") storageQueuedAuto = job;
          return submitWorkspaceStorage(job);
        }
        function replaceWorkspace(raw, keepCurrent) {
          if (!storageReady || storageReplacing || storageMigrating) return Promise.resolve(false);
          var layout = document.getElementById("workshopLayout");
          var job = { kind: "replace", raw: raw, keepCurrent: keepCurrent, generation: storageGeneration, wasInert: layout.inert };
          storageReplacing = true; bookEpoch++; layout.inert = true; syncWorkspaceSaveState();
          return submitWorkspaceStorage(job);
        }
        function storageMessage(msg) { if (storageStatus.textContent !== msg) storageStatus.textContent = msg; }
        function blockStorage(raw, msg) {
          storageBlocked = true; recoveryRaw = raw;
          document.getElementById("storageRecoveryTools").setAttribute("open", "");
          storageBackup.hidden = !raw;
          storageReload.hidden = false;
          storageMessage(msg);
          syncWorkspaceSaveState();
        }
        function downloadStore(raw, filename) {
          var url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
          var a = document.createElement("a");
          a.href = url; a.download = filename;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        }
        function storeSnapshot() {
          return { shelf: shelf, book: bookEntries.map(function (en) {
            return Object.assign({ name: en.name, img: en.img, date: en.date, meta: en.meta, data: en.data }, en.id ? {id:en.id,imageId:en.imageId,width:en.width,height:en.height} : {});
          }), current: makeRecipeData(true), slot: curSlot };
        }
        // 図鑑画像の大きな文字列は、内容が変わった時だけJSON化する。
        var storeBookCache=null;
        function serializeStoreSnapshot(snapshot){
          var legacy = legacyWorkspaceSnapshot(snapshot);
          if (legacy && typeof legacy.then === "function") return legacy.then(serializeStoreSnapshot);
          snapshot = legacy;
          var signature=JSON.stringify(snapshot.book.map(function(en){return [en.name,en.date,en.meta,en.data];})),images=snapshot.book.map(function(en){return en.img;});
          if(!storeBookCache||storeBookCache.signature!==signature||images.length!==storeBookCache.images.length||images.some(function(img,i){return img!==storeBookCache.images[i];})){
            storeBookCache={signature:signature,images:images,json:JSON.stringify(snapshot.book)};
          }
          return '{"shelf":'+JSON.stringify(snapshot.shelf)+',"book":'+storeBookCache.json+',"current":'+JSON.stringify(snapshot.current)+',"slot":'+JSON.stringify(snapshot.slot)+'}';
        }
        storageBackup.addEventListener("click", function () {
          if (recoveryRaw) downloadStore(recoveryRaw, "mangekyo-recovery.json");
        });
        function exportWorkspaceSnapshot(filename, repair) {
          var snapshot;
          try { snapshot = cloneStorageSnapshot(storeSnapshot()); }
          catch(e) { storageMessage("バックアップを作成できませんでした。"); return; }
          function ready(raw) { downloadStore(raw,filename); }
          try {
            var raw = serializeStoreSnapshot(snapshot);
            if (repair) return replaceWorkspace(raw,true);
            if (raw && typeof raw.then === "function") return raw.then(ready).catch(function() { storageMessage("画像を含むバックアップを作成できませんでした。作品は画面内に保持しています。"); });
            return ready(raw);
          } catch(e) { storageMessage("バックアップを作成できませんでした。作品は画面内に保持しています。"); }
        }
        document.getElementById("storageExport").addEventListener("click", function () { exportWorkspaceSnapshot("mangekyo-workshop.json", false); });
        storageReload.addEventListener("click", function () {
          var warning=legacyRecoveryRetained&&legacyRecoveryRetained.raw!==null?"画面内の未保存の変更と、退避した旧方式の復旧原本は失われます。専用ボタンで原本を先に書き出してください。":"画面内の未保存の変更は失われます。必要なら先にバックアップを書き出してください。";
          if (window.confirm(warning+"保存済みデータを再読み込みしますか？")) window.location.reload();
        });
        function withStoreLock(fn) {
          // HTTPS の Web Locks で、新版を開いたタブ同士の照合と書き込みを直列化する。
          if (window.navigator && window.navigator.locks && typeof window.navigator.locks.request === "function") {
            return window.navigator.locks.request(STORE_KEY, fn).catch(function () {
              storageMessage("保存の排他制御に失敗しました。バックアップを控えてください。"); return false;
            });
          }
          // Web Locks 非対応環境では直前の比較で競合を検出する（原子的ではない）。
          return fn();
        }
        function persist(snapshot, generation) {
          if (storageBlocked) return false;
          // ロック待ちの間に画面が変わっても、依頼した時点の作品を保存する。
          snapshot = snapshot || cloneStorageSnapshot(storeSnapshot());
          if (generation == null) generation = storageGeneration;
          function writeLegacy(data) { return withStoreLock(function () {
            if (storageBlocked || storageBackend !== "legacy") return false;
            try{if(localStorage.getItem(WORKSPACE_MIGRATION_KEY)!==null){protectSelectedStorage("marker-changed");return false;}}catch(e){protectSelectedStorage("storage-unavailable");return false;}
            try {
              var disk = localStorage.getItem(STORE_KEY);
              if (disk !== lastStored) {
                blockStorage(disk, "別のタブで保存内容が変更されました。上書きを防ぐため自動保存を停止しました。今の作品を書き出してから再読み込みしてください。");
                return false;
              }
              validateRecipeData(snapshot.current);
              if (data !== lastStored) { localStorage.setItem(STORE_KEY, data); lastStored = data; }
              if (generation === storageGeneration) saveDirty = false;
              storageMessage("");
              return true;
            } catch (e) {
              storageMessage("端末への保存に失敗しました。以前の保存は上書きしていません。今の作品をバックアップしてください。");
              return false;
            }
          }); }
          try { var raw = serializeStoreSnapshot(snapshot); return raw && typeof raw.then === "function" ? raw.then(writeLegacy, function() { storageMessage("画像を保存用に変換できませんでした。バックアップを控えてください。"); return false; }) : writeLegacy(raw); }
          catch(e) { storageMessage("保存データを作成できませんでした。"); return false; }
        }
        window.addEventListener("storage", function (e) {
          if (storageBackend !== "legacy") return;
          if (e.key !== STORE_KEY && e.key !== WORKSPACE_MIGRATION_KEY && e.key !== null) return;
          if(e.key===WORKSPACE_MIGRATION_KEY&&e.newValue!==null){protectSelectedStorage("marker-changed");return;}
          try { if(localStorage.getItem(WORKSPACE_MIGRATION_KEY)!==null){protectSelectedStorage("marker-changed");return;} } catch(err) {protectSelectedStorage("storage-unavailable");return;}
          // 遅れて届いたイベントで誤停止しないよう実際の現在値を読む。
          try {
            var disk = localStorage.getItem(STORE_KEY);
            if (disk !== lastStored) blockStorage(disk, "別のタブで保存内容が変更されました。上書きを防ぐため自動保存を停止しました。今の作品を書き出してから再読み込みしてください。");
          } catch (err) { storageMessage("端末の保存状態を確認できません。"); }
        });
        function completeStore(src) {
          return Array.isArray(src.shelf) && src.shelf.length === 6 && Array.isArray(src.book) && src.current != null && Number.isInteger(src.slot) && src.slot >= 0 && src.slot < 6;
        }
        function parseStore(raw, requireComplete) {
          var src = JSON.parse(raw);
          if (!src || typeof src !== "object" || Array.isArray(src)) throw new Error("store");
          if (!("shelf" in src) && !("book" in src) && !("current" in src)) throw new Error("store format");
          if (requireComplete && !completeStore(src)) throw new Error("incomplete backup");
          var damaged = !completeStore(src), result = { shelf: [null, null, null, null, null, null], book: [], current: null, slot: 0 };
          function safeRecipe(data) { try { return validateRecipeData(data); } catch (e) { damaged = true; return null; } }
          if (Array.isArray(src.shelf)) {
            for (var i = 0; i < 6; i++) result.shelf[i] = src.shelf[i] == null ? null : safeRecipe(src.shelf[i]);
            if (src.shelf.length > 6) damaged = true;
          } else if (src.shelf != null) damaged = true;
          if (Array.isArray(src.book)) {
            if (src.book.length > 24) damaged = true;
            src.book.slice(0, 24).forEach(function (en) {
              if (!en || typeof en.name !== "string" || !validBookImage(en.img)) { damaged = true; return; }
              var data = safeRecipe(en.data);
              if (!data) return;
              result.book.push({ name: en.name.slice(0, 120), img: en.img, date: typeof en.date === "string" ? en.date.slice(0, 120) : "", meta: typeof en.meta === "string" ? en.meta.slice(0, 500) : "", data: data });
            });
          } else if (src.book != null) damaged = true;
          if (src.current != null) result.current = safeRecipe(src.current);
          if (Number.isInteger(src.slot) && src.slot >= 0 && src.slot < 6) result.slot = src.slot;
          return { data: result, damaged: damaged };
        }
        function applyStore(data) {
          bookEpoch++; clearBookFigures();
          shelf = data.shelf;
          curSlot = data.slot;
          bookEntries = data.book.map(function (en) {
            return Object.assign({}, en, { code: codeFromData(en.data), appraisal: appraiseData(en.data) });
          });
          while (shotsEl.firstChild) shotsEl.removeChild(shotsEl.firstChild);
          shotsEmpty.style.display = bookEntries.length ? "none" : "";
          for (var bi = bookEntries.length - 1; bi >= 0; bi--) addBookFigure(bookEntries[bi]); syncCaptureCount();
          if (data.current) applyRecipeData(data.current);
          syncShelfUI();
        }
        function restoreStore() {
          var raw;
          try { raw = localStorage.getItem(STORE_KEY); }
          catch (e) { storageBlocked = true; storageMessage("端末の保存機能を利用できません。"); return; }
          lastStored = raw;
          if (!raw) return;
          try {
            var parsed = parseStore(raw);
            applyStore(parsed.data);
            if (parsed.damaged) blockStorage(raw, "一部の保存データを読み込めませんでした。元データ保護のため保存を停止しました。原本を控え、正常なバックアップを読み込むか、保存先を復旧してください。");
          } catch (e) { blockStorage(raw, "以前の保存データを読み込めません。元データを保護するため自動保存を停止しました。"); }
        }
        function replaceStore(raw, keepCurrent) {
          if(storageBackend!=="legacy")return false;
          try{if(localStorage.getItem(WORKSPACE_MIGRATION_KEY)!==null){protectSelectedStorage("marker-changed");return false;}}catch(e){protectSelectedStorage("storage-unavailable");return false;}
          var parsed;
          try { parsed = parseStore(raw, true); if (parsed.damaged) throw new Error("damaged"); }
          catch (e) { storageMessage("バックアップの形式または内容が不正です。保存内容は変更していません。"); return false; }
          return withStoreLock(function () {
            var committed=false,clean,disk,oldRecovery,recoveryStaged=false;
            try {
              if(storageBackend!=="legacy"||localStorage.getItem(WORKSPACE_MIGRATION_KEY)!==null){protectSelectedStorage("marker-changed");return false;}
              disk = localStorage.getItem(STORE_KEY);
              oldRecovery = localStorage.getItem(STORE_KEY + ":recovery");
              clean = JSON.stringify(parsed.data);
              // 原本の読取・JSON生成を済ませてから退避する。本体の失敗時は復旧世代も戻す。
              if (disk !== null && oldRecovery !== disk) { localStorage.setItem(STORE_KEY + ":recovery", disk); recoveryStaged=true; }
              localStorage.setItem(STORE_KEY, clean); committed=true;
              legacyRecoveryRetained = null;
              lastStored = clean;
              recoveryRaw = disk;
              storageBlocked = false;
              storageBackup.hidden = !disk; storageReload.hidden = true;
              if (!keepCurrent) applyStore(parsed.data);
              poke();
              saveDirty = false;
              storageMessage(disk === null ? "保存先を更新しました。" : "保存先を更新しました。以前の保存は復旧用バックアップに残しています。");
              return true;
            } catch (e) {
              if (committed) { blockStorage(clean,"作品の保存は完了しましたが、画面へ反映できませんでした。自動保存を停止しています。再読み込みしてください。"); return true; }
              if (recoveryStaged) {
                try {
                  // 排他制御を守らない古いタブが変更した値を、ロールバックで上書きしない。
                  if (storageBackend!=="legacy" || localStorage.getItem(WORKSPACE_MIGRATION_KEY)!==null || localStorage.getItem(STORE_KEY)!==disk || localStorage.getItem(STORE_KEY+":recovery")!==disk) throw Error("recovery changed");
                  if (oldRecovery===null) localStorage.removeItem(STORE_KEY+":recovery");
                  else localStorage.setItem(STORE_KEY+":recovery",oldRecovery);
                  if (localStorage.getItem(STORE_KEY+":recovery")!==oldRecovery) throw Error("recovery rollback failed");
                } catch (rollbackError) {
                  if (!legacyRecoveryRetained) legacyRecoveryRetained={raw:oldRecovery};
                  var surviving=disk;try{surviving=localStorage.getItem(STORE_KEY);}catch(ignore){}
                  blockStorage(surviving,"保存先の更新に失敗し、復旧用原本も元に戻せませんでした。自動保存を停止しています。"+(legacyRecoveryRetained.raw!==null?"「退避した旧方式の復旧原本を書き出す」で原本を控えてください。この退避は画面内だけなので、閉じる・再読み込みの前に書き出してください。":"今の作品と読み出せる原本を控えてください。"));
                  return false;
                }
              }
              if (legacyRecoveryRetained) { blockStorage(disk,"保存先を更新できませんでした。退避した旧方式の復旧原本は画面内に保持しています。閉じる・再読み込みの前に書き出してください。"); return false; }
              storageMessage("保存先を更新できませんでした。バックアップを控えてください。");
              return false;
            }
          });
        }
        document.getElementById("storageRepair").addEventListener("click", function () {
          if (window.confirm("今の画面内の作品で保存先を置き換えます。別タブの作品や未読込の作品は反映されません。先に双方のバックアップを控えてください。続けますか？")) exportWorkspaceSnapshot(null, true);
        });
        document.getElementById("storageUpgrade").addEventListener("click",function(){updateWorkspaceStorage(false);});
        document.getElementById("storageResume").addEventListener("click",function(){updateWorkspaceStorage(true);});
        document.getElementById("storageCancelUpdate").addEventListener("click",cancelWorkspaceUpdate);
        document.getElementById("storageSavedExport").addEventListener("click",function(){readDatabaseBackup("current");});
        document.getElementById("storageLegacyCurrent").addEventListener("click",function(){readDatabaseBackup("legacy-current");});
        document.getElementById("storageLegacyRecovery").addEventListener("click",function(){readDatabaseBackup("legacy-recovery");});
        document.getElementById("storageRetainedPrevious").addEventListener("click",function(){if(legacyRecoveryRetained&&legacyRecoveryRetained.raw!==null)downloadStore(legacyRecoveryRetained.raw,"mangekyo-retained-recovery.json");});
        document.getElementById("storagePrevious").addEventListener("click", function () {
          if(storageBackend!=="legacy"){readDatabaseBackup("previous");return;}
          try { var raw = localStorage.getItem(STORE_KEY + ":recovery"); if (raw) downloadStore(raw, "mangekyo-previous.json"); else storageMessage("復旧用バックアップはありません。"); }
          catch (e) { storageMessage("復旧用バックアップを読み込めません。"); }
        });
        document.getElementById("storageClearPrevious").addEventListener("click", function () {
          if(storageMigrating||storageReplacing||!storageReady)return;
          if(storageBackend!=="legacy"){
            if(storageBackend!=="indexeddb"||storageBlocked||!window.confirm("全置換前の作品1世代を削除します。更新前の原本と現在の作品は残ります。必要なら先に書き出してください。削除しますか？"))return;
            submitWorkspaceStorage({kind:"maintenance",generation:storageGeneration,run:function(){return indexedWorkspaceWrite(function(){return storageBlobStore.clearPrevious();}).then(function(result){if(result)storageMessage("全置換前の作品を削除しました。現在の作品と更新前の原本は残っています。");return !!result;});}});return;
          }
          if (!window.confirm("復旧用原本を削除します。必要なら先に書き出してください。削除しますか？")) return;
          withStoreLock(function () {
            try { if(storageBackend!=="legacy"||localStorage.getItem(WORKSPACE_MIGRATION_KEY)!==null){protectSelectedStorage("marker-changed");return false;}localStorage.removeItem(STORE_KEY + ":recovery"); storageMessage("復旧用原本を削除しました。現在の作品は残っています。"); return true; }
            catch (e) { storageMessage("復旧用原本を削除できませんでした。"); return false; }
          });
        });
        var storageImport = document.getElementById("storageImport");
        storageImport.addEventListener("change", async function () {
          var file = storageImport.files && storageImport.files[0];
          if (!file || storageImport.disabled || storageMigrating || storageReplacing || !storageReady) return;
          storageImport.disabled = true;
          try {
            if (file.size > STORE_IMPORT_MAX_BYTES) throw new Error("size");
            var raw = await file.text();
            var parsed = parseStore(raw, true);
            if (parsed.damaged) throw new Error("damaged");
            for(var i=0;i<parsed.data.book.length;i++)await decodeBookImage(parsed.data.book[i].img);
            if(storageBackend==="protected"||(storageBackend==="indexeddb"&&storageBlocked)){
              if(window.confirm("保存先を保護しています。バックアップを画面内にだけ読み込みます。今の画面の未保存作品は置き換わりますが、保存先は上書きしません。続けますか？")){applyStore(parsed.data);storageMessage("バックアップを画面内に読み込みました。保存先は変更していません。今の作品を書き出せます。更新を再試行する場合は開始時点の作品を戻してください。");}
            }else if (window.confirm("バックアップから棚・図鑑・現在の筒を復元します。今の画面の未保存作品は置き換わります。先に書き出す場合はキャンセルしてください。続けますか？")) await replaceWorkspace(raw, false);
          } catch (e) { storageMessage("バックアップを読み込めませんでした。保存内容は変更していません。"); }
          finally { storageImport.value = ""; storageImport.disabled = false; }
        });


"use strict";
        /* 保存方式の移行。呼び出し元が編集を休止して明示開始する。 */
        var WORKSPACE_MIGRATION_KEY = "mangekyo-koubou:storage-migration:v1";
        function workspaceMigrationError(code,cause) { var e=new Error("Workspace migration: "+code);e.name="WorkspaceMigrationError";e.code=code;if(cause)e.cause=cause;return e; }
        function canonicalWorkspaceValue(value) {
          if(Array.isArray(value))return value.map(canonicalWorkspaceValue);
          if(value&&typeof value==="object"){var out=Object.create(null);Object.keys(value).sort().forEach(function(key){out[key]=canonicalWorkspaceValue(value[key]);});return out;}
          return value;
        }
        async function workspaceMigrationDigest(bytes,provider) {
          provider=provider===undefined?(typeof crypto!=="undefined"?crypto:null):provider;
          if(!provider||!provider.subtle||typeof provider.subtle.digest!=="function")throw workspaceMigrationError("digest-unavailable");
          return Array.from(new Uint8Array(await provider.subtle.digest("SHA-256",bytes))).map(function(n){return n.toString(16).padStart(2,"0");}).join("");
        }
        function workspaceMigrationTextDigest(text,provider) { return workspaceMigrationDigest(new TextEncoder().encode(text===null?"N":"S"+JSON.stringify(text)),provider); }
        async function workspaceMigrationFingerprint(data,provider) {
          var book=[];
          // IDを除く論理内容。画像は順にハッシュ化し、一括デコード／巨大な画像JSONを作らない。
          for(var i=0;i<data.book.length;i++){
            var en=data.book[i];book.push({name:en.name,date:en.date,meta:en.meta,data:en.data,image:{mime:en.img.type,size:en.img.size,width:en.width,height:en.height,digest:await workspaceMigrationDigest(await readBookBlob(en.img),provider)}});
          }
          return workspaceMigrationTextDigest(JSON.stringify(canonicalWorkspaceValue({version:1,current:data.current,shelf:data.shelf,slot:data.slot,book:book})),provider);
        }
        function createWorkspaceMigration(options) {
          options=options||{};
          var legacyKey=options.legacyKey===undefined?"mangekyo-koubou:v1":options.legacyKey,markerKey=options.markerKey===undefined?WORKSPACE_MIGRATION_KEY:options.markerKey,name=options.name===undefined?WORKSPACE_DB_NAME:options.name;
          if([legacyKey,markerKey,name].some(function(value){return typeof value!=="string"||!value.length||value.length>200;})||markerKey===legacyKey||markerKey===legacyKey+":recovery")throw workspaceMigrationError("invalid-configuration");
          var tail=Promise.resolve(),disposed=false,watchers=[];
          function fail(code,cause){throw workspaceMigrationError(code,cause);}
          function active(settings){if(disposed)fail("closed");if(settings&&settings.signal&&settings.signal.aborted)fail("aborted");}
          function notify(state,detail){try{if(typeof options.onState==="function")options.onState(state,detail);}catch(ignore){}}
          function storage(){try{var value=Object.prototype.hasOwnProperty.call(options,"storage")?options.storage:localStorage;if(!value)fail("storage-unavailable");return value;}catch(e){fail("storage-unavailable",e);}}
          function get(key){try{return storage().getItem(key);}catch(e){fail("storage-unavailable",e);}}
          function originals(){return {current:get(legacyKey),recovery:get(legacyKey+":recovery")};}
          function sameOriginals(expected){var now=originals();if(now.current!==expected.current||now.recovery!==expected.recovery)fail("legacy-changed");}
          function marker(raw){
            if(raw===null)return null;
            try{if(raw.length>4096)fail("marker-invalid");var value=JSON.parse(raw);
              if(!value||value.version!==1||value.phase!=="preparing"&&value.phase!=="indexeddb"||value.databaseId!==null&&(typeof value.databaseId!=="string"||!value.databaseId.length||value.databaseId.length>120)||value.phase==="indexeddb"&&!value.databaseId)fail("marker-invalid");
              return {version:1,phase:value.phase,databaseId:value.databaseId,migration:workspaceMigrationRecord(value.migration)};
            }catch(e){fail("marker-invalid",e);}
          }
          function makeMarker(record,id,phase){return {version:1,phase:phase,databaseId:id,migration:record};}
          function sameMarker(expected){if(get(markerKey)!==expected)fail("marker-changed");}
          function putMarker(value,expected,old){
            sameOriginals(old);sameMarker(expected);var raw=JSON.stringify(value);
            try{storage().setItem(markerKey,raw);}catch(e){fail("marker-write",e);}
            sameMarker(raw);sameOriginals(old);return raw;
          }
          async function hashedOriginals(old){
            if((old.current!==null&&new Blob([old.current]).size>STORE_IMPORT_MAX_BYTES)||(old.recovery!==null&&new Blob([old.recovery]).size>STORE_IMPORT_MAX_BYTES))fail("legacy-size");
            var sourceDigest=await workspaceMigrationTextDigest(old.current,options.crypto),recoveryDigest=await workspaceMigrationTextDigest(old.recovery,options.crypto);
            sameOriginals(old);return {sourceDigest:sourceDigest,recoveryDigest:recoveryDigest};
          }
          async function checkOriginals(record){var old=originals(),hashes=await hashedOriginals(old);if(record.sourcePresent!==(old.current!==null)||record.recoveryPresent!==(old.recovery!==null)||record.sourceDigest!==hashes.sourceDigest||record.recoveryDigest!==hashes.recoveryDigest)fail("legacy-changed");return old;}
          async function sourceData(old){
            if(old.current===null)return null;
            try{
              var parsed=parseStore(old.current,true),raw=JSON.parse(old.current);
              if(parsed.damaged||Object.keys(raw).some(function(key){return ["current","shelf","book","slot"].indexOf(key)<0;}))fail("legacy-damaged");
              raw.book.forEach(function(en){if(Object.keys(en).some(function(key){return ["name","img","date","meta","data"].indexOf(key)<0;})||en.name.length>120||en.date!==undefined&&(typeof en.date!=="string"||en.date.length>120)||en.meta!==undefined&&(typeof en.meta!=="string"||en.meta.length>500))fail("legacy-damaged");});
              return await prepareBlobWorkspace(parsed.data);
            }catch(e){fail("legacy-damaged",e);}
          }
          function database(existingOnly){
            var settings={name:name,existingOnly:existingOnly,onState:function(state,detail){notify("database:"+state,detail);}};
            if(Object.prototype.hasOwnProperty.call(options,"indexedDB"))settings.indexedDB=options.indexedDB;
            return createWorkspaceDatabase(settings);
          }
          async function probe(){var db=database(true);try{return {db:db,saved:await db.readSnapshot({includeImages:true,includeRecovery:true})};}catch(e){db.close();if(e.code==="missing")return {db:null,saved:null};throw e;}}
          function matchMarker(control,saved){
            if(!saved.meta.migration)fail("unknown-database");var record=workspaceMigrationRecord(saved.meta.migration);
            if(control&&(control.databaseId!==null&&control.databaseId!==saved.meta.databaseId||JSON.stringify(control.migration)!==JSON.stringify(record)))fail("identity-mismatch");
            if(control&&control.phase==="indexeddb"&&saved.meta.phase!=="verified")fail("migration-state");
            return record;
          }
          async function checkSaved(saved){
            var record=workspaceMigrationRecord(saved.meta.migration),rows=new Map(saved.recovery.map(function(row){return [row.id,row];}));
            async function originalRow(id,present,digest){var row=rows.get(id);if(present?(!row||row.kind!=="legacy-json"):!!row)fail("original-mismatch");if(await workspaceMigrationTextDigest(row?row.data:null,options.crypto)!==digest)fail("original-mismatch");}
            await originalRow("legacy-current",record.sourcePresent,record.sourceDigest);await originalRow("legacy-recovery",record.recoveryPresent,record.recoveryDigest);
            var data=await decodeWorkspaceDatabaseSnapshot(saved);
            if(saved.meta.phase==="staged"||saved.meta.revision===saved.meta.verifiedRevision){if(await workspaceMigrationFingerprint(data,options.crypto)!==record.contentDigest)fail("content-mismatch");}
            return data;
          }
          async function unchanged(db,saved,raw,old){
            sameOriginals(old);sameMarker(raw);var now=await db.readSnapshot();
            if(!now||now.meta.databaseId!==saved.meta.databaseId||now.meta.revision!==saved.meta.revision||JSON.stringify(now.meta.migration)!==JSON.stringify(saved.meta.migration)||now.meta.phase!==saved.meta.phase)fail("conflict");
            sameOriginals(old);sameMarker(raw);
          }
          async function checkpoint(point,settings){active(settings);notify(point);if(typeof options.checkpoint==="function")await options.checkpoint(point);active(settings);}
          function batch(data,old){return {workspace:{current:data.current,slot:data.slot},shelf:data.shelf.map(function(value,i){return {slot:i,data:value};}),bookPut:data.book.map(function(en,i){return {id:en.id,imageId:en.imageId,order:i,name:en.name,date:en.date,meta:en.meta,data:en.data};}),imagePut:data.book.map(function(en){return {id:en.imageId,blob:en.img,width:en.width,height:en.height};}),recoveryPut:[{id:"legacy-current",kind:"legacy-json",data:old.current},{id:"legacy-recovery",kind:"legacy-json",data:old.recovery}].filter(function(row){return row.data!==null;})};}
          function locked(work,settings){
            var locks=Object.prototype.hasOwnProperty.call(options,"locks")?options.locks:typeof navigator!=="undefined"?navigator.locks:null;
            if(!locks||typeof locks.request!=="function")return work();
            notify("waiting");
            var pending=settings&&settings.signal?locks.request(legacyKey,{signal:settings.signal},work):locks.request(legacyKey,work);
            return Promise.resolve(pending).catch(function(e){if(e.name==="AbortError")fail("aborted",e);throw e;});
          }
          function queued(work){var pending=tail.then(function(){active();return work();});tail=pending.then(function(){},function(e){notify("blocked",{code:e.code||"migration"});});return pending;}
          async function inspect(){
            var db;
            try{
              active();var raw=get(markerKey),control=marker(raw),found=await probe();db=found.db;
              if(!found.saved){if(control&&(control.phase==="indexeddb"||control.databaseId))fail("database-missing");if(control)await checkOriginals(control.migration);sameMarker(raw);return control?{mode:"resume",phase:"preparing",canCancel:true}:{mode:"legacy"};}
              var saved=found.saved,record=matchMarker(control,saved),old=await checkOriginals(record),data=await checkSaved(saved);await unchanged(db,saved,raw,old);
              return {mode:control&&control.phase==="indexeddb"?"indexeddb":"resume",phase:saved.meta.phase,meta:saved.meta,data:data};
            }catch(e){return {mode:"blocked",reason:e.code||"migration"};}finally{if(db)db.close();}
          }
          async function run(copy,settings,starting){
            settings=settings||{};active(settings);var raw=get(markerKey),control=marker(raw),found=await probe(),db=found.db;
            try{
              var saved=found.saved,record,old,data;
              if(saved){
                record=matchMarker(control,saved);old=await checkOriginals(record);data=await checkSaved(saved);
                if(copy!==undefined){var requested=await prepareBlobWorkspace(copy),actual=await workspaceMigrationFingerprint(data,options.crypto);if(await workspaceMigrationFingerprint(requested,options.crypto)!==actual)fail("snapshot-changed");}
                await unchanged(db,saved,raw,old);
              }else{
                if(control&&(control.phase==="indexeddb"||control.databaseId))fail("database-missing");
                if(!starting&&!control)fail("no-migration");
                old=originals();var hashes=await hashedOriginals(old),legacy=await sourceData(old);
                if(copy===undefined&&!legacy)fail("snapshot-required");
                data=copy===undefined?legacy:await prepareBlobWorkspace(copy);var digest=await workspaceMigrationFingerprint(data,options.crypto);
                if(control){record=control.migration;if(record.contentDigest!==digest)fail("snapshot-required");if(record.sourceDigest!==hashes.sourceDigest||record.recoveryDigest!==hashes.recoveryDigest||record.sourcePresent!==(old.current!==null)||record.recoveryPresent!==(old.recovery!==null))fail("legacy-changed");}
                else record={version:1,id:workspaceRecordId(),sourceDigest:hashes.sourceDigest,recoveryDigest:hashes.recoveryDigest,contentDigest:digest,sourcePresent:old.current!==null,recoveryPresent:old.recovery!==null,createdAt:Date.now()};
                active(settings);raw=putMarker(makeMarker(record,null,"preparing"),raw,old);await checkpoint("preparing",settings);sameOriginals(old);sameMarker(raw);
                if(!db)db=database(false);
                await checkpoint("before-stage",settings);sameOriginals(old);sameMarker(raw);
                await db.stageMigration(batch(data,old),record,settings);await checkpoint("staged",settings);
                saved=await db.readSnapshot({includeImages:true,includeRecovery:true});matchMarker(marker(raw),saved);
              }
              if(!control||control.phase!=="indexeddb"){
                active(settings);raw=putMarker(makeMarker(record,saved.meta.databaseId,"preparing"),raw,old);await checkpoint("bound",settings);
                saved=await db.readSnapshot({includeImages:true,includeRecovery:true});matchMarker(marker(raw),saved);
                await checkpoint("before-verify",settings);data=await checkSaved(saved);await unchanged(db,saved,raw,old);await checkpoint("checked",settings);
                if(saved.meta.phase==="staged"){
                  sameOriginals(old);sameMarker(raw);await checkpoint("before-finalize",settings);sameOriginals(old);sameMarker(raw);
                  await db.finalizeMigration({databaseId:saved.meta.databaseId,migrationId:record.id,revision:saved.meta.revision,contentDigest:record.contentDigest},settings);await checkpoint("verified",settings);
                  saved=await db.readSnapshot({includeImages:true,includeRecovery:true});matchMarker(marker(raw),saved);data=await checkSaved(saved);
                }
                await unchanged(db,saved,raw,old);await checkpoint("before-complete",settings);active(settings);await unchanged(db,saved,raw,old);
                raw=putMarker(makeMarker(record,saved.meta.databaseId,"indexeddb"),raw,old);await checkpoint("complete",settings);
              }
              active(settings);await unchanged(db,saved,raw,old);active(settings);notify("ready");return {mode:"indexeddb",meta:saved.meta,data:cloneStorageSnapshot(data)};
            }finally{if(db)db.close();}
          }
          function request(snapshot,settings,starting){var copy;try{copy=snapshot===undefined?undefined:cloneStorageSnapshot(snapshot);}catch(e){return Promise.reject(e);}return queued(function(){return locked(function(){return run(copy,settings,starting);},settings);});}
          function cancelBeforeStage(){
            return queued(function(){
              var locks=Object.prototype.hasOwnProperty.call(options,"locks")?options.locks:typeof navigator!=="undefined"?navigator.locks:null;
              if(!locks||typeof locks.request!=="function")fail("cancel-unavailable");
              return locked(async function(){var db;try{
                var raw=get(markerKey),control=marker(raw);if(!control||control.phase!=="preparing"||control.databaseId!==null)fail("migration-state");
                var old=await checkOriginals(control.migration),found=await probe();db=found.db;if(found.saved)fail("migration-state");sameOriginals(old);sameMarker(raw);active();
                try{storage().removeItem(markerKey);}catch(e){fail("marker-write",e);}if(get(markerKey)!==null)fail("marker-changed");sameOriginals(old);return {mode:"legacy"};
              }finally{if(db)db.close();}});
            });
          }
          function watch(expected,onConflict){
            active();var record=workspaceMigrationRecord(expected.migration);expected=Object.assign({},expected,{migration:record});var target=options.eventTarget||(typeof window!=="undefined"?window:null),doc=options.document||(typeof document!=="undefined"?document:null),stopped=false,tripped=false,pending=null,writing=false;
            function report(e){if(stopped||disposed||tripped)return;tripped=true;notify("conflict",{code:e.code||"migration"});try{if(typeof onConflict==="function")onConflict({reason:e.code||"migration"});}catch(ignore){}}
            function check(){
              if(stopped||disposed||tripped)return Promise.resolve();if(pending)return pending;
              var revision=expected.revision,wasWriting=writing;
              pending=(async function(){var db;try{var raw=get(markerKey),control=marker(raw);if(!control||control.phase!=="indexeddb"||control.databaseId!==expected.databaseId||JSON.stringify(control.migration)!==JSON.stringify(record))fail("marker-changed");var old=await checkOriginals(record);db=database(true);var saved=await db.readSnapshot();if(!saved)fail("database-missing");if(saved.meta.databaseId!==expected.databaseId||saved.meta.phase!=="verified"||!writing&&!wasWriting&&expected.revision===revision&&saved.meta.revision!==revision)fail("conflict");sameOriginals(old);sameMarker(raw);}catch(e){report(e.code==="missing"?workspaceMigrationError("database-missing",e):e);}finally{if(db)db.close();}})();
              pending.finally(function(){pending=null;});return pending;
            }
            function changed(event){if(event.type==="storage"&&event.key!==null&&event.key!==legacyKey&&event.key!==legacyKey+":recovery"&&event.key!==markerKey)return;if(event.type==="visibilitychange"&&doc&&doc.hidden)return;check();}
            function dispose(){stopped=true;if(target){target.removeEventListener("storage",changed);target.removeEventListener("focus",changed);}if(doc)doc.removeEventListener("visibilitychange",changed);watchers=watchers.filter(function(fn){return fn!==dispose;});}
            if(target){target.addEventListener("storage",changed);target.addEventListener("focus",changed);}if(doc)doc.addEventListener("visibilitychange",changed);watchers.push(dispose);
            return {check:check,dispose:dispose,ready:check(),beginWrite:function(){if(stopped||tripped||disposed)return false;writing=true;return true;},endWrite:function(meta){if(meta){if(meta.databaseId!==expected.databaseId||!meta.migration||meta.migration.id!==record.id||meta.phase!=="verified"||meta.revision<expected.revision)fail("identity-mismatch");expected=Object.assign({},meta,{migration:record});}writing=false;}};
          }
          return {inspect:function(){return queued(inspect);},migrate:function(snapshot,settings){return request(snapshot,settings,true);},resume:function(snapshot,settings){return request(snapshot,settings,false);},cancelBeforeStage:cancelBeforeStage,watch:watch,dispose:function(){disposed=true;watchers.slice().forEach(function(fn){fn();});}};
        }

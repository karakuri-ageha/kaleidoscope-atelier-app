"use strict";
        /* IndexedDB基盤。生成・接続は保存先の判定と明示的な更新操作を通じて行う。 */
        var WORKSPACE_DB_NAME = "mangekyo-koubou:works", WORKSPACE_DB_VERSION = 1;
        var WORKSPACE_DB_STORES = ["workspace", "shelf", "book", "images", "recovery", "meta"];
        function workspaceDatabaseError(code, message, cause) {
          var error = new Error(message || code); error.name = "WorkspaceDatabaseError"; error.code = code;
          if (cause) error.cause = cause;
          return error;
        }
        function workspaceMigrationRecord(value) {
          if (!value || value.version !== 1 || typeof value.id !== "string" || !/^[A-Za-z0-9_-]{1,120}$/.test(value.id) || typeof value.sourcePresent !== "boolean" || typeof value.recoveryPresent !== "boolean" || !Number.isSafeInteger(value.createdAt) || value.createdAt < 0) throw workspaceDatabaseError("invalid-migration");
          ["sourceDigest","recoveryDigest","contentDigest"].forEach(function(key) { if (typeof value[key] !== "string" || !/^[0-9a-f]{64}$/.test(value[key])) throw workspaceDatabaseError("invalid-migration"); });
          return {version:1,id:value.id,sourceDigest:value.sourceDigest,recoveryDigest:value.recoveryDigest,contentDigest:value.contentDigest,sourcePresent:value.sourcePresent,recoveryPresent:value.recoveryPresent,createdAt:value.createdAt};
        }
        function createWorkspaceDatabase(options) {
          options = options || {};
          var factory = Object.prototype.hasOwnProperty.call(options, "indexedDB") ? options.indexedDB : typeof indexedDB !== "undefined" ? indexedDB : null;
          var name = options.name || WORKSPACE_DB_NAME, db = null, opening = null, closed = false;
          if (typeof name !== "string" || name.length > 200) throw workspaceDatabaseError("invalid-name");
          var validate = options.validateRecipe || (typeof validateRecipeData === "function" ? validateRecipeData : null);
          var recoveryIds = ["legacy-current", "legacy-recovery", "previous"];
          function error(code, cause) { return workspaceDatabaseError(code, "Workspace database: " + code, cause); }
          function notify(state, detail) { try { if (typeof options.onState === "function") options.onState(state, detail); } catch (e) {} }
          function id(value) { if (typeof value !== "string" || !value.length || value.length > 120) throw error("invalid-id"); return value; }
          function integer(value, min, max) { if (!Number.isSafeInteger(value) || value < min || value > max) throw error("invalid-number"); return value; }
          function recipe(value) {
            if (!validate) throw error("missing-validator");
            var result = validate(value);
            if (!result || typeof result !== "object" || Array.isArray(result) || typeof result.then === "function") throw error("invalid-recipe");
            return JSON.parse(JSON.stringify(result));
          }
          function metaValid(value) {
            if (!value || value.schemaVersion !== 1 || value.phase !== "staged" && value.phase !== "verified") throw error("invalid-meta");
            integer(value.revision, 0, Number.MAX_SAFE_INTEGER); id(value.databaseId);
            if (value.migration) workspaceMigrationRecord(value.migration);
            if (value.phase === "verified") { if (!value.migration) throw error("invalid-meta"); integer(value.verifiedRevision,1,value.revision); integer(value.verifiedAt,0,Number.MAX_SAFE_INTEGER); }
            return value;
          }
          function schemaValid(connection) {
            if (connection.objectStoreNames.length !== WORKSPACE_DB_STORES.length) throw error("schema");
            WORKSPACE_DB_STORES.forEach(function(key) { if (!connection.objectStoreNames.contains(key)) throw error("schema"); });
            var tx = connection.transaction(WORKSPACE_DB_STORES, "readonly");
            WORKSPACE_DB_STORES.forEach(function(key) { var store = tx.objectStore(key); if (store.keyPath !== null || store.autoIncrement) throw error("schema"); });
            if (!tx.objectStore("book").indexNames.contains("order")) throw error("schema");
            var orderIndex = tx.objectStore("book").index("order");
            if (orderIndex.keyPath !== "order" || orderIndex.unique || orderIndex.multiEntry) throw error("schema");
          }
          function open() {
            if (closed) return Promise.reject(error("closed"));
            if (db) return Promise.resolve(api);
            if (opening) return opening;
            if (!factory || typeof factory.open !== "function") return Promise.reject(error("unsupported"));
            notify("opening");
            opening = new Promise(function(resolve, reject) {
              var request, missing = false;
              try { request = factory.open(name, WORKSPACE_DB_VERSION); } catch (e) { reject(error("open", e)); return; }
              request.onupgradeneeded = function(event) {
                if (options.existingOnly && event.oldVersion === 0) { missing = true; request.transaction.abort(); return; }
                try {
                  WORKSPACE_DB_STORES.forEach(function(key) { request.result.createObjectStore(key); });
                  request.transaction.objectStore("book").createIndex("order", "order", { unique: false });
                } catch (e) { request.transaction.abort(); }
              };
              request.onblocked = function() { notify("blocked"); };
              request.onerror = function() { opening = null; notify("error", request.error); reject(error(missing ? "missing" : request.error && request.error.name === "VersionError" ? "schema-version" : "open", request.error)); };
              request.onsuccess = function() {
                var connection = request.result;
                if (closed) { connection.close(); reject(error("closed")); return; }
                try { schemaValid(connection); } catch (e) { connection.close(); opening = null; reject(e); return; }
                db = connection; opening = null;
                connection.onversionchange = function() { closed = true; db = null; connection.close(); notify("versionchange"); };
                connection.onclose = function() { closed = true; db = null; notify("closed"); };
                notify("open"); resolve(api);
              };
            });
            var pending = opening;
            pending.then(function() { if (opening === pending) opening = null; }, function() { if (opening === pending) opening = null; });
            return opening;
          }
          function normalize(batch) {
            if (batch === undefined) batch = {};
            if (!batch || typeof batch !== "object" || Array.isArray(batch)) throw error("invalid-batch");
            var out = { shelf: [], bookPut: [], bookDelete: [], imagePut: [], imageDelete: [], recoveryPut: [], recoveryDelete: [] };
            Object.keys(batch).forEach(function(key) { if (key !== "workspace" && !Object.prototype.hasOwnProperty.call(out, key)) throw error("invalid-batch"); });
            if (Object.prototype.hasOwnProperty.call(batch, "workspace")) {
              if (!batch.workspace || typeof batch.workspace !== "object") throw error("invalid-workspace");
              out.workspace = { current: recipe(batch.workspace.current), slot: integer(batch.workspace.slot, 0, 5) };
            }
            Object.keys(out).forEach(function(key) { if (key === "workspace") return; var list = batch[key] === undefined ? [] : batch[key]; if (!Array.isArray(list) || list.length > (key === "shelf" ? 6 : key.indexOf("recovery") === 0 ? 3 : 24)) throw error("invalid-batch"); });
            out.shelf = (batch.shelf || []).map(function(row) { if (!row) throw error("invalid-shelf"); return { slot: integer(row.slot, 0, 5), data: row.data === null ? null : recipe(row.data) }; });
            out.bookPut = (batch.bookPut || []).map(function(row) {
              if (!row || typeof row.name !== "string" || row.name.length > 120 || typeof row.date !== "string" || row.date.length > 120 || typeof row.meta !== "string" || row.meta.length > 500) throw error("invalid-book");
              return { id: id(row.id), imageId: id(row.imageId), order: integer(row.order, 0, 23), name: row.name, date: row.date, meta: row.meta, data: recipe(row.data) };
            });
            out.imagePut = (batch.imagePut || []).map(function(row) {
              if (!row || typeof Blob === "undefined" || !(row.blob instanceof Blob) || row.blob.type !== "image/png" && row.blob.type !== "image/jpeg") throw error("invalid-image");
              var width = integer(row.width, 1, 4096), height = integer(row.height, 1, 4096), prefix = "data:" + row.blob.type + ";base64,";
              if (!row.blob.size || width * height > 8000000 || prefix.length + 4 * Math.ceil(row.blob.size / 3) > 3000000) throw error("invalid-image");
              return { id: id(row.id), blob: row.blob, mime: row.blob.type, size: row.blob.size, width: width, height: height };
            });
            ["bookDelete", "imageDelete"].forEach(function(key) { out[key] = (batch[key] || []).map(id); });
            out.recoveryPut = (batch.recoveryPut || []).map(function(row) {
              if (!row || recoveryIds.indexOf(row.id) < 0 || row.kind !== "legacy-json" && row.kind !== "snapshot") throw error("invalid-recovery");
              if (row.kind === "legacy-json" && (typeof row.data !== "string" || row.data.length > 96000000) || row.kind === "snapshot" && (!row.data || typeof row.data !== "object")) throw error("invalid-recovery");
              // 接続待ち中の変更も取り込まない。Blobを含む復旧データは開始前に構造化複製する。
              if (row.kind === "snapshot" && typeof structuredClone !== "function") throw error("unsupported-clone");
              return { id: row.id, kind: row.kind, data: row.kind === "snapshot" ? structuredClone(row.data) : row.data, createdAt: Date.now() };
            });
            out.recoveryDelete = (batch.recoveryDelete || []).map(function(key) { if (recoveryIds.indexOf(key) < 0) throw error("invalid-recovery"); return key; });
            ["shelf", "bookPut", "imagePut", "recoveryPut", "bookDelete", "imageDelete", "recoveryDelete"].forEach(function(key) {
              var keys = out[key].map(function(row) { return typeof row === "string" ? row : key === "shelf" ? row.slot : row.id; });
              if (new Set(keys).size !== keys.length) throw error("duplicate-key");
            });
            [["bookPut", "bookDelete"], ["imagePut", "imageDelete"], ["recoveryPut", "recoveryDelete"]].forEach(function(pair) { if (out[pair[0]].some(function(row) { return out[pair[1]].indexOf(row.id) >= 0; })) throw error("ambiguous-batch"); });
            return out;
          }
          function write(expectedRevision, batch, settings, creating, migration) {
            settings = settings || {}; var changes, migrationCopy;
            try { if (!creating) integer(expectedRevision, 0, Number.MAX_SAFE_INTEGER - 1); changes = normalize(batch); if (migration) migrationCopy = workspaceMigrationRecord(migration); } catch (e) { return Promise.reject(e); }
            if (settings.signal && settings.signal.aborted) return Promise.reject(error("aborted"));
            return open().then(function() {
              return new Promise(function(resolve, reject) {
                if (closed || !db) { reject(error("closed")); return; }
                var tx, reason = null, nextMeta, settled = false;
                try { tx = db.transaction(WORKSPACE_DB_STORES, "readwrite"); } catch (e) { reject(error("transaction", e)); return; }
                function stop(e) { reason = e; try { tx.abort(); } catch (ignore) {} }
                function cancel() { stop(error("aborted")); }
                function clean() { if (settings.signal) settings.signal.removeEventListener("abort", cancel); }
                tx.onabort = function() { if (!settled) { settled = true; clean(); reject(reason || error(tx.error && tx.error.name === "QuotaExceededError" ? "quota" : "transaction", tx.error)); } };
                tx.oncomplete = function() { if (!settled) { settled = true; clean(); resolve(nextMeta); } };
                if (settings.signal) { settings.signal.addEventListener("abort", cancel, { once: true }); if (settings.signal.aborted) { cancel(); return; } }
                var stores = {}; WORKSPACE_DB_STORES.forEach(function(key) { stores[key] = tx.objectStore(key); });
                var waiting = creating ? 7 : 4, currentMeta, books, imageKeys, recoveryKeys, workspaceCount = 0, shelfCount = 0, metaCount = 0;
                function received() {
                  if (--waiting) return;
                  try {
                    if (creating) {
                      if (metaCount || currentMeta !== undefined || books.length || imageKeys.length || recoveryKeys.length || workspaceCount || shelfCount) throw error("already-initialized");
                      nextMeta = { schemaVersion: 1, databaseId: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "db-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2), revision: 0, phase: "staged", savedAt: Date.now() };
                      if (migrationCopy) {
                        if (changes.recoveryPut.some(function(row) { return row.kind !== "legacy-json" || row.id === "previous"; }) || changes.recoveryPut.some(function(row) { return row.id === "legacy-current" ? !migrationCopy.sourcePresent : !migrationCopy.recoveryPresent; }) || changes.recoveryPut.length !== Number(migrationCopy.sourcePresent) + Number(migrationCopy.recoveryPresent)) throw error("invalid-migration");
                        nextMeta.migration = migrationCopy;
                      }
                    } else {
                      metaValid(currentMeta);
                      if (currentMeta.revision !== expectedRevision) throw error("conflict");
                      if (settings.databaseId && currentMeta.databaseId !== settings.databaseId) throw error("conflict");
                      if (currentMeta.migration && currentMeta.phase === "staged") throw error("migration-pending");
                      nextMeta = Object.assign({}, currentMeta, { revision: expectedRevision + 1, savedAt: Date.now() });
                    }
                    var liveBooks = new Map(books.map(function(row) { return [row.id, row]; })), liveImages = new Set(imageKeys);
                    changes.bookDelete.forEach(function(key) { liveBooks.delete(key); });
                    changes.bookPut.forEach(function(row) { liveBooks.set(row.id, row); });
                    changes.imageDelete.forEach(function(key) { liveImages.delete(key); });
                    changes.imagePut.forEach(function(row) { liveImages.add(row.id); });
                    if (liveBooks.size > 24) throw error("book-limit");
                    var used = new Set(), orders = new Set();
                    liveBooks.forEach(function(row) { if (!liveImages.has(row.imageId) || orders.has(row.order)) throw error("references"); used.add(row.imageId); orders.add(row.order); });
                    if (liveImages.size !== used.size) throw error("references");
                    changes.recoveryPut.forEach(function(row) { if (row.id !== "previous" && recoveryKeys.indexOf(row.id) >= 0) throw error("protected-recovery"); });
                    if (creating) for (var i = 0; i < 6; i++) stores.shelf.put({ slot: i, data: null }, i);
                    if (changes.workspace) stores.workspace.put(changes.workspace, "current");
                    changes.shelf.forEach(function(row) { stores.shelf.put(row, row.slot); });
                    [["book", "bookPut", "bookDelete"], ["images", "imagePut", "imageDelete"], ["recovery", "recoveryPut", "recoveryDelete"]].forEach(function(group) {
                      changes[group[2]].forEach(function(key) { stores[group[0]].delete(key); });
                      changes[group[1]].forEach(function(row) { stores[group[0]].put(row, row.id); });
                    });
                    stores.meta.put(nextMeta, "state");
                  } catch (e) { stop(e.name === "WorkspaceDatabaseError" ? e : error(e.name === "QuotaExceededError" ? "quota" : "transaction", e)); }
                }
                stores.meta.get("state").onsuccess = function(e) { currentMeta = e.target.result; received(); };
                stores.book.getAll().onsuccess = function(e) { books = e.target.result; received(); };
                stores.images.getAllKeys().onsuccess = function(e) { imageKeys = e.target.result; received(); };
                stores.recovery.getAllKeys().onsuccess = function(e) { recoveryKeys = e.target.result; received(); };
                if (creating) {
                  stores.meta.count().onsuccess = function(e) { metaCount = e.target.result; received(); };
                  stores.workspace.count().onsuccess = function(e) { workspaceCount = e.target.result; received(); };
                  stores.shelf.count().onsuccess = function(e) { shelfCount = e.target.result; received(); };
                }
              });
            });
          }
          function readSnapshot(settings) {
            settings = settings || {};
            return open().then(function() { return new Promise(function(resolve, reject) {
              if (closed || !db) { reject(error("closed")); return; }
              var tx; try { tx = db.transaction(WORKSPACE_DB_STORES, "readonly"); } catch (e) { reject(error("transaction", e)); return; }
              var result = { meta: null, workspace: null, shelf: [], book: [], imageIds: [] }, bookKeys, shelfKeys, recoveryKeys, workspaceKeys, metaKeys;
              tx.onabort = function() { reject(error("transaction", tx.error)); };
              tx.oncomplete = function() {
                try {
                  if (!result.meta) { if (workspaceKeys.length || metaKeys.length || result.shelf.length || result.book.length || result.imageIds.length || recoveryKeys.length) throw error("invalid-meta"); resolve(null); return; }
                  metaValid(result.meta);
                  if (recoveryKeys.some(function(key) { return recoveryIds.indexOf(key) < 0; })) throw error("integrity");
                  if (settings.includeRecovery) result.recovery.forEach(function(row,i) { if (!row || row.id !== recoveryKeys[i] || (row.kind !== "legacy-json" && row.kind !== "snapshot") || row.kind === "legacy-json" && typeof row.data !== "string") throw error("integrity"); });
                  if (metaKeys.length !== 1 || metaKeys[0] !== "state" || workspaceKeys.length > 1 || workspaceKeys.length === 1 && workspaceKeys[0] !== "current") throw error("integrity");
                  if (result.shelf.length !== 6 || result.shelf.some(function(row, i) { return row.slot !== i || shelfKeys[i] !== i; }) || result.book.length > 24 || result.book.some(function(row, i) { return row.id !== bookKeys[i]; })) throw error("integrity");
                  if (result.workspace) result.workspace = { current: recipe(result.workspace.current), slot: integer(result.workspace.slot, 0, 5) };
                  result.shelf = result.shelf.map(function(row) { return { slot: row.slot, data: row.data === null ? null : recipe(row.data) }; });
                  var used = new Set(), orders = new Set();
                  result.book = normalize({ bookPut: result.book }).bookPut;
                  result.book.forEach(function(row) { if (result.imageIds.indexOf(row.imageId) < 0 || orders.has(row.order)) throw error("integrity"); used.add(row.imageId); orders.add(row.order); });
                  if (used.size !== result.imageIds.length) throw error("integrity");
                  if (settings.includeImages) result.images = result.images.map(function(row, i) { return storedImage(row, result.imageIds[i]); });
                  result.book.sort(function(a, b) { return a.order - b.order; }); resolve(result);
                } catch (e) { reject(e); }
              };
              var stores = {}; WORKSPACE_DB_STORES.forEach(function(key) { stores[key] = tx.objectStore(key); });
              stores.meta.get("state").onsuccess = function(e) { result.meta = e.target.result || null; };
              stores.meta.getAllKeys().onsuccess = function(e) { metaKeys = e.target.result; };
              stores.workspace.getAllKeys().onsuccess = function(e) { workspaceKeys = e.target.result; };
              stores.workspace.get("current").onsuccess = function(e) { result.workspace = e.target.result || null; };
              stores.shelf.getAll().onsuccess = function(e) { result.shelf = e.target.result; };
              stores.shelf.getAllKeys().onsuccess = function(e) { shelfKeys = e.target.result; };
              stores.book.getAll().onsuccess = function(e) { result.book = e.target.result; };
              stores.book.getAllKeys().onsuccess = function(e) { bookKeys = e.target.result; };
              stores.images.getAllKeys().onsuccess = function(e) { result.imageIds = e.target.result; };
              stores.recovery.getAllKeys().onsuccess = function(e) { recoveryKeys = e.target.result; };
              if (settings.includeImages) stores.images.getAll().onsuccess = function(e) { result.images = e.target.result; };
              if (settings.includeRecovery) stores.recovery.getAll().onsuccess = function(e) { result.recovery = e.target.result; };
            }); });
          }
          function finalizeMigration(expected, settings) {
            settings = settings || {}; var wanted;
            try { wanted = {databaseId:id(expected.databaseId),migrationId:id(expected.migrationId),revision:integer(expected.revision,0,Number.MAX_SAFE_INTEGER-1),contentDigest:expected.contentDigest}; }
            catch(e) { return Promise.reject(e); }
            if (settings.signal && settings.signal.aborted) return Promise.reject(error("aborted"));
            return open().then(function() { return new Promise(function(resolve,reject) {
              if (closed || !db) { reject(error("closed")); return; }
              var tx; try { tx=db.transaction(WORKSPACE_DB_STORES,"readwrite"); } catch(e) { reject(error("transaction",e)); return; }
              var reason, next;
              function abort(e) { reason=e;try{tx.abort();}catch(ignore){} }
              function cancel() { abort(error("aborted")); }
              function clean() { if(settings.signal)settings.signal.removeEventListener("abort",cancel); }
              tx.onabort=function(){clean();reject(reason||error(tx.error&&tx.error.name==="QuotaExceededError"?"quota":"transaction",tx.error));};
              tx.oncomplete=function(){clean();resolve(next);};
              if(settings.signal){settings.signal.addEventListener("abort",cancel,{once:true});if(settings.signal.aborted){cancel();return;}}
              tx.objectStore("meta").get("state").onsuccess=function(event){
                try{
                  var current=metaValid(event.target.result);
                  if(current.databaseId!==wanted.databaseId||current.revision!==wanted.revision||!current.migration||current.migration.id!==wanted.migrationId||current.migration.contentDigest!==wanted.contentDigest)throw error("conflict");
                  if(current.phase!=="staged")throw error("migration-state");
                  next=Object.assign({},current,{phase:"verified",revision:current.revision+1,verifiedRevision:current.revision+1,verifiedAt:Date.now(),savedAt:Date.now()});tx.objectStore("meta").put(next,"state");
                }catch(e){abort(e.name==="WorkspaceDatabaseError"?e:error(e.name==="QuotaExceededError"?"quota":"transaction",e));}
              };
            }); });
          }
          function readRecord(store, key) { return open().then(function() { return new Promise(function(resolve, reject) {
            if (closed || !db) { reject(error("closed")); return; }
            var tx; try { tx = db.transaction(store, "readonly"); } catch (e) { reject(error("transaction", e)); return; }
            var value; tx.objectStore(store).get(key).onsuccess = function(e) { value = e.target.result; };
            tx.oncomplete = function() { resolve(value === undefined ? null : value); }; tx.onabort = function() { reject(error("transaction", tx.error)); };
          }); }); }
          function storedImage(row, key) {
            if (!row) return null;
            var parsed = normalize({ imagePut: [row] }).imagePut[0];
            if (row.id !== key || row.mime !== parsed.mime || row.size !== parsed.size) throw error("integrity");
            return parsed;
          }
          var api = {
            name: name, open: open,
            initialize: function(batch, settings) { return write(null, batch, settings, true); },
            stageMigration: function(batch, migration, settings) { try { migration=workspaceMigrationRecord(migration); } catch(e) { return Promise.reject(e); } return write(null,batch,settings,true,migration); },
            finalizeMigration: finalizeMigration,
            commit: function(expectedRevision, batch, settings) { return write(expectedRevision, batch, settings, false); },
            readSnapshot: readSnapshot,
            readImage: function(key) { try { id(key); } catch (e) { return Promise.reject(e); } return readRecord("images", key).then(function(row) { return storedImage(row, key); }); },
            readRecovery: function(key) { if (recoveryIds.indexOf(key) < 0) return Promise.reject(error("invalid-recovery")); return readRecord("recovery", key); },
            close: function() { closed = true; if (db) db.close(); db = null; notify("closed"); }
          };
          return api;
        }
        async function decodeWorkspaceDatabaseSnapshot(saved) {
            if(!saved.workspace)throw workspaceDatabaseError("incomplete-workspace");
            var images=new Map(saved.images.map(function(row){return [row.id,row];}));
            var data={current:saved.workspace.current,slot:saved.workspace.slot,shelf:saved.shelf.map(function(row){return row.data;}),book:saved.book.map(function(row){
              var image=images.get(row.imageId);if(!image)throw workspaceDatabaseError("references");
              return Object.assign({},row,{img:image.blob,width:image.width,height:image.height});
            })};
            data=await prepareBlobWorkspace(data);
            data.book.forEach(function(en){var row=images.get(en.imageId);if(en.width!==row.width||en.height!==row.height)throw workspaceDatabaseError("image-dimensions");});
            return data;
        }
        /* 画像付き作品ストア。保存方式の更新後に接続する。 */
        function createWorkspaceBlobStore(database) {
          var baseline = null, baselineData = null, tail = Promise.resolve();
          function queued(work) { var pending = tail.then(work); tail = pending.catch(function() {}); return pending; }
          function imageRow(en) { return {id:en.imageId,blob:en.img,width:en.width,height:en.height,mime:en.img.type,size:en.img.size}; }
          function bookRow(en,i) { return {id:en.id,imageId:en.imageId,order:i,name:en.name,date:en.date,meta:en.meta,data:en.data}; }
          function state(data,meta) {
            return {meta:meta,workspace:{current:data.current,slot:data.slot},shelf:data.shelf.map(function(value,i){return {slot:i,data:value};}),book:data.book.map(bookRow),images:data.book.map(imageRow)};
          }
          function changed(a,b) { return JSON.stringify(a) !== JSON.stringify(b); }
          function plan(data, replacing) {
            var next=state(data,baseline ? baseline.meta : null), batch={shelf:[],bookPut:[],bookDelete:[],imagePut:[],imageDelete:[]};
            var oldBooks=new Map(),oldImages=new Map();
            if(baseline){baseline.book.forEach(function(row){oldBooks.set(row.id,row);});baseline.images.forEach(function(row){oldImages.set(row.id,row);});}
            if(!baseline||changed(baseline.workspace,next.workspace))batch.workspace=next.workspace;
            next.shelf.forEach(function(row,i){if(!baseline||changed(baseline.shelf[i],row))batch.shelf.push(row);});
            next.book.forEach(function(row){if(changed(oldBooks.get(row.id),row))batch.bookPut.push(row);oldBooks.delete(row.id);});
            next.images.forEach(function(row){var old=oldImages.get(row.id);if(!old||old.blob!==row.blob)batch.imagePut.push(row);oldImages.delete(row.id);});
            batch.bookDelete=Array.from(oldBooks.keys());batch.imageDelete=Array.from(oldImages.keys());
            if(replacing)batch.recoveryPut=[{id:"previous",kind:"snapshot",data:baselineData}];
            return {next:next,batch:batch};
          }
          function accepted(data,next,meta) { next.meta=meta;baseline=next;baselineData=cloneStorageSnapshot(data);return {data:cloneStorageSnapshot(data),meta:Object.assign({},meta)}; }
          async function readState() {
            var saved=await database.readSnapshot({includeImages:true});
            if(!saved){baseline=null;baselineData=null;return null;}
            var data=await decodeWorkspaceDatabaseSnapshot(saved);
            return accepted(data,state(data,saved.meta),saved.meta);
          }
          function write(snapshot,replacing,initializing,settings) {
            // キュー待ちの前に、編集可能なレシピ／メタ情報を控える。
            var copy;try{copy=cloneStorageSnapshot(snapshot);}catch(e){return Promise.reject(e);}
            return queued(async function(){
              if(!initializing&&!baseline)throw workspaceDatabaseError("not-loaded");
              if(!initializing&&!replacing&&copy.book.some(function(en){return !en.id||!en.imageId;}))throw workspaceDatabaseError("missing-identity");
              var data=await prepareBlobWorkspace(copy), delta=plan(data,replacing);
              if(!initializing&&!replacing&&!Object.keys(delta.batch).some(function(key){return key==="workspace"||delta.batch[key].length;})){
                var current=await database.readSnapshot();
                if(!current||current.meta.databaseId!==baseline.meta.databaseId||current.meta.revision!==baseline.meta.revision)throw workspaceDatabaseError("conflict");
                return {data:cloneStorageSnapshot(data),meta:Object.assign({},baseline.meta)};
              }
              var meta=initializing?await database.initialize(delta.batch,settings):await database.commit(baseline.meta.revision,delta.batch,Object.assign({},settings,{databaseId:baseline.meta.databaseId}));
              return accepted(data,delta.next,meta);
            });
          }
          return {
            load:function(){return queued(readState);},
            initialize:function(snapshot,settings){return write(snapshot,false,true,settings);},
            save:function(snapshot,settings){return write(snapshot,false,false,settings);},
            clearPrevious:function(settings){return queued(async function(){if(!baseline)throw workspaceDatabaseError("not-loaded");var meta=await database.commit(baseline.meta.revision,{recoveryDelete:["previous"]},Object.assign({},settings,{databaseId:baseline.meta.databaseId}));baseline.meta=meta;return {meta:Object.assign({},meta)};});},
            replace:function(snapshot,settings){return write(snapshot,true,false,settings);},
            replaceJSON:function(raw,settings){
              try{if(typeof raw!=="string"||new Blob([raw]).size>STORE_IMPORT_MAX_BYTES)throw Error("backup size");var parsed=parseStore(raw,true);if(parsed.damaged)throw Error("damaged backup");return write(parsed.data,true,false,settings);}
              catch(e){return Promise.reject(e);}
            },
            exportJSON:function(snapshot){var copy;try{copy=cloneStorageSnapshot(snapshot);}catch(e){return Promise.reject(e);}return prepareBlobWorkspace(copy).then(legacyWorkspaceSnapshot).then(JSON.stringify);},
            previous:function(){return queued(async function(){var row=await database.readRecovery("previous");if(!row)return null;if(row.kind!=="snapshot")throw workspaceDatabaseError("invalid-recovery");return prepareBlobWorkspace(row.data);});}
          };
        }

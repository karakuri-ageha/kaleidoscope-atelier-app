"use strict";
        /* 画像モデルの境界。Blobは端末内で扱い、互換JSONだけData URLへ変換する。 */
        var bookImageTextCache = new WeakMap(), bookImageInfoCache = new WeakMap();
        function isBookBlob(value) { return typeof Blob === "function" && value instanceof Blob; }
        function workspaceRecordId() { return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "work-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2); }
        function readBookBlob(blob) {
          if (typeof blob.arrayBuffer === "function") return Promise.resolve().then(function() { return blob.arrayBuffer(); });
          return new Promise(function(resolve,reject) {
            if (typeof FileReader !== "function") { reject(Error("image reader unavailable")); return; }
            var reader = new FileReader(); reader.onload = function() { resolve(reader.result); }; reader.onerror = function() { reject(reader.error || Error("image read failed")); }; reader.onabort = function() { reject(Error("image read aborted")); };
            reader.readAsArrayBuffer(blob);
          });
        }
        function checkBookBlob(blob) {
          if (!isBookBlob(blob) || blob.type !== "image/png" && blob.type !== "image/jpeg" || !blob.size) throw Error("invalid image");
          if (("data:" + blob.type + ";base64,").length + 4 * Math.ceil(blob.size / 3) > 3000000) throw Error("image too large");
        }
        function bookDataURLBlob(src) {
          if (!validBookImage(src)) throw Error("invalid image");
          var comma = src.indexOf(","), raw = atob(src.slice(comma + 1)), bytes = new Uint8Array(raw.length);
          for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          return new Blob([bytes], { type: src.slice(5, src.indexOf(";")).toLowerCase() });
        }
        function bookImageDataURL(image) {
          if (typeof image === "string") return Promise.resolve(image);
          try { checkBookBlob(image); } catch (e) { return Promise.reject(e); }
          if (bookImageTextCache.has(image)) return bookImageTextCache.get(image);
          var pending = readBookBlob(image).then(function(buffer) {
            var bytes = new Uint8Array(buffer), chunks = [];
            for (var i = 0; i < bytes.length; i += 32768) chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)));
            var src = "data:" + image.type + ";base64," + btoa(chunks.join(""));
            if (!validBookImage(src)) throw Error("invalid image");
            return src;
          });
          bookImageTextCache.set(image, pending);
          pending.catch(function() { bookImageTextCache.delete(image); });
          return pending;
        }
        function inspectBookBlob(blob) {
          try { checkBookBlob(blob); } catch (e) { return Promise.reject(e); }
          if (bookImageInfoCache.has(blob)) return bookImageInfoCache.get(blob);
          var pending = readBookBlob(blob).then(async function(buffer) {
            var bytes = new Uint8Array(buffer), chunks = [];
            for (var i = 0; i < bytes.length; i += 32768) chunks.push(String.fromCharCode.apply(null, bytes.subarray(i,i+32768)));
            if (!validBookImageRaw(chunks.join(""),blob.type)) throw Error("invalid image");
            var lease = bookImageLease(blob);
            try { var size = await decodeBookImage(lease.url); return {blob:blob,width:size.width,height:size.height,mime:blob.type,size:blob.size}; }
            finally { lease.release(); }
          });
          bookImageInfoCache.set(blob, pending); pending.catch(function() { bookImageInfoCache.delete(blob); });
          return pending;
        }
        function bookImageLease(image) {
          var object = isBookBlob(image), url;
          if (object) { checkBookBlob(image); url = URL.createObjectURL(image); }
          else { if (!validBookImage(image)) throw Error("invalid image"); url = image; }
          var released = false;
          return { url: url, release: function() { if (!released && object) URL.revokeObjectURL(url); released = true; } };
        }
        function legacyWorkspaceSnapshot(snapshot) {
          var result = { shelf: snapshot.shelf, book: [], current: snapshot.current, slot: snapshot.slot };
          function row(en, image) { return { name: en.name, img: image, date: en.date, meta: en.meta, data: en.data }; }
          if (!snapshot.book.some(function(en) { return isBookBlob(en.img); })) {
            result.book = snapshot.book.map(function(en) { return row(en, en.img); }); return result;
          }
          // 大きな画像は順に変換し、24画像を同時に複製しない。
          return (async function() { for (var i = 0; i < snapshot.book.length; i++) result.book.push(row(snapshot.book[i], await bookImageDataURL(snapshot.book[i].img))); return result; })();
        }
        async function prepareBlobWorkspace(snapshot) {
          var copy = cloneStorageSnapshot(snapshot);
          if (!completeStore(copy) || copy.book.length > 24) throw Error("incomplete backup");
          copy.current = validateRecipeData(copy.current);
          copy.shelf = copy.shelf.map(function(data) { return data === null ? null : validateRecipeData(data); });
          var ids = new Set(), imageIds = new Set();
          for (var i = 0; i < copy.book.length; i++) {
            var en = copy.book[i];
            if (typeof en.name !== "string" || en.name.length > 120 || typeof en.date !== "string" || en.date.length > 120 || typeof en.meta !== "string" || en.meta.length > 500) throw Error("invalid book");
            en.data = validateRecipeData(en.data); en.id = en.id || workspaceRecordId(); en.imageId = en.imageId || workspaceRecordId();
            if (ids.has(en.id) || imageIds.has(en.imageId)) throw Error("duplicate image identity");
            ids.add(en.id); imageIds.add(en.imageId);
            en.img = isBookBlob(en.img) ? en.img : bookDataURLBlob(en.img);
            var info = await inspectBookBlob(en.img); en.width = info.width; en.height = info.height;
          }
          return copy;
        }

"use strict";
        /* ================= キャンバス ================= */
        var canvas = document.getElementById("scope");
        var ctx = canvas.getContext("2d");
        var W = 0, H = 0, CX = 0, CY = 0, R = 0, DPR = 1;

        // 品質はレシピではなくブラウザの表示設定。
        var QUALITY_KEY = "mangekyo-koubou:quality:v1";
        var QUALITY_PRESETS = {
          light: { label: "ライト", scale: .72, optical: 0, hint: "負荷を抑えて快適に描画します。" },
          balance: { label: "バランス", scale: 1, optical: 0, hint: "標準の画質を維持します。" },
          clear: { label: "クリア", scale: 1.25, optical: 0, hint: "輪郭を鮮明に描画します。" },
          rich: { label: "リッチ", scale: 1.35, optical: 1, hint: "硝子の縁や光沢を丁寧に描きます。" },
          beautiful: { label: "美麗", scale: 1.5, optical: 2, hint: "光の細部や光学演出を強化します。" },
          ultimate: { label: "極み美麗", scale: 1.7, optical: 3, hint: "高品質な光学演出で描画します。高負荷に注意してください。" }
        };
        var renderQuality = "balance";
        function validQuality(value) { return Object.prototype.hasOwnProperty.call(QUALITY_PRESETS, value); }
        function normalizeQuality(value) { return value === "pretty" ? "clear" : (validQuality(value) ? value : "balance"); }
        function qualityOpticTier() { return QUALITY_PRESETS[renderQuality].optical; }
        function renderDensity(w, h) {
          var nativeDpr = Number(window.devicePixelRatio);
          if (!Number.isFinite(nativeDpr) || nativeDpr <= 0) nativeDpr = 1;
          var density = Math.min(nativeDpr, 2) * (typeof captureOpticOverride==="number"&&captureOpticOverride>=3?QUALITY_PRESETS.ultimate.scale:QUALITY_PRESETS[renderQuality].scale*Math.pow(.82,typeof opticPerfDrop==="number"?opticPerfDrop:0));
          if (w > 0 && h > 0) density = Math.min(density, Math.sqrt(8000000 / (w * h)), 4096 / Math.max(w, h));
          return density;
        }
        function pixelSize(size, density) { return size > 0 ? Math.max(1, Math.floor(size * density + 1e-8)) : 0; }
        function syncQualityUI() {
          document.querySelectorAll("[data-quality]").forEach(function (b) {
            b.setAttribute("aria-pressed", String(b.getAttribute("data-quality") === renderQuality));
          });
          document.getElementById("qualityVal").textContent = QUALITY_PRESETS[renderQuality].label;
          document.getElementById("qualityHint").textContent = QUALITY_PRESETS[renderQuality].hint;
        }
        function setQuality(value, save) {
          if (!validQuality(value)) return;
          renderQuality = value;
          if(typeof resetOpticFPS==="function")resetOpticFPS(true);
          syncQualityUI();
          if(typeof updateOpticUI==="function")updateOpticUI();
          resize();
          if (typeof frameDirty !== "undefined") frameDirty = true;
          if (typeof frameFailed !== "undefined" && frameFailed) { frameFailed = false; if (typeof refreshStatus === "function") refreshStatus(); }
          if (save) {
            var status = document.getElementById("qualityStatus");
            try { localStorage.setItem(QUALITY_KEY, value); status.textContent = ""; }
            catch (e) { status.textContent = "画質は変更されましたが、端末に設定を保存できませんでした。"; }
          }
        }
        function initQuality() {
          var value;
          try { value = localStorage.getItem(QUALITY_KEY); } catch (e) {}
          setQuality(normalizeQuality(value), false);
          document.getElementById("canvasFilterNotice").hidden=!!ctx&&typeof ctx.filter==="string";
          document.querySelectorAll("[data-quality]").forEach(function (b) {
            b.addEventListener("click", function () { setQuality(b.getAttribute("data-quality"), true); });
          });
        }

        function resize() {
          var rect = canvas.getBoundingClientRect();
          DPR = renderDensity(rect.width, rect.height);
          var changed = W !== rect.width || H !== rect.height || canvas.width !== pixelSize(rect.width, DPR) || canvas.height !== pixelSize(rect.height, DPR);
          W = rect.width; H = rect.height;
          if (changed && typeof frameDirty !== "undefined") frameDirty = true;
          var pw = pixelSize(W, DPR), ph = pixelSize(H, DPR);
          if (canvas.width !== pw) canvas.width = pw;
          if (canvas.height !== ph) canvas.height = ph;
          CX = W / 2; CY = H / 2;
          R = Math.min(W, H) * 0.46;
        }
        window.addEventListener("resize", function () { resize(); if (typeof frameDirty !== "undefined") frameDirty = true; });
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(resize).observe(canvas);


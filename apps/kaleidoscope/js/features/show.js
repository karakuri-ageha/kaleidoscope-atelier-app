"use strict";
        /* ================= ショーモード（和音つき） ================= */
        function chord() {
          if (!state.sound || state.volume <= 0 || state.paused) return;
          ensureAudio();
          [0, 2, 4].forEach(function (n, i) { setTimeout(function () { if (state.show) chime(n, 0.32); }, i * 95); });
        }
        var showTimer = null, showIdx = 0;
        var SHOW_STEPS = [
          { pal: "孔雀", seg: 12, light: "day", mir: "two" },
          { pal: "琥珀", seg: 8, light: "morning", mir: "two" },
          { pal: "桜硝子", seg: 16, light: "day", mir: "taper" },
          { pal: "海硝子", seg: 12, light: "evening", mir: "three" },
          { pal: "祭り", seg: 16, light: "candle", mir: "two" },
          { pal: "夜店", seg: 8, light: "candle", mir: "four" }
        ];
        function showStep() {
          if (tuneEnabled() || state.paused || document.hidden || workspaceStorageFrozen() || (typeof titleActive !== "undefined" && titleActive)) return; // 復元・停止・非表示中は裏で切り替わらない
          var st = SHOW_STEPS[showIdx % SHOW_STEPS.length];
          showIdx++;
          var pal = findPaletteByName(st.pal);
          if (pal) {
            state.palette = pal; state.seasonName = null;
            palWrap.querySelectorAll(".palette").forEach(function (x) { x.setAttribute("aria-pressed", String(x.querySelector(".pname") && x.querySelector(".pname").textContent === pal.name)); });
            seasonWrap.querySelectorAll(".palette").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
            recolorFragments(null,"all");
          }
          state.mirror = st.mir;
          state.segments = st.seg;
          document.querySelectorAll("[data-seg]").forEach(function (b) { b.setAttribute("aria-pressed", String(parseFloat(b.getAttribute("data-seg")) === st.seg)); });
          [pieces, piecesBack, piecesMid, pieces4, pieces5].forEach(function (list) { list.forEach(function (p) { foldPieceIntoSector(p); }); });
          document.querySelectorAll("[data-mirror]").forEach(function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-mirror") === st.mir)); });
          setLight(st.light);
          chord();
          refreshStatus();
        }
        var showBtn = document.getElementById("showBtn");
        function stopShow() {
          state.show = false;
          showBtn.setAttribute("aria-pressed", "false");
          showBtn.textContent = "ショーを始める";
          if (showTimer !== null) { clearInterval(showTimer); showTimer = null; }
        }
        showBtn.addEventListener("click", function () {
          if(tuneGuard())return;
          if (state.show) stopShow();
          else {
            state.show = true;
            showBtn.setAttribute("aria-pressed", "true"); showBtn.textContent = "ショーを止める";
            showStep(); showTimer = setInterval(showStep, 6000);
          }
          poke();
        });


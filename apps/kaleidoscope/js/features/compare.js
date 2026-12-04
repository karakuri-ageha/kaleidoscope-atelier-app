"use strict";
        /* ================= 二筒見比べ ================= */
        var scopesEl = document.getElementById("scopes");
        var compareTools = document.getElementById("compareTools");
        var pane1Label = document.getElementById("pane1Label");
        function syncCompareLayout() {
          var visible = state.compare && !splitActive() && !state.internal;
          scopesEl.classList.toggle("dual", visible);
          pane1Label.style.display = visible ? "" : "none";
          document.getElementById("compareNotice").hidden = !state.compare || visible;
          if(typeof captureTarget!=="undefined")syncCaptureTarget();
          if(typeof tuneToggle!=="undefined")syncTuneUI();
          resize();
        }
        function setCompare(on) {
          state.compare = on;
          document.getElementById("compareOff").setAttribute("aria-pressed", String(!on));
          document.getElementById("compareOn").setAttribute("aria-pressed", String(on));
          compareTools.style.display = on ? "block" : "none";
          syncCompareLayout();
        }
        document.getElementById("compareOff").addEventListener("click", function () { setCompare(false); poke(); });
        document.getElementById("compareOn").addEventListener("click", function () { if(tuneGuard())return; setCompare(true); ensureAudio(); chime(3, 0.35); poke(); });
        document.querySelectorAll("[data-seg2]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            state.segments2 = parseInt(btn.getAttribute("data-seg2"), 10);
            document.querySelectorAll("[data-seg2]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
            pieces2.forEach(function (p) { foldPieceIntoSector(p, state.segments2); });
            poke();
          });
        });
        var pal2Idx = 3;
        function syncSecondUI() {
          pal2Idx = PALETTES.findIndex(function (p) { return p.name === state.palette2.name; });
          if (pal2Idx < 0) pal2Idx = 3;
          document.getElementById("pal2Btn").textContent = "二の筒の色を替える（" + state.palette2.name + "）";
          document.querySelectorAll("[data-seg2]").forEach(function (b) { b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-seg2")) === state.segments2)); });
        }
        document.getElementById("pal2Btn").addEventListener("click", function () {
          pal2Idx = (pal2Idx + 1) % PALETTES.length;
          state.palette2 = PALETTES[pal2Idx];
          this.textContent = "二の筒の色を替える（" + state.palette2.name + "）";
          pieces2.forEach(function (pc) { pc.color = state.palette2.colors[Math.floor(Math.random() * state.palette2.colors.length)]; });
          ensureAudio(); chime(2, 0.3, state.palette2); poke();
        });


"use strict";
        /* ================= 光源（手動＋実時刻の自動） ================= */
        var lightAuto = false; // 「自動（実時刻）」が有効かどうか。手動で選ぶと外れる
        function autoLightForHour(h) {
          if (h >= 5 && h < 11) return "morning";
          if (h >= 11 && h < 17) return "day";
          if (h >= 17 && h < 20) return "evening";
          return "candle";
        }
        function syncLightUI() {
          document.querySelectorAll("[data-light]").forEach(function (b) {
            var v = b.getAttribute("data-light");
            b.setAttribute("aria-pressed", String(v === "auto" ? lightAuto : (!lightAuto && v === state.light)));
          });
          document.getElementById("lightVal").textContent = LIGHT_NAMES[state.light] + (lightAuto ? "（自動）" : "");
        }
        function setLight(l) {
          lightAuto = false;
          state.light = LIGHT_NAMES[l] ? l : "day";
          syncLightUI();
          refreshStatus();
        }
        function setLightAuto() {
          lightAuto = true;
          state.light = autoLightForHour(new Date().getHours());
          syncLightUI();
          refreshStatus();
        }
        // 自動の間は、時間帯が変わったら光も追随する（端末の時計だけを見る）
        setInterval(function () {
          if (!lightAuto || titleActive || workspaceStorageFrozen()) return;
          var l = autoLightForHour(new Date().getHours());
          if (l !== state.light) { state.light = l; syncLightUI(); refreshStatus(); }
        }, 20000);
        document.querySelectorAll("[data-light]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var v = btn.getAttribute("data-light");
            if (v === "auto") setLightAuto(); else setLight(v);
            ensureAudio(); chime(2, 0.3); poke();
          });
        });


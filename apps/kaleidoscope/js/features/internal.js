"use strict";
        /* ================= 内部ビュー ================= */
        var internalOff = document.getElementById("internalOff");
        var internalOn = document.getElementById("internalOn");
        function setInternal(on) {
          state.internal = on;
          internalOff.setAttribute("aria-pressed", String(!on));
          internalOn.setAttribute("aria-pressed", String(on));
          syncCompareLayout();
        }
        internalOff.addEventListener("click", function () { setInternal(false); poke(); });
        internalOn.addEventListener("click", function () { if(tuneGuard())return; setInternal(true); ensureAudio(); chime(3, 0.35); poke(); });


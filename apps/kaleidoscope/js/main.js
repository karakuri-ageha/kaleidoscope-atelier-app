"use strict";
        /* ================= 初期化 ================= */
        var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        initQuality();
        initOptics();
        initExperiment();
        initRenderEngine();
        initOutline();
        initGrade();
        applySpeed();
        applyVisc();
        setCount(parseInt(countInput.value, 10));
        refreshStatus();
        function finishWorkspaceStartup() {
          document.getElementById("storageBoot").hidden = true;
          workshopLayout.inert = false;
          initLayerLimit();
          if (reducedMotion) {
            state.paused = true;
            pauseBtn.setAttribute("aria-pressed", "true");
            pauseBtn.textContent = "動かす";
          }
          initTitle();
          poke();
          requestAnimationFrame(function (t) { lastT = t; requestAnimationFrame(frame); });
        }
        var workspaceStorageInitialization = initializeWorkspaceStorage();
        // 染まりは眺めている間にも育つので、定期的に端末内へ書き留める
        function saveIfNeeded() { if (storageReady && !storageReplacing && titleEntered && (saveDirty || (!titleActive && !state.paused))) saveWorkspace("auto"); }
        setInterval(function () { if (!document.hidden) saveIfNeeded(); }, 5000);
        document.addEventListener("visibilitychange", function () { if (document.hidden) saveIfNeeded(); else { frameDirty = true; } });
        window.addEventListener("pagehide", saveIfNeeded);
        if (workspaceStorageInitialization && typeof workspaceStorageInitialization.then === "function") {
          workshopLayout.inert = true;
          document.getElementById("storageBoot").hidden = false;
          workspaceStorageInitialization.then(finishWorkspaceStartup);
        } else finishWorkspaceStartup();

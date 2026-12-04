"use strict";
        /* ================= 道具箱アコーディオン（開閉状態は端末内に保存） ================= */
        var ACC_KEY = "mangekyo-koubou:accordion:v1";
        var accOpen = null;
        try {
          var accRaw = localStorage.getItem(ACC_KEY);
          if (accRaw) { var accParsed = JSON.parse(accRaw); if (Array.isArray(accParsed)) accOpen = accParsed; }
        } catch (e) { accOpen = null; }
        var accBtns = Array.prototype.slice.call(document.querySelectorAll(".acc-btn"));
        function accApply(save) {
          var openKeys = [];
          accBtns.forEach(function (btn) {
            var key = btn.id.replace("acc-btn-", "");
            var body = document.getElementById("acc-body-" + key);
            if (!body) return;
            var open = accOpen ? accOpen.indexOf(key) !== -1 : btn.getAttribute("aria-expanded") === "true";
            btn.setAttribute("aria-expanded", String(open));
            body.hidden = !open;
            var mark = btn.querySelector(".acc-mark");
            if (mark) mark.textContent = open ? "−" : "＋";
            if (open) openKeys.push(key);
          });
          accOpen = openKeys;
          if (save) { try { localStorage.setItem(ACC_KEY, JSON.stringify(openKeys)); } catch (e) { /* 保存できない環境では画面内だけ */ } }
        }
        accBtns.forEach(function (btn) {
          btn.addEventListener("click", function () {
            var key = btn.id.replace("acc-btn-", "");
            var body = document.getElementById("acc-body-" + key);
            if (!body) return;
            var open = btn.getAttribute("aria-expanded") !== "true";
            btn.setAttribute("aria-expanded", String(open));
            body.hidden = !open;
            var mark = btn.querySelector(".acc-mark");
            if (mark) mark.textContent = open ? "−" : "＋";
            accOpen = null; // 現在の開閉状態を保存
            accApply(true);
          });
        });
        if (accOpen) accApply(false);


"use strict";

        /* ================= 設定 ================= */
        var PALETTES = [
          { name: "孔雀", bg: "#0b2226", colors: ["#0f766e", "#2dd4bf", "#e9c46a", "#1e6fd9", "#38bdf8", "#f4f1de", "#0ea5e9"] },
          { name: "琥珀", bg: "#241304", colors: ["#b45309", "#d97706", "#f59e0b", "#fbbf24", "#92400e", "#fde68a", "#fff7ed"] },
          { name: "桜硝子", bg: "#2b1219", colors: ["#f9a8d4", "#f472b6", "#fdf2f8", "#fda4af", "#e7e5e4", "#fbcfe8", "#fff1f2"] },
          { name: "海硝子", bg: "#0a1f1c", colors: ["#a7f3d0", "#6ee7b7", "#99f6e4", "#bae6fd", "#5eead4", "#ecfdf5", "#67e8f9"] },
          { name: "祭り", bg: "#1c0d02", colors: ["#dc2626", "#f97316", "#facc15", "#16a34a", "#2563eb", "#fafafa", "#fb923c"] },
          { name: "夜店", bg: "#160a10", colors: ["#be123c", "#9a3412", "#b45309", "#4d7c0f", "#0e7490", "#e7e5e4", "#f0abfc"] }
        ];
        // Recipe indices 0–5 are permanent; new shapes are appended.
        var SHAPES = ["circle","triangle","diamond","star","drop","petal","square","hexagon","octagon","crescent","heart","cross","needle","crystal","irregular","ring","butterfly","leaf","snowflake","sakura","pentagon","gear","feather","rectangle","spiral","wave","fan","magatama","dropring","ellipse","maple","lightning","chevron","clover","shell-shard","breaker","fourray","morningglory","snowring","beads","asanoha","mizuhiki"];
        var SHAPE_NAMES = {"circle":"丸","triangle":"三角","diamond":"菱","star":"星","drop":"しずく","petal":"花びら","square":"四角","hexagon":"六角形","octagon":"八角形","crescent":"三日月","heart":"ハート","cross":"十字","needle":"針状硝子","crystal":"結晶","irregular":"不定形硝子","ring":"リング","butterfly":"蝶","leaf":"葉","snowflake":"雪の結晶","sakura":"桜","pentagon":"五角形","gear":"歯車","feather":"羽根","rectangle":"長方形","spiral":"螺旋","wave":"波紋","fan":"扇","magatama":"勾玉","dropring":"雫の輪","ellipse":"楕円","maple":"紅葉","lightning":"稲妻","chevron":"矢羽根","clover":"四つ葉のクローバー","shell-shard":"貝殻","breaker":"波頭","fourray":"四光星","morningglory":"朝顔","snowring":"雪輪","beads":"連珠","asanoha":"麻の葉","mizuhiki":"水引結び"};
        var MATS=["glass","glow","metal","black","clear","frost","gem","pearl","aurora","glitter","mirror","ceramic","opal","amber","foil","polar"], MATERIAL_NAMES={"glass":"通常硝子","glow":"光る欠片","metal":"金属の欠片","black":"黒硝子","clear":"透明硝子","frost":"曇り硝子","gem":"宝石","pearl":"真珠","aurora":"オーロラ","glitter":"ラメ","mirror":"鏡面","ceramic":"陶器","opal":"乳白硝子","amber":"琥珀","foil":"箔","polar":"偏光硝子"};
        // 色硝子ごとの音階と波形（衝突音がパレットに連動する）
        var PALETTE_SOUND = {
          "孔雀":   { scale: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5], wave: "sine" },
          "琥珀":   { scale: [392.0, 440.0, 493.88, 587.33, 659.25, 783.99], wave: "triangle" },
          "桜硝子": { scale: [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66], wave: "sine" },
          "海硝子": { scale: [440.0, 523.25, 587.33, 659.25, 783.99, 880.0], wave: "sine" },
          "祭り":   { scale: [523.25, 554.37, 622.25, 783.99, 830.61, 932.33], wave: "square" },
          "夜店":   { scale: [466.16, 523.25, 622.25, 698.46, 783.99, 932.33], wave: "triangle" },
          "春の花びら": { scale: [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66], wave: "sine" },
          "夏の祭り":   { scale: [523.25, 554.37, 622.25, 783.99, 830.61, 932.33], wave: "square" },
          "秋の紅葉":   { scale: [392.0, 466.16, 523.25, 587.33, 698.46, 783.99], wave: "triangle" },
          "冬の雪":     { scale: [659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51], wave: "sine" }
        };
        // 季節の欠片パック（色＋形のひと揃い）
        var SEASONS = [
          { name: "春の花びら", short: "春", bg: "#2b1219", colors: ["#f9a8d4", "#fbcfe8", "#fdf2f8", "#fda4af", "#fde68a", "#ffffff"], shapes: ["petal", "drop", "circle"] },
          { name: "夏の祭り", short: "夏", bg: "#160b1e", colors: ["#dc2626", "#f97316", "#facc15", "#38bdf8", "#fafafa", "#fb923c"], shapes: ["star", "circle", "diamond"] },
          { name: "秋の紅葉", short: "秋", bg: "#200e02", colors: ["#b45309", "#dc2626", "#f59e0b", "#92400e", "#fde68a", "#ea580c"], shapes: ["petal", "diamond", "triangle"] },
          { name: "冬の雪", short: "冬", bg: "#0a1626", colors: ["#f8fafc", "#e0f2fe", "#bae6fd", "#cbd5e1", "#ffffff", "#93c5fd"], shapes: ["star", "drop", "diamond"] }
        ];
        // 筒の外装（枠の色とチリンの音色）
        var SHELLS = {
          brass:   { name: "真鍮", outer: "#8a6a24", inner: "rgba(227,188,99,0.55)", pin: "#c49a3f", wave: null, freqMul: 1.0, decay: 0.5, volMul: 1.0 },
          wood:    { name: "木", outer: "#6d4520", inner: "rgba(196,138,74,0.5)", pin: "#a9743a", wave: "triangle", freqMul: 0.5, decay: 0.22, volMul: 0.9 },
          lacquer: { name: "漆", outer: "#3d0d0d", inner: "rgba(214,69,69,0.45)", pin: "#8c1d18", wave: "sine", freqMul: 0.75, decay: 0.7, volMul: 0.85 },
          glass:   { name: "硝子", outer: "rgba(190,225,235,0.85)", inner: "rgba(255,255,255,0.5)", pin: "#bcd9e2", wave: "sine", freqMul: 1.5, decay: 0.8, volMul: 0.7 }
        };
        var SPEED_WORDS = [[1, "回転なし"], [12, "かすかに"], [35, "ゆっくり"], [65, "ほどほど"], [88, "速やかに"], [101, "めまぐるしく"]];
        var MIRROR_NAMES = { two: "二枚鏡", three: "三枚鏡", four: "四枚鏡", taper: "先細り鏡" };
        var OBJECT_NAMES = { cell: "セル式", drum: "ドラム式", wand: "ワンド式", marble: "マーブル式" };
        // セル交換プリセット（オブジェクトセル丸ごと）
        var CELLS = [
          { name: "孔雀の庭", pal: "孔雀", shapes: ["circle", "triangle", "diamond", "star", "drop"], count: 26, mode: "dry", visc: 55, dbl: false, speed: 38, mats: [true, true, false] },
          { name: "琥珀の実", pal: "琥珀", shapes: ["petal", "drop", "diamond"], count: 34, mode: "oil", visc: 72, dbl: true, speed: 26, mats: [true, false, false] },
          { name: "雪の結晶", pal: "冬の雪", shapes: ["star", "drop", "diamond"], count: 30, mode: "dry", visc: 55, dbl: false, speed: 20, mats: [true, false, true] },
          { name: "祭りの夜", pal: "祭り", shapes: ["star", "circle", "triangle"], count: 44, mode: "dry", visc: 55, dbl: true, speed: 62, mats: [false, true, true] }
        ];

        var state = {
          segments: 12,
          speed: 0.38,           // 0..1
          palette: PALETTES[0],
          shapesOn: { circle: true, triangle: true, diamond: true, star: true, drop: true, petal: false },
          sound: false,
          volume: 30,          // 0..100（初期状態は消音）
          paused: false,
          viewRot: 0,
          gravAngle: Math.PI,    // 重力の向き（筒の回転で巡る）
          gravAngle2: -Math.PI / 2, // 裏の層の重力（逆向きに巡る）
          backRot: 0,            // 裏の層の視点回転（表と逆向き）
          doubleWheel: false,
          mode: "dry",           // "dry" | "oil"
          viscosity: 0.55,       // オイルの粘度 0..1
          materials: { glow: true, metal: true, black: false },
          shell: "brass",
          seasonName: null,
          mirror: "two",         // "two" | "three" | "four" | "taper"
          object: "cell",        // "cell" | "drum" | "wand" | "marble"
          parlor: false,
          wandTime: 0,
          wandFlipSign: 1,
          spinBoost: 0,
          shotCount: 0,
          layerCount: 1,
          disp: "stack",
          light: "day",
          internal: false,
          compare: false,
          show: false,
          segments2: 16,
          palette2: PALETTES[3],
          grav3: Math.PI * 0.3, grav4: -Math.PI * 0.6, grav5: Math.PI * 0.8,
          midRot: 0, rot4: 0, rot5: 0
        };
        var LAYER_GRAV = [1, -0.85, 0.55, -1.2, 0.4];
        var LAYER_VIEW = [0.22, -0.30, 0.16, -0.38, 0.11];
        var LIGHT_NAMES = { day: "昼の光", morning: "朝の光", evening: "夕の光", candle: "蝋燭の光" };


        function findPaletteByName(name) {
          for (var i = 0; i < PALETTES.length; i++) if (PALETTES[i].name === name) return PALETTES[i];
          for (var j = 0; j < SEASONS.length; j++) if (SEASONS[j].name === name) {
            return { name: SEASONS[j].name, bg: SEASONS[j].bg, colors: SEASONS[j].colors };
          }
          return null;
        }

/*
 * The field on the front page of the stdpokesim documentation: a small
 * pixel-art landscape where a few species from the catalog wander about, in
 * the way that characters do in a top-down game. Clicking one opens its
 * catalog entry. The landscape changes from time to time (a meadow, an ice
 * field, a volcano, a desert), and the species that turn up tend to be ones
 * whose type suits it. They do more than walk: they play tag and spar with
 * each other, shake the trees, doze in the shade and drink at the pool.
 * The pictures of the species are loaded from Pokemon
 * Database, as on the catalog pages; the landscapes are drawn here.
 */
(function () {
  "use strict";

  var meadow = document.getElementById("meadow");
  var field = document.getElementById("runners");
  var canvas = document.getElementById("meadow-ground");
  var label = document.getElementById("meadow-scene");
  var data = JSON.parse(document.getElementById("runner-data").textContent);
  var catalog = window.STDPOKESIM_CATALOG; // ".../catalog_gen0.html"
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var runners = [];
  var paused = reduced;
  var pointer = null;
  var last = null;
  var MAX = 30;
  var PIXEL = 3; // the size of one pixel of the ground, in CSS pixels
  var TREELINE = 34; // the strip at the back that nobody walks on
  var SCENE_SECONDS = 45; // how long each landscape stays
  var pond = null; // the ellipse that everybody walks around
  var props = []; // the trees, rocks or cacti that stand in the field

  function random(a, b) {
    return a + Math.random() * (b - a);
  }

  /* The ground ------------------------------------------------------------ */

  // The landscapes: the colours of the ground, of the path that winds across
  // it, of the pool, and of what grows on it and stands along the back, and
  // the types of the species that feel at home there.
  var SCENES = [
    {
      name: "meadow",
      ground: ["#7ec86a", "#78c264"],
      path: ["#d9c58f", "#e6d5a3", "#b9a36f", "#cdb783"],
      pool: ["#5aa350", "#8fd0ea", "#6dbbe0", "#d8f1fb"],
      tuft: ["#5aa350", "#8fd47a"],
      dots: ["#fff6f0", "#f7c948", "#f29ac0"],
      dotCentre: "#e8a13a",
      back: "tree",
      backColours: ["#2f6b3a", "#3f8748", "#58a65a", "#7a5a36"],
      types: ["Grass", "Normal", "Bug", "Flying", "Fairy", "Electric", "Poison"],
    },
    {
      name: "ice field",
      ground: ["#eaf4fb", "#e0eef8"],
      path: ["#b5d8ee", "#c9e6f6", "#9cc4de", "#ffffff"],
      pool: ["#c2dcec", "#a8d8f0", "#8ec9ea", "#ffffff"],
      tuft: ["#c3d9e8", "#ffffff"],
      dots: ["#ffffff", "#bfe6fb", "#d7e3f4"],
      dotCentre: "#8ec9ea",
      back: "tree",
      backColours: ["#2c5a5e", "#3d7a78", "#f4fbff", "#6b5a48"],
      types: ["Ice", "Water", "Steel", "Psychic", "Ghost"],
    },
    {
      name: "volcano",
      ground: ["#57433f", "#4f3c39"],
      path: ["#2f2422", "#3a2c29", "#201817", "#e8622a"],
      pool: ["#2a1c1a", "#f6a13a", "#e8522a", "#ffe08a"],
      tuft: ["#3a2c29", "#7a5f58"],
      dots: ["#f6a13a", "#e8522a", "#ffd166"],
      dotCentre: "#fff2b0",
      back: "rock",
      backColours: ["#241a19", "#3a2c29", "#e8522a", "#f6a13a"],
      types: ["Fire", "Rock", "Dragon", "Ground", "Dark", "Fighting"],
    },
    {
      name: "desert",
      ground: ["#ecd9a0", "#e6d195"],
      path: ["#d8bf80", "#f3e4b4", "#c2a868", "#cbb074"],
      pool: ["#6aa84f", "#8fd0ea", "#5fb3da", "#d8f1fb"],
      tuft: ["#b89d5c", "#d9c078"],
      dots: ["#c9b27a", "#a98f55", "#f6efd4"],
      dotCentre: "#8d7646",
      back: "cactus",
      backColours: ["#2f7d4a", "#46a060", "#7cc98a", "#d9c078"],
      types: ["Ground", "Rock", "Fire", "Bug", "Poison", "Steel", "Normal"],
    },
  ];
  var scene = SCENES[0];

  // A small repeatable generator, so that a landscape looks the same every
  // time it comes round and when the window is resized.
  function generator(seed) {
    return function () {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  }

  function drawGround() {
    var width = Math.ceil(meadow.clientWidth / PIXEL);
    var height = Math.ceil(meadow.clientHeight / PIXEL);
    var rand = generator(151 + SCENES.indexOf(scene));
    var ctx = canvas.getContext("2d");
    var x, y, j;
    canvas.width = width;
    canvas.height = height;
    meadow.style.backgroundColor = scene.ground[0];

    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(Math.round(x), Math.round(y), w || 1, h || 1);
    }

    // The ground, in a faint check like a tiled map.
    for (y = 0; y < height; y += 8) {
      for (x = 0; x < width; x += 8) {
        px(scene.ground[((x + y) / 8) % 2], x, y, 8, 8);
      }
    }
    // A path that winds across the field.
    var path = [];
    for (x = 0; x < width; x++) {
      var centre = height * 0.64 + Math.sin(x / 23) * 6 + Math.sin(x / 9) * 1.5;
      path.push(centre);
      px(scene.path[0], x, centre - 4, 1, 9);
      px(scene.path[1], x, centre - 3, 1, 6);
      px(scene.path[2], x, centre + 5);
    }
    for (j = 0; j < width / 3; j++) {
      x = Math.floor(rand() * width);
      px(scene.path[3], x, path[x] - 2 + Math.floor(rand() * 5));
    }
    // A pool: water, ice or lava.
    var cx = Math.round(width * 0.8);
    var cy = Math.round(height * 0.34);
    var rx = Math.min(28, Math.round(width * 0.09));
    var ry = 10;
    pond = { x: cx * PIXEL, y: cy * PIXEL, rx: (rx + 4) * PIXEL, ry: (ry + 5) * PIXEL };
    for (y = -ry - 1; y <= ry + 1; y++) {
      for (x = -rx - 1; x <= rx + 1; x++) {
        var d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
        if (d <= 1.25) {
          px(scene.pool[d > 1 ? 0 : d > 0.8 ? 1 : 2], cx + x, cy + y);
        }
      }
    }
    for (j = 0; j < 7; j++) {
      px(scene.pool[3], cx - rx * 0.6 + rand() * rx * 1.2, cy - 4 + rand() * 8, 3, 1);
    }
    // Tufts and small bright things (flowers, crystals, embers, pebbles),
    // away from the path and the pool.
    function clear(x, y) {
      var dx = (x - cx) / (rx + 3);
      var dy = (y - cy) / (ry + 3);
      return Math.abs(y - path[Math.max(0, Math.min(width - 1, x))]) > 8 && dx * dx + dy * dy > 1;
    }
    for (j = 0; j < (width * height) / 55; j++) {
      x = Math.floor(rand() * width);
      y = 12 + Math.floor(rand() * (height - 14));
      if (clear(x, y)) {
        px(scene.tuft[0], x, y, 1, 2);
        px(scene.tuft[0], x + 2, y, 1, 2);
        px(scene.tuft[1], x + 1, y + 1);
      }
    }
    for (j = 0; j < (width * height) / 260; j++) {
      x = Math.floor(rand() * width);
      y = 14 + Math.floor(rand() * (height - 17));
      var dot = scene.dots[Math.floor(rand() * scene.dots.length)];
      if (clear(x, y)) {
        px(dot, x - 1, y, 3, 1);
        px(dot, x, y - 1, 1, 3);
        px(scene.dotCentre, x, y);
      }
    }
    // What stands along the back: trees, rocks or cacti.
    var c = scene.backColours;
    for (x = -3; x < width; x += 11) {
      var top = Math.floor(rand() * 3);
      if (scene.back === "tree") {
        px(c[0], x, top, 12, 9);
        px(c[1], x + 1, top - 1, 10, 9);
        px(c[2], x + 2, top, 5, 3);
        px(c[0], x + 1, top + 8, 10, 1);
        px(c[3], x + 5, top + 9, 2, 2);
      } else if (scene.back === "rock") {
        // A dark cone, and now and then one that glows at the top.
        px(c[0], x, top + 6, 12, 5);
        px(c[1], x + 1, top + 3, 10, 5);
        px(c[1], x + 3, top, 6, 4);
        px(c[0], x + 2, top + 10, 10, 1);
        if (rand() < 0.4) {
          px(c[2], x + 4, top, 4, 1);
          px(c[3], x + 5, top + 1, 2, 2);
        }
      } else {
        // A cactus, on a low dune.
        px(c[3], x - 1, top + 9, 13, 3);
        if (rand() < 0.7) {
          px(c[0], x + 4, top, 4, 10);
          px(c[1], x + 5, top, 2, 10);
          px(c[0], x + 1, top + 3, 2, 4);
          px(c[0], x + 2, top + 6, 3, 2);
          px(c[0], x + 9, top + 2, 2, 4);
          px(c[0], x + 7, top + 5, 3, 2);
          px(c[2], x + 5, top + 1, 1, 3);
        }
      }
    }
  }

  // The things that stand in the field, which the species walk around and
  // sometimes go up to. Each is a little canvas of its own, so that it can
  // be in front of one species and behind another, and can be shaken.
  function placeProps() {
    var width = field.clientWidth;
    var height = field.clientHeight;
    var spots = [[0.1, 0.5], [0.33, 0.93], [0.55, 0.42], [0.95, 0.85], [0.7, 0.97]];
    var c = scene.backColours;
    props.forEach(function (prop) {
      field.removeChild(prop.el);
    });
    props = [];
    spots.slice(0, width < 600 ? 3 : 5).forEach(function (spot) {
      var el = document.createElement("canvas");
      var ctx = el.getContext("2d");
      el.width = 16;
      el.height = 20;
      el.className = "prop";
      function px(colour, x, y, w, h) {
        ctx.fillStyle = colour;
        ctx.fillRect(x, y, w, h);
      }
      px("rgba(20, 40, 30, 0.3)", 2, 18, 12, 2);
      if (scene.back === "tree") {
        px(c[3], 7, 13, 2, 6);
        px(c[0], 1, 3, 14, 11);
        px(c[1], 2, 1, 12, 12);
        px(c[2], 3, 2, 6, 4);
        px(c[2], 10, 7, 3, 2);
        px(c[0], 4, 9, 2, 2);
      } else if (scene.back === "rock") {
        px(c[0], 1, 10, 14, 9);
        px(c[1], 2, 7, 12, 10);
        px(c[1], 5, 4, 6, 4);
        px(c[2], 6, 9, 1, 4);
        px(c[3], 7, 11, 1, 3);
        px(c[0], 10, 8, 3, 1);
      } else {
        px(c[0], 6, 2, 4, 17);
        px(c[1], 7, 2, 2, 17);
        px(c[0], 2, 6, 2, 6);
        px(c[0], 3, 10, 4, 2);
        px(c[0], 12, 4, 2, 6);
        px(c[0], 9, 8, 4, 2);
        px(c[2], 7, 3, 1, 5);
      }
      var x = Math.round(spot[0] * width);
      var y = Math.round(Math.max(TREELINE + 70, spot[1] * height));
      el.style.transform = "translate3d(" + x + "px," + y + "px,0)";
      el.style.zIndex = String(y);
      field.appendChild(el);
      props.push({ x: x, y: y, el: el });
    });
  }

  // Change the landscape, with a short fade. The species that are out stay
  // for a while and then drift off, and the ones that replace them suit the
  // new landscape.
  function changeScene() {
    scene = SCENES[(SCENES.indexOf(scene) + 1) % SCENES.length];
    canvas.style.opacity = "0";
    window.setTimeout(function () {
      drawGround();
      placeProps();
      canvas.style.opacity = "1";
      label.textContent = scene.name;
    }, reduced ? 0 : 450);
    runners.forEach(function (runner) {
      runner.restless = true;
    });
  }

  /* The species ----------------------------------------------------------- */

  function href(entry) {
    return (
      catalog.replace("catalog_gen0", "catalog_gen" + entry[2]) +
      "#sec_catalog_" + entry[1].toLowerCase()
    );
  }

  // Each one is a link. The outer element moves, and the body inside it
  // bobs and turns around, so that the name tag is never mirrored.
  function makeRunner() {
    var el = document.createElement("a");
    el.className = "runner";
    el.innerHTML =
      '<span class="tag"></span><span class="emote"></span><span class="shadow"></span>' +
      '<span class="body"><img alt=""></span>';
    var runner = {
      el: el,
      body: el.querySelector(".body"),
      tag: el.querySelector(".tag"),
      bubble: el.querySelector(".emote"),
      img: el.querySelector("img"),
    };
    runner.img.addEventListener("error", function () {
      assign(runner);
    });
    field.appendChild(el);
    return runner;
  }

  // Most of the time, a species whose type suits the landscape.
  function choose() {
    for (var attempt = 0; attempt < 40; attempt++) {
      var entry = data[Math.floor(Math.random() * data.length)];
      if (attempt >= 30 || scene.types.indexOf(entry[4]) >= 0 || Math.random() < 0.06) {
        return entry;
      }
    }
  }

  function assign(runner) {
    var entry = choose();
    runner.img.src = entry[3];
    runner.img.alt = entry[0];
    runner.tag.textContent = entry[0] + " · " + entry[1];
    runner.el.href = href(entry);
    runner.el.setAttribute("aria-label", entry[0] + ", catalog entry " + entry[1]);
  }

  // A little speech bubble: "!", a note, "Zzz".
  function emote(runner, text, seconds) {
    runner.bubble.textContent = text;
    runner.bubble.className = "emote on";
    runner.emoteTime = seconds;
  }

  function inPond(x, y, margin) {
    var dx = (x - pond.x) / (pond.rx + margin);
    var dy = (y - pond.y) / (pond.ry + margin);
    return dx * dx + dy * dy < 1;
  }

  function clamp(x, y) {
    return {
      x: Math.max(30, Math.min(field.clientWidth - 30, x)),
      y: Math.max(TREELINE + 34, Math.min(field.clientHeight - 6, y)),
    };
  }

  // Somewhere to stand: on the ground, in front of the back row, out of the
  // pool.
  function somewhere(nearX, nearY, reach) {
    var width = field.clientWidth;
    var height = field.clientHeight;
    for (var attempt = 0; attempt < 20; attempt++) {
      var spot = clamp(
        nearX === null ? random(30, width - 30) : nearX + random(-reach, reach),
        nearY === null ? random(TREELINE + 34, height - 6) : nearY + random(-reach, reach) * 0.5
      );
      if (!inPond(spot.x, spot.y, 12)) {
        return spot;
      }
    }
    return { x: 40, y: height - 10 };
  }

  function walkTo(runner, x, y, pace) {
    runner.tx = x;
    runner.ty = y;
    runner.pace = pace;
    runner.idle = 0;
  }

  function wander(runner) {
    // Mostly a short stroll, and now and then a walk across the field.
    var reach = Math.random() < 0.25 ? 420 : 130;
    var target = somewhere(runner.x, runner.y, reach);
    runner.mode = "walk";
    runner.then = null;
    walkTo(runner, target.x, target.y, random(26, 46));
  }

  function enter(runner, anywhere) {
    var width = field.clientWidth;
    assign(runner);
    var spot = somewhere(null, null, 0);
    runner.x = anywhere ? spot.x : Math.random() < 0.5 ? -50 : width + 50;
    runner.y = spot.y;
    runner.vx = 0;
    runner.vy = 0;
    runner.facing = Math.random() < 0.5 ? -1 : 1;
    runner.step = 0;
    runner.hop = 0;
    runner.hops = 0;
    runner.scare = 0;
    runner.restless = false;
    runner.partner = null;
    runner.emoteTime = 0;
    runner.bubble.className = "emote";
    wander(runner);
    if (anywhere) {
      runner.mode = "idle";
      runner.idle = random(0, 3);
    }
  }

  /* Things to do ---------------------------------------------------------- */

  // Go up to a tree (or rock, or cactus) and shake it, or doze beside it.
  function visitProp(runner) {
    var prop = props[Math.floor(Math.random() * props.length)];
    var side = runner.x < prop.x ? -1 : 1;
    runner.mode = "walk";
    walkTo(runner, prop.x + side * 30, prop.y + 5, random(34, 50));
    runner.then = function () {
      runner.facing = -side;
      runner.mode = "idle";
      if (Math.random() < 0.55) {
        runner.hops = 3;
        runner.idle = 2.2;
        emote(runner, "!", 1.2);
        prop.el.classList.remove("shake");
        void prop.el.offsetWidth; // so that the shake starts again
        prop.el.classList.add("shake");
      } else {
        runner.idle = random(5, 8);
        emote(runner, "Zzz", runner.idle - 0.5);
      }
    };
  }

  // Go to the edge of the pool for a drink.
  function visitPond(runner) {
    var side = runner.x < pond.x ? -1 : 1;
    var spot = clamp(pond.x + side * (pond.rx + 16), pond.y + random(0, 14));
    runner.mode = "walk";
    walkTo(runner, spot.x, spot.y, random(34, 50));
    runner.then = function () {
      runner.facing = -side;
      runner.mode = "idle";
      runner.idle = random(2.5, 4);
      emote(runner, "\u266a", 2);
    };
  }

  function free(runner) {
    return runner.partner === null && !runner.leaving && runner.scare <= 0 &&
      (runner.mode === "idle" || (runner.mode === "walk" && runner.then === null));
  }

  // Find somebody nearby who is not busy, and play tag or have a scrap.
  function pairUp(runner) {
    var best = null;
    var bestGap = 320;
    runners.forEach(function (other) {
      var gap = Math.abs(other.x - runner.x) + Math.abs(other.y - runner.y) * 2;
      if (other !== runner && free(other) && gap < bestGap) {
        best = other;
        bestGap = gap;
      }
    });
    if (best === null) {
      return false;
    }
    var spar = Math.random() < 0.5;
    var middle = clamp((runner.x + best.x) / 2, (runner.y + best.y) / 2);
    var left = runner.x < best.x ? runner : best;
    [runner, best].forEach(function (one) {
      one.partner = one === runner ? best : runner;
      one.mode = spar ? "spar" : "play";
      one.then = null;
      one.pairTime = spar ? random(5, 7) : random(6, 9);
      one.beat = 0.8;
      one.it = one === runner; // the one who chases, or who strikes next
      if (spar) {
        walkTo(one, middle.x + (one === left ? -36 : 36), middle.y, 55);
        emote(one, "!", 1);
      } else {
        emote(one, "\u266a", 1.5);
      }
    });
    return true;
  }

  function unpair(runner, how) {
    var other = runner.partner;
    [runner, other].forEach(function (one) {
      if (one !== null) {
        one.partner = null;
        wander(one);
      }
    });
    if (how === "spar" && other !== null) {
      // One of them has had enough, and the other is pleased with itself.
      var loser = Math.random() < 0.5 ? runner : other;
      var winner = loser === runner ? other : runner;
      var away = somewhere(loser.x + (loser.x < winner.x ? -220 : 220), loser.y, 60);
      walkTo(loser, away.x, away.y, 70);
      emote(loser, "\u2026", 1.5);
      winner.mode = "idle";
      winner.idle = 2;
      winner.hops = 2;
      emote(winner, "\u266a", 1.5);
    }
  }

  function decide(runner) {
    var width = field.clientWidth;
    var r = Math.random();
    if (r < (runner.restless ? 0.6 : 0.07)) {
      // Wander off, and let another species take its place.
      runner.leaving = true;
      runner.mode = "walk";
      runner.then = null;
      walkTo(runner, runner.x < width / 2 ? -60 : width + 60, runner.y, random(40, 55));
    } else if (r < 0.3 && props.length > 0) {
      visitProp(runner);
    } else if (r < 0.4) {
      visitPond(runner);
    } else if (r < 0.7 && pairUp(runner)) {
      return;
    } else {
      wander(runner);
    }
  }

  // Playing tag: the one who is "it" runs after the other, who runs from
  // spot to spot, and when it catches up they swap.
  function play(runner, dt) {
    var other = runner.partner;
    var dx = other.x - runner.x;
    var dy = other.y - runner.y;
    var gap = Math.sqrt(dx * dx + dy * dy);
    if (runner.it) {
      walkTo(runner, other.x, other.y, 78);
      if (gap < 40 && runner.beat <= 0) {
        runner.it = false;
        other.it = true;
        runner.beat = other.beat = 0.9;
        runner.hop = 1;
        emote(runner, "!", 0.6);
        var spot = somewhere(runner.x - dx * 3, runner.y - dy * 3, 80);
        walkTo(runner, spot.x, spot.y, 85);
      }
    } else {
      var tx = runner.tx - runner.x;
      var ty = runner.ty - runner.y;
      if (tx * tx + ty * ty < 100) {
        var next = somewhere(runner.x, runner.y, 170);
        walkTo(runner, next.x, next.y, 85);
      }
    }
  }

  // Sparring: they square up, and take turns to lunge at each other.
  function spar(runner, dt) {
    var other = runner.partner;
    var dx = runner.tx - runner.x;
    var dy = runner.ty - runner.y;
    var side = other.x > runner.x ? 1 : -1;
    if (dx * dx + dy * dy > 30 * 30 || Math.abs(other.tx - other.x) > 30) {
      return; // still squaring up
    }
    runner.facing = side;
    if (runner.it && runner.beat <= 0) {
      runner.vx = side * 170;
      runner.hop = 0.6;
      other.vx = side * 120;
      other.hop = 1;
      emote(other, "\u2736", 0.35);
      runner.it = false;
      other.it = true;
      runner.beat = other.beat = random(0.55, 0.95);
    }
  }

  function draw(runner) {
    var speed = Math.sqrt(runner.vx * runner.vx + runner.vy * runner.vy);
    // Two small steps for each stride, snapped to whole pixels.
    var bob = speed > 4 ? Math.round(Math.abs(Math.sin(runner.step)) * 2) : 0;
    var hop = runner.hop > 0 ? Math.round(Math.sin(runner.hop * Math.PI) * 9) : 0;
    runner.el.style.transform =
      "translate3d(" + Math.round(runner.x) + "px," + Math.round(runner.y) + "px,0)";
    runner.el.style.zIndex = String(Math.round(runner.y));
    // The pictures face left, so they are mirrored when walking right.
    runner.body.style.transform =
      "translateY(" + -(bob + hop) + "px) scaleX(" + (runner.facing > 0 ? -1 : 1) + ")";
  }

  function step(runner, dt) {
    var wantX = 0;
    var wantY = 0;
    var j;

    if (pointer !== null) {
      var px = runner.x - pointer.x;
      var py = runner.y - 30 - pointer.y;
      var near = Math.sqrt(px * px + py * py);
      if (near < 70 && near > 26) {
        // Something is coming: back away, then carry on from there.
        runner.scare = 0.5;
        runner.awayX = px / near;
        runner.awayY = py / near;
        if (runner.partner !== null) {
          unpair(runner, "scare");
        }
      }
    }
    if (runner.hop > 0) {
      runner.hop = Math.max(0, runner.hop - dt * 2.6);
    } else if (runner.hops > 0) {
      runner.hops -= 1;
      runner.hop = 1;
    }
    if (runner.emoteTime > 0) {
      runner.emoteTime -= dt;
      if (runner.emoteTime <= 0) {
        runner.bubble.className = "emote";
      }
    }
    if (runner.partner !== null) {
      runner.beat -= dt;
      runner.pairTime -= dt;
      if (runner.pairTime <= 0) {
        unpair(runner, runner.mode);
      } else if (runner.mode === "play") {
        play(runner, dt);
      } else {
        spar(runner, dt);
      }
    }

    if (runner.scare > 0) {
      runner.scare -= dt;
      wantX = runner.awayX * 95;
      wantY = runner.awayY * 60;
      if (runner.scare <= 0) {
        wander(runner);
      }
    } else if (runner.mode === "idle") {
      // Standing about. Now and then a little jump on the spot.
      runner.idle -= dt;
      if (runner.hop === 0 && runner.emoteTime <= 0 && Math.random() < dt * 0.12) {
        runner.hop = 1;
      }
      if (runner.idle <= 0) {
        decide(runner);
      }
    } else {
      var dx = runner.tx - runner.x;
      var dy = runner.ty - runner.y;
      var distance = Math.sqrt(dx * dx + dy * dy);
      if (distance < 3 && runner.partner === null) {
        if (runner.leaving) {
          runner.leaving = false;
          enter(runner, false);
          return;
        }
        if (runner.then !== null) {
          var then = runner.then;
          runner.then = null;
          then();
        } else {
          runner.mode = "idle";
          runner.idle = random(1, 4.5);
        }
      } else if (distance >= 3) {
        // Slow down on arrival.
        var pace = runner.pace * Math.min(1, 0.35 + distance / 40);
        wantX = (dx / distance) * pace;
        wantY = (dy / distance) * pace;
      }
    }

    // Keep out of the pool, round the trees, and off each other's toes.
    if (!runner.leaving && inPond(runner.x, runner.y, 10)) {
      var ox = runner.x - pond.x;
      var oy = runner.y - pond.y;
      var o = Math.sqrt(ox * ox + oy * oy) || 1;
      wantX += (ox / o) * 60;
      wantY += (oy / o) * 60;
    }
    for (j = 0; j < props.length; j++) {
      var qx = runner.x - props[j].x;
      var qy = (runner.y - props[j].y) * 2.5;
      var q = Math.sqrt(qx * qx + qy * qy);
      if (q < 24 && q > 0.01) {
        wantX += (qx / q) * (24 - q) * 4;
        wantY += (qy / q) * (24 - q) * 2;
      }
    }
    for (j = 0; j < runners.length; j++) {
      var other = runners[j];
      if (other !== runner) {
        var sx = runner.x - other.x;
        var sy = (runner.y - other.y) * 2;
        var gap = Math.sqrt(sx * sx + sy * sy);
        if (gap < 44 && gap > 0.01) {
          var push = (44 - gap) * 1.2;
          wantX += (sx / gap) * push;
          wantY += (sy / gap) * push * 0.5;
        }
      }
    }

    // Ease towards the wanted velocity, so that nobody starts, stops or
    // turns in an instant.
    var ease = Math.min(1, dt * 5);
    runner.vx += (wantX - runner.vx) * ease;
    runner.vy += (wantY - runner.vy) * ease;
    runner.x += runner.vx * dt;
    runner.y += runner.vy * dt;
    if (!runner.leaving) {
      runner.y = Math.max(TREELINE + 30, Math.min(field.clientHeight - 4, runner.y));
    }
    var speed = Math.sqrt(runner.vx * runner.vx + runner.vy * runner.vy);
    runner.step += speed * dt * 0.33;
    if (Math.abs(runner.vx) > 7 && runner.mode !== "spar") {
      runner.facing = runner.vx > 0 ? 1 : -1;
    }
    draw(runner);
  }

  var sceneAge = 0;

  function frame(now) {
    if (last !== null && !paused) {
      var dt = Math.min((now - last) / 1000, 0.05);
      sceneAge += dt;
      if (sceneAge > SCENE_SECONDS) {
        sceneAge = 0;
        changeScene();
      }
      for (var j = 0; j < runners.length; j++) {
        step(runners[j], dt);
      }
    }
    last = now;
    window.requestAnimationFrame(frame);
  }

  function release(count) {
    for (var j = 0; j < count && runners.length < MAX; j++) {
      var runner = makeRunner();
      enter(runner, true);
      draw(runner);
      runners.push(runner);
    }
  }

  function recall(count) {
    for (var j = 0; j < count && runners.length > 0; j++) {
      var gone = runners.pop();
      if (gone.partner !== null) {
        unpair(gone, "gone");
      }
      field.removeChild(gone.el);
    }
  }

  meadow.addEventListener("pointermove", function (event) {
    var box = field.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  });
  meadow.addEventListener("pointerleave", function () {
    pointer = null;
  });
  document.getElementById("more").addEventListener("click", function () {
    release(5);
  });
  document.getElementById("fewer").addEventListener("click", function () {
    recall(5);
  });
  var pause = document.getElementById("pause");
  function showPaused() {
    pause.textContent = paused ? "Play" : "Pause";
    pause.setAttribute("aria-pressed", String(paused));
  }
  pause.addEventListener("click", function () {
    paused = !paused;
    showPaused();
  });
  document.addEventListener("visibilitychange", function () {
    last = null;
  });
  var resizing = null;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizing);
    resizing = window.setTimeout(function () {
      drawGround();
      placeProps();
    }, 150);
  });

  document.getElementById("scenery").addEventListener("click", function () {
    changeScene();
    sceneAge = 0;
  });
  // Start somewhere different on each visit.
  scene = SCENES[Math.floor(Math.random() * SCENES.length)];
  label.textContent = scene.name;
  drawGround();
  placeProps();
  release(field.clientWidth < 600 ? 6 : 12);
  showPaused();
  window.requestAnimationFrame(frame);
})();

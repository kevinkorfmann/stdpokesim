/*
 * The field on the front page of the stdpokesim documentation: a window on
 * a pixel-art world without edges, in which species from the catalog wander
 * about in the way that characters do in a top-down game. The arrow keys
 * (or W, A, S and D) walk a field researcher across it, and the window follows. The
 * land changes as you go, from meadow to ice field, desert or volcano, and
 * the species that turn up are ones whose type suits where you are. Each
 * has a character that goes with its type: the shy run from you, the
 * curious tag along, the bold give you a shove, and some hunt others that
 * their type has the better of, which run for it. They get tired, thirsty
 * and hungry, keep with their own kind, and fly over water if they can.
 * They do not all walk, either: some hop, waddle, slither, roll, float,
 * dash, burrow under the ground or blink from one place to another.
 * Most of them sleep by night, when others come out; they go down to the
 * bed of the sea at low tide, make off with a cheese that is left lying,
 * swim along with a boat, gather round a piano, remember a ball that was
 * thrown near them, and take to (or keep clear of) the one that walks with
 * him, by its type.
 * They do more than walk: they play tag and spar with each other, shake the
 * trees, doze in the shade, drink at the pools and, if they are Water
 * types, swim in them. Clicking one throws a ball at it, and what you catch
 * goes into the bag in the corner, where each is a link to its catalog
 * entry. The bag opens: any one of them in it can be picked to walk at his
 * heels, with a glow about it to show whose it is.
 *
 * There is water of several kinds: still lakes, the sea, which has waves
 * and a tide that leaves its bed dry to walk on at low water, cold water
 * with floes in the ice field, and lava. On all but the lava he takes a
 * boat, which is there when he steps off the shore.
 *
 * Paths cross the land from west to east and from north to south, with
 * houses along them, and he walks a little faster on a path.
 *
 * The world is not stored anywhere: what is at a place is worked out from
 * its coordinates, so it is the same every time you come back to it. The
 * pictures of the species are loaded from Pokemon Database, as on the
 * catalog pages; the land is drawn here.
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
  var player = null;
  var paused = reduced;
  var pointer = null;
  var last = null;
  var MAX = 30;
  var PIXEL = 3; // the size of one pixel of the land, in CSS pixels
  var TILE = 8; // the size of one tile of the land, in its own pixels
  var cam = { x: 0, y: 0 }; // the top left corner of the window on the world
  var pools = []; // the pools near the window, which everybody walks around
  var props = []; // the trees, rocks and cacti near the window
  var propElements = {};
  var keys = {};
  var stick = { x: 0, y: 0 }; // the stick of a touch screen: -1 to 1 each way
  var active = false; // whether the keys are ours: the field has the focus
  var idleTime = 0; // how long since the keys were last used
  var balls = []; // the balls in the air
  var items = []; // the balls on the ground near the window
  var bag = []; // what has been caught: the newest first
  var bagElement = document.getElementById("meadow-bag");
  var hud = document.getElementById("meadow-hud");
  var STORE = "stdpokesim-game";
  var START_BALLS = 10;
  var PLAYER_NAME = "Thomas"; // what the tag over the player says
  // What is kept between visits: where the player is, the balls in hand,
  // what has been caught, the items picked up and the houses called at.
  var state = {
    x: null, y: null, balls: START_BALLS, health: 100, caught: [], taken: {}, houses: {},
    cheese: 0, buddy: null,
    errand: null, done: 0, lands: {}, stamps: {}, xp: {}, pearls: 0, tut: 0, sound: false,
  };
  var buddy = null; // the one of his own that walks with him
  var clock = 0;
  var saveTime = 0;

  function random(a, b) {
    return a + Math.random() * (b - a);
  }

  /* The world -------------------------------------------------------------- */

  // The kinds of land: the colours of the ground, of the path, of the pools
  // and of what grows and stands there, and the types of the species that
  // feel at home.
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

  // A number between 0 and 1 for a point of a grid, always the same.
  function hash(x, y, salt) {
    var n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt, 2147483629);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  // The same, varying smoothly from place to place.
  function noise(x, y, salt) {
    var ix = Math.floor(x);
    var iy = Math.floor(y);
    var fx = x - ix;
    var fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    var top = hash(ix, iy, salt) * (1 - fx) + hash(ix + 1, iy, salt) * fx;
    var bottom = hash(ix, iy + 1, salt) * (1 - fx) + hash(ix + 1, iy + 1, salt) * fx;
    return top * (1 - fy) + bottom * fy;
  }

  // The land at a place (in the pixels of the land). The kinds are in order
  // from cold to hot, so that ice borders meadow, meadow borders desert and
  // desert borders the volcano. A place near the start is always meadow.
  var ORDER = [1, 0, 3, 2]; // ice field, meadow, desert, volcano
  function climate(x, y) {
    var n = noise(x / 420, y / 420, 1) * 0.75 + noise(x / 130, y / 130, 2) * 0.25;
    n = (n - 0.5) * 2.1 + 0.5;
    var home = Math.max(0, 1 - Math.sqrt(x * x + y * y) / 260);
    return n * (1 - home) + 0.4 * home;
  }
  function landAt(x, y, ragged) {
    var n = climate(x, y) + (ragged || 0);
    return SCENES[ORDER[n < 0.27 ? 0 : n < 0.52 ? 1 : n < 0.76 ? 2 : 3]];
  }

  // The water, tile by tile. There is none around the start. How deep a
  // tile is under the highest water: nothing, or less, is dry land.
  var SHORE = 0.69;
  function lakeDepth(i, j) {
    var x = i * TILE;
    var y = j * TILE;
    if (x * x + y * y <= 170 * 170) {
      return -1;
    }
    var depth = noise(x / 300, y / 300, 30) - SHORE;
    // Far out there are islets, which only a boat gets to.
    if (depth > 0.115 && noise(x / 64, y / 64, 34) > 0.74) {
      return ISLET;
    }
    return depth;
  }
  var ISLET = -0.5;
  function isletAt(x, y) {
    return lakeDepth(Math.floor(x / PIXEL / TILE), Math.floor(y / PIXEL / TILE)) === ISLET;
  }
  // Whether a tile is ever under water. What stands on the land (trees,
  // houses, cheeses) keeps above this mark, and the bridges span it.
  function lakeTile(i, j) {
    return lakeDepth(i, j) > 0;
  }
  // It is not all one kind of water: lava where the land is volcano, cold
  // water with floes in the ice field, and elsewhere either a still lake
  // or the sea, which has waves and a tide.
  function waterKind(i, j) {
    var x = i * TILE + 4;
    var y = j * TILE + 4;
    var name = landAt(x, y).name;
    return name === "volcano" ? "lava" : name === "ice field" ? "ice"
      : noise(x / 520, y / 520, 33) > 0.46 ? "sea" : "lake";
  }
  // The tide: the sea goes out and comes in again, once every TIDE
  // seconds, and at low water a strip of its bed is left dry to walk on.
  var TIDE = 110;
  var EBB = 0.09; // how much of the depth goes at low water
  var ebb = 0; // how far out it is now
  var seaSeen = -100; // when there was last sea in the window
  function turnTide() {
    ebb = EBB * 0.5 * (1 - Math.cos(clock * 2 * Math.PI / TIDE));
  }
  function flooded(depth, kind, i, j) {
    return depth > 0 && (kind !== "sea" || depth > ebb + (hash(i, j, 44) - 0.5) * 0.012);
  }
  // The kind of water at a place (in CSS pixels), if it is under water now
  // and no bridge crosses it there.
  function lakeAt(x, y) {
    var lx = x / PIXEL;
    var ly = y / PIXEL;
    var i = Math.floor(lx / TILE);
    var j = Math.floor(ly / TILE);
    var depth = lakeDepth(i, j);
    if (depth <= 0 || pathGap(lx, ly) <= 5) {
      return null;
    }
    var kind = waterKind(i, j);
    return flooded(depth, kind, i, j) ? kind : null;
  }
  // He can take the boat out on any of it but the lava.
  function sailable(x, y) {
    var kind = lakeAt(x, y);
    return kind !== null && kind !== "lava";
  }

  // The paths wind across the world: some from west to east, one below the
  // other, and some from north to south, so that they cross. The first of
  // them is the one that he starts on.
  var ROW = 340; // from one path to the next one south of it
  var COL = 460; // and to the next one east of it
  function roadY(x, r) {
    return Math.sin(x / 23 + r * 1.7) * 6 + Math.sin(x / 9) * 1.5 +
      Math.sin(x / 150 + r * 2.3) * 45 + 20 + r * ROW;
  }
  function roadX(y, c) {
    return Math.sin(y / 21 + c * 1.3) * 6 + Math.sin(y / 8) * 1.5 +
      Math.sin(y / 130 + c * 2.9) * 40 + 70 + c * COL;
  }
  function pathY(x) {
    return roadY(x, 0);
  }
  // How far a place is from the nearest path that runs east, from the
  // nearest that runs south, and from the nearest of either.
  function rowGap(x, y) {
    var r = Math.round((y - 20) / ROW);
    return Math.min(Math.abs(y - roadY(x, r - 1)), Math.abs(y - roadY(x, r)),
      Math.abs(y - roadY(x, r + 1)));
  }
  function colGap(x, y) {
    var c = Math.round((x - 70) / COL);
    return Math.min(Math.abs(x - roadX(y, c - 1)), Math.abs(x - roadX(y, c)),
      Math.abs(x - roadX(y, c + 1)));
  }
  function pathGap(x, y) {
    return Math.min(rowGap(x, y), colGap(x, y));
  }

  // The pools and the things that stand in a region of the world, one
  // candidate for each cell of a grid.
  var POOL_CELL = 210;
  var PROP_CELL = 54;
  function poolIn(i, j) {
    if (hash(i, j, 7) > 0.5) {
      return null;
    }
    var pool = {
      x: Math.round((i + 0.25 + 0.5 * hash(i, j, 8)) * POOL_CELL),
      y: Math.round((j + 0.25 + 0.5 * hash(i, j, 9)) * POOL_CELL),
      rx: Math.round(16 + 12 * hash(i, j, 10)),
      ry: Math.round(7 + 4 * hash(i, j, 11)),
    };
    if (rowGap(pool.x, pool.y) < pool.ry + 14 || colGap(pool.x, pool.y) < pool.rx + 12 ||
        (i === 0 && j === 0)) {
      return null;
    }
    if (lakeTile(Math.floor(pool.x / TILE), Math.floor(pool.y / TILE))) {
      return null;
    }
    // Some pools have a wooden pier, from the west bank to the middle.
    pool.pier = hash(i, j, 21) < 0.55;
    return pool;
  }
  function inPool(pool, x, y, margin) {
    var dx = (x - pool.x) / (pool.rx + margin);
    var dy = (y - pool.y) / (pool.ry + margin);
    return dx * dx + dy * dy < 1;
  }
  function propIn(i, j) {
    if (hash(i, j, 12) > 0.3) {
      return null;
    }
    var x = Math.round((i + 0.2 + 0.6 * hash(i, j, 13)) * PROP_CELL);
    var y = Math.round((j + 0.2 + 0.6 * hash(i, j, 14)) * PROP_CELL);
    // The houses stand along the paths, as in a village, and are few and
    // far between anywhere else. Nothing stands on a path.
    var house = hash(i, j, 20) < (pathGap(x, y) < 50 ? 0.5 : 0.07) && !wooded(x, y);
    if (house ? rowGap(x, y - 10) < 19 || colGap(x, y) < 20
      : rowGap(x, y) < 12 || colGap(x, y) < 12) {
      return null;
    }
    if (x * x + y * y < 30 * 30) {
      return null;
    }
    for (var u = -1; u <= 1; u++) {
      for (var v = -1; v <= 1; v++) {
        if (lakeTile(Math.floor(x / TILE) + u, Math.floor(y / TILE) + v)) {
          return null;
        }
      }
    }
    var pi = Math.floor(x / POOL_CELL);
    var pj = Math.floor(y / POOL_CELL);
    for (var a = -1; a <= 1; a++) {
      for (var b = -1; b <= 1; b++) {
        var pool = poolIn(pi + a, pj + b);
        if (pool !== null && inPool(pool, x, y, 8)) {
          return null;
        }
      }
    }
    return {
      key: i + "," + j, x: x * PIXEL, y: y * PIXEL, land: landAt(x, y),
      house: house,
    };
  }

  // The woods and the fields. Where the trees grow at all, there are
  // woods here and there, with trees standing close together on a darker
  // floor; and in the open there are fields of long grass and of flowers
  // (of dry grass, in the desert). There are none around the start.
  var WOOD_FLOOR = { meadow: ["#63b05a", "#5daa55"], "ice field": ["#d3e4ee", "#cadde9"] };
  var LONG_GRASS = {
    meadow: ["#63b957", "#3f9440", "#a5e386"], desert: ["#e3cd8d", "#b0934f", "#f4e7b8"],
  };
  function wooded(x, y) {
    return noise(x / 150, y / 150, 50) > 0.6 && x * x + y * y > 190 * 190 &&
      landAt(x, y).back === "tree";
  }
  // 1 for long grass, 2 for flowers, 0 for neither.
  function fieldAt(x, y, land) {
    if (LONG_GRASS[land.name] === undefined || x * x + y * y < 120 * 120) {
      return 0;
    }
    if (noise(x / 80, y / 80, 60) > 0.66) {
      return 1;
    }
    return land.name === "meadow" && noise(x / 65, y / 65, 61) > 0.7 ? 2 : 0;
  }

  // How easy the going is at a place (in CSS pixels), as a share of his
  // usual pace: quickest on a path, slower over open ground, and slow
  // through the undergrowth of a wood or wading through long grass. So
  // the paths are the way to get anywhere, and the rest is for wandering.
  function footing(x, y) {
    var lx = x / PIXEL;
    var ly = y / PIXEL;
    if (pathGap(lx, ly) < 6) {
      return 1; // and a little more than that: see where he is moved
    }
    var land = landAt(lx, ly);
    if (WOOD_FLOOR[land.name] !== undefined && wooded(lx, ly)) {
      return 0.68;
    }
    var sown = fieldAt(lx, ly, land);
    return sown === 1 ? 0.58 : sown === 2 ? 0.8 : 0.88;
  }

  // What stands in each kind of land, and in its woods, with how much
  // room it takes up on the ground: one can pick a way between the trunks
  // of a wood, though not in a straight line, and brush past a bush.
  var KINDS = {
    meadow: ["oak", "oak", "pine", "birch", "apple", "great oak", "bush", "bush", "berry bush"],
    "ice field": ["fir", "fir", "bare tree", "snow bush", "great fir"],
    desert: ["cactus", "cactus", "palm", "scrub", "barrel cactus", "scrub"],
    volcano: ["rock", "rock", "charred tree", "spire"],
  };
  var WOODS = {
    meadow: ["oak", "pine", "pine", "birch", "great oak", "great pine", "bush"],
    "ice field": ["fir", "fir", "great fir", "great fir", "bare tree", "snow bush"],
  };
  var ROOM = { bush: 15, "berry bush": 15, "snow bush": 15, scrub: 14, "barrel cactus": 15 };
  function kindOf(prop) {
    var kinds = (prop.wood ? WOODS : KINDS)[prop.land.name];
    return kinds[Math.floor(hash(prop.x, prop.y, 54) * kinds.length)];
  }
  var WOOD_CELL = 21;
  function woodIn(i, j) {
    var x = Math.round((i + 0.15 + 0.7 * hash(i, j, 51)) * WOOD_CELL);
    var y = Math.round((j + 0.15 + 0.7 * hash(i, j, 52)) * WOOD_CELL);
    if (hash(i, j, 53) > 0.74 || !wooded(x, y) || rowGap(x, y) < 12 || colGap(x, y) < 12) {
      return null;
    }
    for (var u = -1; u <= 1; u++) {
      for (var v = -1; v <= 1; v++) {
        if (lakeTile(Math.floor(x / TILE) + u, Math.floor(y / TILE) + v)) {
          return null;
        }
      }
    }
    var pi = Math.floor(x / POOL_CELL);
    var pj = Math.floor(y / POOL_CELL);
    for (var a = -1; a <= 1; a++) {
      for (var b = -1; b <= 1; b++) {
        var pool = poolIn(pi + a, pj + b);
        if (pool !== null && inPool(pool, x, y, 8)) {
          return null;
        }
      }
    }
    return {
      key: "w" + i + "," + j, x: x * PIXEL, y: y * PIXEL, land: landAt(x, y), house: false,
      wood: true,
    };
  }

  // Balls lie about here and there, to be picked up, and cheeses to eat.
  var ITEM_CELL = 70;
  function itemIn(i, j) {
    if (hash(i, j, 22) > 0.42) {
      return null;
    }
    var x = Math.round((i + 0.2 + 0.6 * hash(i, j, 23)) * ITEM_CELL);
    var y = Math.round((j + 0.2 + 0.6 * hash(i, j, 24)) * ITEM_CELL);
    if (lakeTile(Math.floor(x / TILE), Math.floor(y / TILE)) || x * x + y * y < 50 * 50) {
      return null;
    }
    return { key: i + "," + j, x: x, y: y, cheese: hash(i, j, 25) < 0.5 };
  }

  // Whether a place (in CSS pixels) is water: a lake, unless the path
  // crosses it there on a bridge, or a pool, unless there is a pier.
  function wet(x, y) {
    return lakeAt(x, y) !== null || inPond(x, y, 0) !== null;
  }

  /* Drawing the land -------------------------------------------------------- */

  // A colour, darker or lighter.
  var shades = {};
  function shade(colour, by) {
    var key = colour + by;
    if (shades[key] === undefined) {
      var n = parseInt(colour.slice(1), 16);
      shades[key] = "rgb(" + [n >> 16, (n >> 8) & 255, n & 255].map(function (c) {
        return Math.max(0, Math.min(255, Math.round(c * by)));
      }).join(",") + ")";
    }
    return shades[key];
  }

  // The colours of the sea: foam, the shallows, the open water, the deep,
  // and the crest of a wave.
  var SEA = ["#f2fbff", "#74cfe0", "#3f9bd6", "#2b74bd", "#cdeeff"];

  // The water, each kind in its own way. The sea is darker the deeper it
  // is, waves cross it and break on the shore; a lake is still, with lily
  // pads at its edge; in the ice field floes drift on it; lava glows and
  // bubbles.
  function drawWater(water, wetTiles, px, ripple) {
    var n, i, j, x, y, depth, kind, pool, deep, h;
    for (n = 0; n < water.length; n++) {
      i = water[n][0];
      j = water[n][1];
      depth = water[n][2];
      kind = water[n][3];
      x = i * TILE;
      y = j * TILE;
      pool = landAt(x + 4, y + 4).pool;
      // How far down it is from the top of the water as it stands now.
      deep = kind === "sea" ? depth - ebb : depth;
      h = hash(i, j, 41);
      if (kind === "sea") {
        px(deep > 0.13 ? SEA[3] : deep > 0.035 ? SEA[2] : SEA[1], x, y, TILE, TILE);
        if (deep > 0.13 && (i + j) & 1) {
          px(shade(SEA[3], 0.93), x, y, TILE, TILE); // a swell
        }
      } else if (kind === "lake") {
        px(depth > 0.08 ? shade(pool[2], 0.86) : pool[2], x, y, TILE, TILE);
        if (hash(i, j, 40 + (ripple + i) % 4) < 0.12) {
          px(pool[3], x + 1 + Math.floor(h * 4), y + 2 + Math.floor(hash(i, j, 42) * 4), 3, 1);
        }
        if (depth < 0.05 && h < 0.11) {
          // A lily pad, and on some a flower.
          px("#3f8748", x + 2, y + 3, 4, 3);
          px("#58a65a", x + 3, y + 3, 3, 2);
          px(pool[2], x + 4, y + 5, 1, 1);
          if (h < 0.04) {
            px("#f29ac0", x + 3, y + 3, 2, 1);
          }
        }
      } else if (kind === "ice") {
        px(depth > 0.08 ? shade(pool[2], 0.82) : shade(pool[2], 0.93), x, y, TILE, TILE);
        if (h < 0.2) {
          // A floe, drifting a little one way and back.
          var drift = Math.round(Math.sin(clock * 0.5 + h * 40) * 1.5);
          px("#dcebf4", x + 1 + drift, y + 2, 6, 4);
          px("#ffffff", x + 1 + drift, y + 2, 5, 3);
        } else if (hash(i, j, 40 + (ripple + i) % 4) < 0.1) {
          px(pool[3], x + 2, y + 4, 3, 1);
        }
      } else {
        // Lava: brighter where it is deep, with a crust that drifts, and
        // bubbles that swell and burst.
        px(depth > 0.08 ? shade(pool[2], 1.12) : pool[2], x, y, TILE, TILE);
        if (hash(i, j, 40 + (ripple + i) % 4) < 0.22) {
          px(pool[1], x + 1 + Math.floor(h * 4), y + 2 + Math.floor(hash(i, j, 42) * 4), 3, 1);
        }
        var pop = (Math.floor(clock * 3) + Math.floor(h * 97)) % 23;
        if (pop < 3) {
          px(pool[3], x + 3, y + 3, pop === 1 ? 2 : 1, pop === 1 ? 2 : 1);
        } else if (h > 0.9) {
          px(pool[0], x + 2, y + 5, 4, 1);
        }
      }
      // The shore, where it meets the land (or the bed that the tide has
      // left): on the sea the surf comes and goes.
      var surf = kind === "sea" && (Math.floor(clock * 1.4 + h * 3) % 3) > 0;
      var edge = kind === "sea" ? SEA[0] : pool[0];
      if (!wetTiles[i + "," + (j - 1)]) {
        px(edge, x, y, TILE, 1);
        px(kind === "sea" ? (surf ? SEA[0] : SEA[4]) : pool[1], x, y + 1, TILE, 1);
      }
      if (!wetTiles[i + "," + (j + 1)]) {
        px(edge, x, y + TILE - 1, TILE, 1);
        if (surf) { px(SEA[4], x, y + TILE - 2, TILE, 1); }
      }
      if (!wetTiles[(i - 1) + "," + j]) {
        px(edge, x, y, 1, TILE);
        if (surf) { px(SEA[4], x + 1, y, 1, TILE); }
      }
      if (!wetTiles[(i + 1) + "," + j]) {
        px(edge, x + TILE - 1, y, 1, TILE);
        if (surf) { px(SEA[4], x + TILE - 2, y, 1, TILE); }
      }
    }
    // The waves of the sea: crests that roll from west to east, row by
    // row, longer and with a shadow under them out in the deep.
    var rows = {};
    for (n = 0; n < water.length; n++) {
      if (water[n][3] === "sea") {
        rows[water[n][1]] = true;
      }
    }
    Object.keys(rows).forEach(function (row) {
      var j = Number(row);
      if (hash(7, j, 45) < 0.25) {
        return; // a calm row
      }
      var gap = 34 + Math.floor(hash(8, j, 45) * 22);
      var speed = 7 + hash(9, j, 45) * 6;
      var first = Math.floor(cam.x / PIXEL) - gap;
      var shift = clock * speed + hash(10, j, 45) * gap;
      var s = Math.floor(first / gap) * gap + (shift % gap);
      for (; s < first + gap + canvas.width + gap; s += gap) {
        var a = Math.floor(s / TILE);
        var from = wetTiles[a + "," + j];
        var to = wetTiles[Math.floor((s + 6) / TILE) + "," + j];
        if (from === "sea" && to === "sea") {
          var far = lakeDepth(a, j) - ebb > 0.13;
          px(SEA[4], s, j * TILE + 3, far ? 7 : 4, 1);
          if (far) {
            px(SEA[0], s + 2, j * TILE + 2, 3, 1);
            px(shade(SEA[3], 0.8), s + 1, j * TILE + 4, 6, 1);
          }
        }
      }
    });
  }

  function drawGround() {
    var width = canvas.width;
    var height = canvas.height;
    var ctx = canvas.getContext("2d");
    var left = Math.floor(cam.x / PIXEL);
    var top = Math.floor(cam.y / PIXEL);
    var i, j, x, y, land;
    var ripple = Math.floor(clock * 2.5);

    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(Math.round(x - left), Math.round(y - top), w || 1, h || 1);
    }

    // The ground, in a faint check like a tiled map. The edge between two
    // kinds of land is ragged, tile by tile.
    var water = [];
    var wetTiles = {};
    var i0 = Math.floor(left / TILE);
    var j0 = Math.floor(top / TILE);
    for (j = j0; j * TILE < top + height; j++) {
      for (i = i0; i * TILE < left + width; i++) {
        x = i * TILE;
        y = j * TILE;
        land = landAt(x + 4, y + 4, (hash(i, j, 3) - 0.5) * 0.05);
        var depth = lakeDepth(i, j);
        if (depth > 0) {
          var kind = waterKind(i, j);
          if (kind === "sea") {
            seaSeen = clock;
          }
          if (flooded(depth, kind, i, j)) {
            // Done after the land, when it is known where the shore is.
            water.push([i, j, depth, kind]);
            wetTiles[i + "," + j] = kind;
            continue;
          }
          // The bed of the sea, with the tide out: wet sand, ripple marks,
          // a shell or a starfish here and there, and a puddle left behind.
          px((i + j) & 1 ? "#cdbd92" : "#c6b68a", x, y, TILE, TILE);
          var bed = hash(i, j, 47);
          var bx = x + 1 + Math.floor(hash(i, j, 48) * 4);
          var by = y + 1 + Math.floor(hash(i, j, 49) * 5);
          if (bed < 0.3) {
            px("#b3a274", bx, by, 4, 1);
            px("#b3a274", bx - 1, by + 2, 3, 1);
          } else if (bed < 0.36) {
            px("#fff6e6", bx, by, 2, 2);
            px("#e3c9a4", bx, by + 1, 1, 1);
          } else if (bed < 0.39) {
            px("#e8743b", bx, by, 3, 1);
            px("#e8743b", bx + 1, by - 1, 1, 3);
          } else if (bed < 0.47) {
            px("#7fc4e2", bx, by, 4, 2);
            px("#d8f1fb", bx + 1, by, 2, 1);
          }
          continue;
        }
        px(depth === ISLET ? land.path[(i + j) & 1] : land.ground[(i + j) & 1], x, y, TILE, TILE);
        // Tufts and small bright things: flowers, crystals, embers, pebbles.
        var r = hash(i, j, 4);
        var ox = x + Math.floor(hash(i, j, 5) * 5);
        var oy = y + 1 + Math.floor(hash(i, j, 6) * 5);
        var sown = WOOD_FLOOR[land.name] !== undefined && wooded(x + 4, y + 4) ? 3 :
          fieldAt(x + 4, y + 4, land);
        if (sown === 3) {
          // The floor of a wood: darker, with ferns, fallen leaves and
          // here and there a toadstool.
          px(WOOD_FLOOR[land.name][(i + j) & 1], x, y, TILE, TILE);
          if (r < 0.22) {
            px(land.backColours[1], ox, oy + 1, 3, 1);
            px(land.backColours[1], ox + 1, oy, 1, 1);
            px(land.backColours[0], ox + 1, oy + 1, 1, 1);
          } else if (r < 0.3) {
            px(land.name === "meadow" ? "#b9773a" : "#ffffff", ox, oy, 2, 1);
          } else if (r < 0.335 && land.name === "meadow") {
            px("#d93b2b", ox, oy, 3, 1);
            px("#fff6f0", ox + 1, oy, 1, 1);
            px("#f3ead2", ox + 1, oy + 1, 1, 1);
          }
          continue;
        }
        if (sown === 1) {
          // Long grass, blade by blade, that stirs now and then.
          var blade = LONG_GRASS[land.name];
          px(blade[0], x, y, TILE, TILE);
          for (var b = 0; b < 4; b++) {
            var bx = x + b * 2 + (j & 1);
            var by = y + 1 + Math.floor(hash(i * 4 + b, j, 62) * 3);
            var sway = (ripple + i + j * 3 + b) % 9 === 0 ? 1 : 0;
            px(blade[1], bx, by + 1, 1, 4);
            px(blade[2], bx + sway, by, 1, 1);
          }
          continue;
        }
        if (sown === 2) {
          // A field of flowers: two or three to a tile.
          for (var f = 0; f < 3; f++) {
            if (hash(i * 3 + f, j, 63) < 0.75) {
              var fx = x + 1 + Math.floor(hash(i * 3 + f, j, 64) * 5);
              var fy = y + 1 + Math.floor(hash(i * 3 + f, j, 65) * 5);
              var petal = land.dots[Math.floor(hash(i * 3 + f, j, 66) * land.dots.length)];
              px(land.tuft[0], fx + 1, fy + 1, 1, 2);
              px(petal, fx, fy, 3, 1);
              px(petal, fx + 1, fy - 1, 1, 3);
              px(land.dotCentre, fx + 1, fy);
            }
          }
          continue;
        }
        if (r < 0.3) {
          px(land.tuft[0], ox, oy, 1, 2);
          px(land.tuft[0], ox + 2, oy, 1, 2);
          px(land.tuft[1], ox + 1, oy + 1);
        } else if (r < 0.37) {
          var dot = land.dots[Math.floor(hash(i, j, 15) * land.dots.length)];
          px(dot, ox, oy, 3, 1);
          px(dot, ox + 1, oy - 1, 1, 3);
          px(land.dotCentre, ox + 1, oy);
        }
      }
    }
    drawWater(water, wetTiles, px, ripple);
    // The paths: the edges of them all and then the middles, so that they
    // join where they cross. Where one crosses a lake there is a bridge of
    // planks.
    function lane(pass, along, centre, upright) {
      var lx = upright ? centre : along;
      var ly = upright ? along : centre;
      var ground = landAt(lx, ly);
      function bar(colour, from, size) {
        if (upright) {
          px(colour, centre + from, along, size, 1);
        } else {
          px(colour, along, centre + from, 1, size);
        }
      }
      if (lakeTile(Math.floor(lx / TILE), Math.floor(ly / TILE))) {
        if (pass === 0) {
          bar("#4f3620", -6, 13);
        } else {
          bar(along % 4 === 0 ? "#6b4a2b" : "#a9783f", -5, 11);
        }
      } else if (pass === 0) {
        bar(ground.path[0], -4, 9);
        bar(ground.path[2], 5, 1);
      } else {
        bar(ground.path[1], -3, upright ? 7 : 6);
        if (hash(along, upright ? 2 : 0, 16) < 0.3) {
          bar(ground.path[3], -2 + Math.floor(hash(along, upright ? 3 : 1, 17) * 5), 1);
        }
      }
    }
    var r0 = Math.round((top - 20) / ROW) - 1;
    var c0 = Math.round((left - 70) / COL) - 1;
    var centre, lap, r, c;
    for (lap = 0; lap < 2; lap++) {
      for (r = r0; (r - 1) * ROW < top + height; r++) {
        for (x = left; x < left + width; x++) {
          centre = roadY(x, r);
          if (centre > top - 8 && centre < top + height + 8) {
            lane(lap, x, centre, false);
          }
        }
      }
      for (c = c0; (c - 1) * COL < left + width; c++) {
        for (y = top; y < top + height; y++) {
          centre = roadX(y, c);
          if (centre > left - 8 && centre < left + width + 8) {
            lane(lap, y, centre, true);
          }
        }
      }
    }
    // The pools: water, ice or lava.
    pools = [];
    var pi0 = Math.floor(left / POOL_CELL) - 1;
    var pj0 = Math.floor(top / POOL_CELL) - 1;
    for (j = pj0; j * POOL_CELL < top + height + POOL_CELL; j++) {
      for (i = pi0; i * POOL_CELL < left + width + POOL_CELL; i++) {
        var pool = poolIn(i, j);
        if (pool !== null) {
          land = landAt(pool.x, pool.y);
          for (y = -pool.ry - 1; y <= pool.ry + 1; y++) {
            for (x = -pool.rx - 1; x <= pool.rx + 1; x++) {
              var d = (x * x) / (pool.rx * pool.rx) + (y * y) / (pool.ry * pool.ry);
              if (d <= 1.25) {
                px(land.pool[d > 1 ? 0 : d > 0.8 ? 1 : 2], pool.x + x, pool.y + y);
              }
            }
          }
          for (var k = 0; k < 6; k++) {
            px(
              land.pool[3],
              pool.x - pool.rx * 0.6 + hash(i * 7 + k, j, 18) * pool.rx * 1.2,
              pool.y - 4 + hash(i * 7 + k, j, 19) * 8, 3, 1
            );
          }
          if (pool.pier) {
            for (x = -pool.rx - 3; x <= 0; x++) {
              px(x % 4 === 0 ? "#6b4a2b" : "#a9783f", pool.x + x, pool.y - 2, 1, 4);
              px("#4f3620", pool.x + x, pool.y + 2);
            }
            px("#4f3620", pool.x - pool.rx + 4, pool.y + 2, 1, 3);
            px("#4f3620", pool.x - 1, pool.y + 2, 1, 3);
          }
          pools.push({
            x: pool.x * PIXEL, y: pool.y * PIXEL,
            rx: (pool.rx + 4) * PIXEL, ry: (pool.ry + 5) * PIXEL,
            pier: pool.pier,
          });
        }
      }
    }
  }

  // The balls that lie on the ground, where they have not been picked up.
  // Where the tide goes out there are shells with a pearl in them, to be
  // had only at low water, and on the islets there are chests.
  var TREASURE_CELL = 44;
  function treasureIn(i, j) {
    var x = Math.round((i + 0.2 + 0.6 * hash(i, j, 70)) * TREASURE_CELL);
    var y = Math.round((j + 0.2 + 0.6 * hash(i, j, 71)) * TREASURE_CELL);
    var ti = Math.floor(x / TILE);
    var tj = Math.floor(y / TILE);
    var depth = lakeDepth(ti, tj);
    if (depth === ISLET) {
      return hash(i, j, 72) < 0.5 ? { key: "T" + i + "," + j, x: x, y: y, chest: true } : null;
    }
    if (depth > 0.014 && depth < EBB - 0.014 && hash(i, j, 73) < 0.5 && waterKind(ti, tj) === "sea") {
      return { key: "T" + i + "," + j, x: x, y: y, pearl: true };
    }
    return null;
  }

  function drawItems() {
    var ctx = canvas.getContext("2d");
    var left = Math.floor(cam.x / PIXEL);
    var top = Math.floor(cam.y / PIXEL);
    items = [];
    for (var v = Math.floor(top / TREASURE_CELL) - 1; v * TREASURE_CELL < top + canvas.height; v++) {
      for (var u = Math.floor(left / TREASURE_CELL) - 1; u * TREASURE_CELL < left + canvas.width; u++) {
        var find = treasureIn(u, v);
        if (find === null || state.taken[find.key] ||
            (find.pearl && lakeAt(find.x * PIXEL, find.y * PIXEL) !== null)) {
          continue; // none, or taken, or under water just now
        }
        var fx = find.x - left;
        var fy = find.y - top;
        if (find.chest) {
          ctx.fillStyle = "#3a2416";
          ctx.fillRect(fx - 4, fy - 4, 9, 7);
          ctx.fillStyle = "#a9783f";
          ctx.fillRect(fx - 3, fy - 3, 7, 5);
          ctx.fillStyle = "#6b4a2b";
          ctx.fillRect(fx - 3, fy - 1, 7, 1);
          ctx.fillStyle = "#f7c948";
          ctx.fillRect(fx, fy - 2, 1, 3);
        } else {
          ctx.fillStyle = "#b08a8a";
          ctx.fillRect(fx - 3, fy - 1, 7, 3);
          ctx.fillStyle = "#f6d5d8";
          ctx.fillRect(fx - 2, fy - 2, 5, 3);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(fx, fy - 1, 1, 1);
          if (Math.floor(clock * 2 + u) % 4 === 0) {
            ctx.fillRect(fx + 2, fy - 3, 1, 1); // a glint
          }
        }
        items.push({ key: find.key, x: find.x * PIXEL, y: find.y * PIXEL, pearl: find.pearl, chest: find.chest });
      }
    }
    for (var j = Math.floor(top / ITEM_CELL) - 1; j * ITEM_CELL < top + canvas.height; j++) {
      for (var i = Math.floor(left / ITEM_CELL) - 1; i * ITEM_CELL < left + canvas.width; i++) {
        var item = itemIn(i, j);
        if (item !== null && !state.taken[item.key]) {
          var x = item.x - left;
          var y = item.y - top;
          if (item.cheese) {
            // A wedge, with holes in it.
            ctx.fillStyle = "#8a6a00";
            ctx.fillRect(x - 3, y - 1, 8, 5);
            ctx.fillRect(x, y - 3, 5, 2);
            ctx.fillStyle = "#ffd84a";
            ctx.fillRect(x + 1, y - 2, 3, 1);
            ctx.fillRect(x - 2, y - 1, 6, 1);
            ctx.fillStyle = "#f4b921";
            ctx.fillRect(x - 2, y, 6, 3);
            ctx.fillStyle = "#b9860b";
            ctx.fillRect(x - 1, y + 1, 1, 1);
            ctx.fillRect(x + 2, y, 1, 1);
            ctx.fillRect(x + 1, y + 2, 1, 1);
            items.push({ key: item.key, x: item.x * PIXEL, y: item.y * PIXEL, cheese: true });
            continue;
          }
          ctx.fillStyle = "#303030";
          ctx.fillRect(x - 1, y - 2, 4, 5);
          ctx.fillRect(x - 2, y - 1, 6, 3);
          ctx.fillStyle = "#e0392b";
          ctx.fillRect(x - 1, y - 1, 4, 1);
          ctx.fillStyle = "#fcfcfc";
          ctx.fillRect(x - 1, y + 1, 4, 1);
          items.push({ key: item.key, x: item.x * PIXEL, y: item.y * PIXEL });
        }
      }
    }
  }

  // The things that stand on the land. Each is a little canvas of its own,
  // so that it can be in front of one species and behind another, and can
  // be shaken. They are made as they come into view and thrown away after.
  function makeProp(prop) {
    var el = document.createElement("canvas");
    var ctx = el.getContext("2d");
    var c = prop.land.backColours;
    var kind = prop.house ? "house" : prop.kind;
    var tall = kind.indexOf("great") === 0 ? 30 : kind === "pine" || kind === "fir" || kind === "birch" ||
      kind === "palm" || kind === "spire" ? 26 : 20;
    el.width = prop.house ? 28 : 16;
    el.height = prop.house ? 24 : tall;
    el.className = prop.house ? "prop house" : "prop";
    if (!prop.house && tall !== 20) {
      el.style.height = tall * PIXEL + "px";
      el.style.marginTop = -(tall * PIXEL - 3) + "px";
    }
    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    }
    if (prop.house) {
      // Walls and a roof in the colours of the land, a door and a window.
      var roof = { meadow: ["#c0392b", "#e0553f"], "ice field": ["#3d6f9e", "#f4fbff"],
        volcano: ["#2a1c1a", "#57433f"], desert: ["#b5651d", "#d98a3d"] }[prop.land.name];
      var wall = { meadow: "#f3ead2", "ice field": "#d9e6ee", volcano: "#7a5f58",
        desert: "#e9d3a0" }[prop.land.name];
      px("rgba(20, 40, 30, 0.3)", 1, 22, 26, 2);
      px(wall, 3, 11, 22, 12);
      px("rgba(0, 0, 0, 0.12)", 3, 11, 22, 2);
      px(roof[0], 1, 4, 26, 8);
      px(roof[1], 3, 2, 22, 4);
      px(roof[0], 6, 0, 16, 3);
      px("#6b4a2b", 12, 15, 5, 8);
      px("#f7c948", 15, 19, 1, 1);
      px("#8fd0ea", 5, 14, 4, 4);
      px("#8fd0ea", 20, 14, 4, 4);
      px("#404040", 20, 0, 3, 3);
      field.appendChild(el);
      return el;
    }
    var base = tall - 20; // how far down the foot of it is
    var trunk = prop.land.name === "desert" ? "#8a6238" : c[3];
    // A fir or a pine: tiers of boughs, each wider than the one above,
    // with the light (or the snow) on the upper edge of each.
    function boughs(top, widest, rows) {
      for (var row = 0; row < rows; row++) {
        var w = widest - (rows - 1 - row) * 2;
        px(c[0], 8 - w / 2, top + row * 2, w, 2);
        px(c[1], 8 - w / 2 + 1, top + row * 2, Math.max(1, w - 3), 1);
      }
      px(c[2], 8 - widest / 2, top + rows * 2 - 1, 2, 1);
      px(c[2], 6 + widest / 2, top + rows * 2 - 1, 2, 1);
      px(c[2], 7, top, 2, 1);
    }
    function twigs(wood, tip) {
      px(wood, 7, 7, 2, 12);
      px(wood, 4, 10, 3, 1);
      px(wood, 3, 7, 1, 3);
      px(wood, 9, 12, 4, 1);
      px(wood, 12, 8, 1, 4);
      px(wood, 6, 4, 1, 3);
      px(wood, 9, 3, 1, 4);
      px(wood, 10, 6, 2, 1);
      px(tip, 3, 6, 1, 1);
      px(tip, 12, 7, 1, 1);
      px(tip, 6, 3, 1, 1);
      px(tip, 9, 2, 1, 1);
      px(tip, 11, 5, 1, 1);
    }
    function shrub(dark, mid, light) {
      px(dark, 2, 11, 12, 8);
      px(dark, 1, 13, 14, 5);
      px(mid, 3, 9, 10, 9);
      px(mid, 2, 12, 12, 5);
      px(light, 4, 10, 4, 3);
      px(light, 10, 13, 2, 2);
      px(dark, 6, 15, 2, 2);
    }
    px("rgba(20, 40, 30, 0.3)", 2, tall - 2, 12, 2);
    if (kind === "pine" || kind === "fir") {
      px(trunk, 7, 21, 2, 4);
      boughs(15, 14, 3);
      boughs(8, 10, 3);
      boughs(2, 6, 3);
    } else if (kind === "great pine" || kind === "great fir") {
      px(trunk, 7, 24, 2, 5);
      boughs(18, 16, 3);
      boughs(12, 12, 3);
      boughs(6, 8, 3);
      boughs(1, 4, 2);
    } else if (kind === "birch") {
      px("#efe9dc", 7, 11, 2, 14);
      px("#4a4038", 7, 14, 1, 1);
      px("#4a4038", 8, 18, 1, 1);
      px("#4a4038", 7, 21, 1, 1);
      px("#5f9c3e", 3, 3, 10, 10);
      px("#5f9c3e", 2, 6, 12, 5);
      px("#8cc85a", 4, 1, 8, 10);
      px("#8cc85a", 3, 4, 10, 5);
      px("#c6ea8c", 5, 2, 4, 3);
      px("#c6ea8c", 10, 6, 2, 2);
      px("#5f9c3e", 5, 9, 2, 2);
    } else if (kind === "great oak") {
      px(trunk, 6, 20, 4, 9);
      px(c[0], 6, 22, 1, 6);
      px(c[0], 0, 5, 16, 16);
      px(c[1], 1, 2, 14, 17);
      px(c[1], 3, 1, 10, 2);
      px(c[2], 3, 3, 7, 5);
      px(c[2], 10, 10, 4, 3);
      px(c[0], 3, 14, 3, 2);
      px(c[0], 9, 16, 3, 2);
      px(c[0], 12, 5, 2, 2);
    } else if (kind === "bush" || kind === "berry bush" || kind === "snow bush") {
      shrub(c[0], c[1], kind === "snow bush" ? c[1] : c[2]);
      if (kind === "berry bush") {
        px("#d94a8c", 5, 12, 1, 1);
        px("#d94a8c", 9, 11, 1, 1);
        px("#d94a8c", 11, 15, 1, 1);
        px("#d94a8c", 4, 16, 1, 1);
        px("#d94a8c", 8, 14, 1, 1);
      } else if (kind === "snow bush") {
        px(c[2], 3, 9, 10, 2);
        px(c[2], 2, 11, 3, 1);
        px(c[2], 11, 11, 3, 1);
        px(c[2], 5, 8, 6, 1);
      }
    } else if (kind === "bare tree") {
      twigs(c[3], c[2]);
    } else if (kind === "charred tree") {
      twigs("#171112", c[2]);
    } else if (kind === "palm") {
      px(trunk, 8, 9, 2, 16);
      px("#6f4d2a", 8, 12, 2, 1);
      px("#6f4d2a", 8, 16, 2, 1);
      px("#6f4d2a", 8, 20, 2, 1);
      px(c[0], 2, 5, 12, 2);
      px(c[0], 0, 7, 3, 2);
      px(c[0], 13, 7, 3, 2);
      px(c[0], 4, 8, 2, 4);
      px(c[0], 10, 8, 2, 4);
      px(c[1], 3, 4, 10, 1);
      px(c[1], 6, 2, 4, 3);
      px(c[2], 7, 2, 2, 1);
      px("#5a3a1e", 7, 8, 2, 2);
      px("#5a3a1e", 10, 7, 1, 2);
    } else if (kind === "scrub") {
      px("#a98f55", 3, 13, 10, 5);
      px("#cdb36c", 4, 12, 8, 5);
      px("#8d7646", 5, 10, 1, 3);
      px("#8d7646", 9, 9, 1, 4);
      px("#8d7646", 11, 11, 1, 3);
      px("#8d7646", 7, 14, 1, 3);
    } else if (kind === "barrel cactus") {
      px(c[0], 4, 11, 8, 8);
      px(c[1], 5, 10, 6, 8);
      px(c[2], 7, 11, 1, 6);
      px(c[0], 9, 11, 1, 6);
      px("#f29ac0", 7, 9, 2, 1);
    } else if (kind === "spire") {
      px(c[0], 4, 14, 9, 11);
      px(c[0], 5, 6, 6, 9);
      px(c[1], 5, 15, 7, 9);
      px(c[1], 6, 3, 4, 13);
      px(c[1], 7, 1, 2, 2);
      px(c[2], 8, 9, 1, 6);
      px(c[3], 8, 12, 1, 2);
      px(c[0], 6, 18, 2, 1);
    } else if (prop.land.back === "tree") {
      px(c[3], 7, 13, 2, 6);
      px(c[0], 1, 3, 14, 11);
      px(c[1], 2, 1, 12, 12);
      px(c[2], 3, 2, 6, 4);
      px(c[2], 10, 7, 3, 2);
      px(c[0], 4, 9, 2, 2);
      if (kind === "apple") {
        px("#d93b2b", 4, 6, 1, 1);
        px("#d93b2b", 8, 4, 1, 1);
        px("#d93b2b", 11, 9, 1, 1);
        px("#d93b2b", 6, 10, 1, 1);
        px("#d93b2b", 12, 5, 1, 1);
      }
    } else if (prop.land.back === "rock") {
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
    field.appendChild(el);
    return el;
  }

  function placeProps() {
    var cell = PROP_CELL * PIXEL;
    var seen = {};
    var i, j;
    props = [];
    for (j = Math.floor(cam.y / cell) - 1; j * cell < cam.y + field.clientHeight + cell; j++) {
      for (i = Math.floor(cam.x / cell) - 1; i * cell < cam.x + field.clientWidth + cell; i++) {
        place(propIn(i, j));
      }
    }
    // And the trees of the woods, which stand closer together.
    cell = WOOD_CELL * PIXEL;
    for (j = Math.floor(cam.y / cell) - 1; j * cell < cam.y + field.clientHeight + 2 * cell; j++) {
      for (i = Math.floor(cam.x / cell) - 1; i * cell < cam.x + field.clientWidth + cell; i++) {
        place(woodIn(i, j));
      }
    }
    function place(prop) {
      if (prop === null) {
        return;
      }
      if (!prop.house) {
        prop.kind = kindOf(prop);
      }
      prop.room = prop.house ? 46 : prop.wood ? (ROOM[prop.kind] || 18) : ROOM[prop.kind] || 24;
      prop.el = propElements[prop.key] || makeProp(prop);
      propElements[prop.key] = prop.el;
      seen[prop.key] = true;
      prop.el.style.transform =
        "translate3d(" + Math.round(prop.x - cam.x) + "px," + Math.round(prop.y - cam.y) + "px,0)";
      prop.el.style.zIndex = String(Math.round(prop.y - cam.y) + 1000);
      props.push(prop);
    }
    Object.keys(propElements).forEach(function (key) {
      if (!seen[key]) {
        field.removeChild(propElements[key]);
        delete propElements[key];
      }
    });
  }

  function landUnder(runner) {
    return landAt(runner.x / PIXEL, runner.y / PIXEL);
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
      if (runner !== player && !runner.buddy) {
        assign(runner, choose(landUnder(runner), runner.aquatic, isletAt(runner.x, runner.y)));
      }
    });
    el.addEventListener("click", function (event) {
      // A click throws a ball. The way to the catalog is through the bag.
      event.preventDefault();
      throwBall(runner);
    });
    field.appendChild(el);
    return runner;
  }

  // A species that belongs where it turns up: one whose type suits the
  // land, or for the water, a Water type (and for lava, a Fire type). The
  // legendary species are seldom seen.
  function choose(land, aquatic, rare) {
    var types = land.types;
    if (aquatic) {
      types = land.name === "volcano" ? ["Fire"] : land.name === "ice field" ? ["Water", "Ice"] : ["Water"];
    } else if (rare) {
      // On the islets: dragons, and the ones of legend.
      types = ["Dragon", "Psychic", "Fairy", "Steel", "Flying"];
    } else if (dark > 0.5 && Math.random() < 0.5) {
      // After dark, the ones that keep out of sight by day.
      types = ["Ghost", "Dark", "Psychic", "Poison"];
    }
    for (var attempt = 0; attempt < 200; attempt++) {
      var entry = data[Math.floor(Math.random() * data.length)];
      if (entry[5] === 1 ? Math.random() > (rare ? 0.9 : 0.1) : rare && Math.random() < 0.6) {
        continue;
      }
      if (types.indexOf(entry[4]) >= 0 && (aquatic || entry[4] !== "Water")) {
        return entry;
      }
    }
    return data[0];
  }

  function assign(runner, entry) {
    runner.entry = entry;
    runner.type = entry[4];
    runner.img.src = entry[3];
    runner.img.alt = entry[0];
    runner.tag.textContent = entry[0] + " \u00b7 " + entry[1];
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
    for (var j = 0; j < pools.length; j++) {
      var pool = pools[j];
      // Nobody gets wet on the pier.
      var onPier = pool.pier && Math.abs(y - pool.y - 3) < 9 && x < pool.x + 4;
      if (!onPier && inPool(pool, x, y, margin)) {
        return pool;
      }
    }
    return null;
  }

  // Keep a place within the window.
  function clamp(x, y) {
    return {
      x: Math.max(cam.x + 30, Math.min(cam.x + field.clientWidth - 30, x)),
      y: Math.max(cam.y + 60, Math.min(cam.y + field.clientHeight - 6, y)),
    };
  }

  // Somewhere to stand: in the window, and out of the pools.
  function somewhere(nearX, nearY, reach) {
    var width = field.clientWidth;
    var height = field.clientHeight;
    for (var attempt = 0; attempt < 20; attempt++) {
      var spot = clamp(
        nearX === null ? cam.x + random(30, width - 30) : nearX + random(-reach, reach),
        nearY === null ? cam.y + random(60, height - 6) : nearY + random(-reach, reach) * 0.5
      );
      if (inPond(spot.x, spot.y, 12) === null && !wet(spot.x, spot.y)) {
        return spot;
      }
    }
    return clamp(cam.x + 40, cam.y + height - 10);
  }

  // A place in the water: near a place, or anywhere in the window.
  function wetSpot(nearX, nearY, reach) {
    for (var attempt = 0; attempt < 30; attempt++) {
      var x = nearX === null ? cam.x + random(20, field.clientWidth - 20) : nearX + random(-reach, reach);
      var y = nearY === null ? cam.y + random(40, field.clientHeight - 10) : nearY + random(-reach, reach) * 0.6;
      if (wet(x, y) && wet(x - 14, y) && wet(x + 14, y) && wet(x, y - 8)) {
        return { x: x, y: y };
      }
    }
    return null;
  }

  function walkTo(runner, x, y, pace) {
    runner.tx = x;
    runner.ty = y;
    runner.pace = pace;
    runner.idle = 0;
  }

  function wander(runner) {
    var target = null;
    var j;
    runner.mode = "walk";
    runner.then = null;
    if (runner.aquatic && player.boat && Math.random() < 0.5 &&
        Math.abs(player.x - runner.x) + Math.abs(player.y - runner.y) < 520) {
      // A boat! They swim along with it, and leap.
      target = wetSpot(player.x, player.y, 85);
      if (target !== null) {
        walkTo(runner, target.x, target.y, random(45, 65));
        runner.hop = 1;
        if (Math.random() < 0.3) {
          emote(runner, "\u266a", 1);
        }
        return;
      }
    }
    if (runner.aquatic) {
      target = wetSpot(runner.x, runner.y, 110) || { x: runner.x, y: runner.y };
      walkTo(runner, target.x, target.y, random(18, 34));
      return;
    }
    var r = Math.random();
    if (r < 0.3) {
      // Keep with the herd: go to where another of its type is.
      for (j = 0; j < runners.length; j++) {
        var other = runners[j];
        if (other !== runner && other !== player && !other.buddy && other.type === runner.type &&
            !other.aquatic && Math.abs(other.x - runner.x) < 500) {
          target = somewhere(other.x, other.y, 60);
          break;
        }
      }
    } else if (r < 0.45) {
      // Take the path for a bit.
      var along = runner.x + (runner.facing > 0 ? 1 : -1) * random(150, 380);
      var row = Math.round((runner.y / PIXEL - 20) / ROW);
      target = clamp(along, roadY(along / PIXEL, row) * PIXEL + random(-8, 8));
      if (wet(target.x, target.y)) {
        target = null;
      }
    }
    if (target === null) {
      // A short stroll, or now and then a walk across the field, and by
      // choice to somewhere that suits it. The slow ones do not go far.
      var reach = (Math.random() < 0.25 ? 420 : 130) * Math.min(1, runner.speed);
      for (j = 0; j < 4; j++) {
        target = runner.flies
          ? clamp(runner.x + random(-reach, reach), runner.y + random(-reach, reach) * 0.5)
          : somewhere(runner.x, runner.y, reach);
        if (landAt(target.x / PIXEL, target.y / PIXEL).types.indexOf(runner.type) >= 0) {
          break;
        }
      }
    }
    if (!runner.flies && Math.abs(target.x - player.x) < 95 && Math.abs(target.y - player.y) < 60) {
      // Not to where he is standing: to one side of him.
      target = somewhere(player.x + (runner.x < player.x ? -1 : 1) * random(130, 210), target.y, 40);
    }
    walkTo(runner, target.x, target.y, random(26, 46));
  }

  // Come into the window: anywhere in it at the start, and afterwards from
  // one of its sides, more often the side that the window is moving to.
  function enter(runner, anywhere) {
    var width = field.clientWidth;
    var spot = somewhere(null, null, 0);
    // Not on top of him.
    for (var again = 0; again < 6 && player !== null && Math.abs(spot.x - player.x) < 120 &&
         Math.abs(spot.y - player.y) < 75; again++) {
      spot = somewhere(null, null, 0);
    }
    // Where there is water in sight, some of them come up in it.
    var water = Math.random() < 0.45 ? wetSpot(null, null, 0) : null;
    runner.aquatic = water !== null;
    if (water !== null) {
      spot = water;
      runner.x = spot.x;
    } else if (anywhere) {
      runner.x = spot.x;
    } else {
      var right = Math.random() < 0.5;
      if (player !== null && Math.abs(player.vx) > 20) {
        right = (player.vx > 0) === (Math.random() < 0.85);
      }
      runner.x = right ? cam.x + width + 50 : cam.x - 50;
    }
    runner.y = spot.y;
    assign(runner, choose(landUnder(runner), runner.aquatic, isletAt(runner.x, runner.y)));
    runner.vx = 0;
    runner.vy = 0;
    runner.facing = Math.random() < 0.5 ? -1 : 1;
    runner.step = 0;
    runner.hop = 0;
    runner.hops = 0;
    runner.scare = 0;
    runner.tired = 0;
    runner.wary = 0;
    runner.leaving = false;
    runner.caught = false;
    runner.swimming = runner.aquatic;
    runner.blocked = 0;
    runner.el.classList.remove("caught", "swimming");
    if (runner.aquatic) {
      runner.el.classList.add("swimming");
    }
    runner.partner = null;
    runner.emoteTime = 0;
    runner.bubble.className = "emote";
    character(runner);
    wander(runner);
    if (anywhere) {
      runner.mode = "idle";
      runner.idle = random(0, 3);
    }
  }

  /* Character --------------------------------------------------------------- */

  // What each type is like: how it takes to the player (shy ones run off,
  // curious ones come to look and tag along, bold ones charge, aloof ones
  // could not care less), how fast it is, and whether it flies or floats,
  // and so crosses water.
  var TRAITS = {
    Normal: ["curious", 1], Fire: ["curious", 1.1], Water: ["curious", 1],
    Grass: ["shy", 0.9], Electric: ["curious", 1.3], Ice: ["aloof", 0.85],
    Fighting: ["bold", 1.15], Poison: ["aloof", 0.9], Ground: ["aloof", 0.85],
    Flying: ["shy", 1.35], Psychic: ["shy", 0.95], Bug: ["shy", 1.05],
    Rock: ["aloof", 0.65], Ghost: ["curious", 0.9], Dragon: ["bold", 1.2],
    Dark: ["bold", 1.1], Steel: ["aloof", 0.7], Fairy: ["shy", 1],
  };
  var TEMPERS = ["shy", "curious", "bold", "aloof"];
  // How each type gets about: walking, hopping, waddling from side to side,
  // slithering, rolling, stomping, floating, flying, prowling low, dashing
  // in bursts, burrowing under the ground, or blinking from place to place.
  var GAITS = {
    Normal: "walk", Fire: "walk", Water: "waddle", Grass: "hop", Electric: "dash",
    Ice: "waddle", Fighting: "walk", Poison: "slither", Ground: "burrow",
    Flying: "fly", Psychic: "blink", Bug: "hop", Rock: "roll", Ghost: "float",
    Dragon: "slither", Dark: "prowl", Steel: "stomp", Fairy: "hop",
  };
  // Who goes after whom: each type, and the types that it has the better of.
  var STRONG = {
    Normal: [], Fire: ["Grass", "Bug", "Ice", "Steel"], Water: ["Fire", "Rock", "Ground"],
    Grass: ["Water", "Rock", "Ground"], Electric: ["Water", "Flying"],
    Ice: ["Grass", "Ground", "Flying", "Dragon"],
    Fighting: ["Normal", "Rock", "Steel", "Ice", "Dark"], Poison: ["Grass", "Fairy"],
    Ground: ["Fire", "Electric", "Poison", "Rock", "Steel"],
    Flying: ["Grass", "Fighting", "Bug"], Psychic: ["Fighting", "Poison"],
    Bug: ["Grass", "Psychic", "Dark"], Rock: ["Fire", "Ice", "Flying", "Bug"],
    Ghost: ["Psychic"], Dragon: ["Dragon"], Dark: ["Psychic", "Ghost"],
    Steel: ["Ice", "Rock", "Fairy"], Fairy: ["Fighting", "Dragon", "Dark"],
  };

  function character(runner) {
    var traits = TRAITS[runner.type] || ["curious", 1];
    // Not all of a type are alike.
    runner.temper = Math.random() < 0.2 ? TEMPERS[Math.floor(Math.random() * 4)] : traits[0];
    runner.speed = traits[1] * random(0.9, 1.1);
    runner.flies = !runner.aquatic && (runner.type === "Flying" || runner.type === "Ghost");
    runner.gait = runner.aquatic ? "swim" : GAITS[runner.type] || "walk";
    runner.phase = random(0, 6);
    runner.under = false;
    runner.el.classList.remove("burrow", "blink");
    runner.energy = random(0.3, 1);
    runner.thirst = random(0, 0.6);
    runner.hunger = random(0, 0.7);
    runner.cool = random(0, 3); // until it next takes notice of the player
    runner.think = random(0, 0.4);
    runner.asleep = false;
    runner.prey = null;
    runner.el.classList.toggle("ghost", runner.type === "Ghost");
    runner.el.classList.toggle("flies", runner.flies);
  }

  // One of those in the bag comes out to walk with him, or goes back in
  // (when there is no entry). There is only ever one.
  function setBuddy(entry) {
    if (buddy !== null) {
      field.removeChild(buddy.el);
      runners.splice(runners.indexOf(buddy), 1);
      buddy = null;
    }
    state.buddy = entry === null ? null : entry[1];
    if (entry === null) {
      return;
    }
    buddy = makeRunner();
    buddy.buddy = true;
    buddy.aquatic = false;
    assign(buddy, entry);
    buddyTag();
    buddy.el.classList.add("buddy");
    buddy.el.setAttribute("aria-label", entry[0] + ", who walks with " + PLAYER_NAME);
    buddy.vx = buddy.vy = 0;
    buddy.facing = player.facing;
    buddy.step = buddy.hop = buddy.scare = buddy.blocked = buddy.emoteTime = 0;
    buddy.hops = 2;
    buddy.leaving = buddy.caught = buddy.swimming = false;
    buddy.partner = null;
    buddy.then = null;
    character(buddy);
    buddy.temper = "aloof";
    buddy.mode = "buddy";
    buddy.heart = random(4, 8);
    runners.splice(1, 0, buddy);
    heel(buddy);
  }

  // Put it down at his side.
  function heel(runner) {
    runner.x = player.x + (player.backX || -player.facing) * 34;
    runner.y = player.y + (player.backY || 0) * 20 + 4;
    runner.vx = runner.vy = 0;
    runner.blocked = 0;
    runner.lag = 0;
    runner.el.classList.remove("blink");
    void runner.el.offsetWidth;
    runner.el.classList.add("blink");
  }

  // Run from a place for a while.
  function flee(runner, x, y, seconds, pace) {
    var dx = runner.x - x;
    var dy = runner.y - y;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    if (runner.partner !== null) {
      unpair(runner, "scare");
    }
    runner.asleep = false;
    runner.prey = null;
    runner.scare = seconds;
    runner.scareSpeed = pace;
    runner.awayX = dx / d;
    runner.awayY = dy / d;
  }

  // Look about, a few times a second, and take notice: of being hunted, of
  // the player, and of what the one that is being followed or hunted does.
  function perceive(runner, dt) {
    runner.think -= dt;
    runner.cool -= dt;
    if (runner.think > 0 || runner.leaving || runner.aquatic || runner.caught) {
      return;
    }
    runner.think = random(0.2, 0.4);
    var dx = player.x - runner.x;
    var dy = player.y - runner.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var running = Math.abs(player.vx) + Math.abs(player.vy) > 150;
    var j;

    if (runner.asleep) {
      // Woken by somebody stamping about.
      if (d < (running ? 170 : 55)) {
        emote(runner, "!", 0.8);
        runner.hop = 1;
        flee(runner, player.x, player.y, 0.9, 115);
      }
      return;
    }
    // Hunted: run, and it is every one for itself.
    for (j = 0; j < runners.length; j++) {
      var hunter = runners[j];
      if (hunter.prey === runner && hunter.mode === "hunt") {
        var gap = Math.abs(hunter.x - runner.x) + Math.abs(hunter.y - runner.y);
        if (gap < 200 && runner.scare <= 0) {
          emote(runner, "!", 0.7);
          flee(runner, hunter.x, hunter.y, 1.1, 118 * runner.speed);
          return;
        }
      }
    }
    if (runner.mode === "hunt") {
      var prey = runner.prey;
      runner.huntTime -= 0.3;
      if (prey === null || prey.caught || prey.leaving || runner.huntTime <= 0) {
        // It got away.
        runner.prey = null;
        emote(runner, "\u2026", 1.2);
        wander(runner);
      } else if (Math.abs(prey.x - runner.x) + Math.abs(prey.y - runner.y) < 40) {
        // Pounce: the prey is off, and the hunter is pleased with itself.
        runner.prey = null;
        runner.hunger = 0;
        runner.hop = 1;
        emote(prey, "\u2736", 0.5);
        flee(prey, runner.x, runner.y, 2.2, 135);
        runner.mode = "idle";
        runner.idle = 2;
        runner.hops = 2;
        emote(runner, "\u266a", 1.5);
      } else {
        walkTo(runner, prey.x, prey.y, 96);
      }
      return;
    }
    if (runner.mode === "follow") {
      runner.followTime -= 0.3;
      if (runner.followTime <= 0 || d > 420) {
        runner.cool = random(16, 28);
        wander(runner);
      } else if (d > 135) {
        // Tag along, a good way behind.
        walkTo(runner, player.x - (dx / d) * 115, player.y - (dy / d) * 70, running ? 150 : 75);
        runner.mode = "follow";
      } else {
        runner.tx = runner.x;
        runner.ty = runner.y;
        runner.facing = dx > 0 ? 1 : -1;
      }
      return;
    }
    if (runner.mode === "charge") {
      if (runner.seenOff && buddy !== null && d < 105) {
        // Not while that one is about.
        buddy.hop = 1;
        buddy.facing = runner.x > buddy.x ? 1 : -1;
        emote(buddy, "!", 0.9);
        emote(runner, "\u2026", 1);
        runner.mode = "walk";
        runner.cool = random(30, 50);
        flee(runner, buddy.x, buddy.y, 1.6, 120);
      } else if (d < 38) {
        // A shove, and off it goes.
        player.vx += (dx / d) * 190;
        player.vy += (dy / d) * 120;
        player.hop = 1;
        say("shoved");
        hurt(10);
        runner.hop = 0.7;
        runner.cool = random(30, 50);
        wander(runner);
      } else if (d > 330) {
        runner.cool = 6;
        wander(runner);
      } else {
        walkTo(runner, player.x, player.y, 128);
        runner.mode = "charge";
      }
      return;
    }
    if (runner.partner !== null || runner.scare > 0) {
      return;
    }
    if (player.drumTime > 0) {
      return; // nobody runs from the music, and nobody charges the drummer
    }
    if (buddy !== null && !buddy.afloat) {
      var bgap = Math.abs(buddy.x - runner.x) + Math.abs(buddy.y - runner.y);
      if (bgap < 125 && (STRONG[buddy.type] || []).indexOf(runner.type) >= 0) {
        if (runner.cool <= 0) {
          emote(runner, "!", 0.7);
          runner.cool = 3;
        }
        flee(runner, buddy.x, buddy.y, 1.2, 112 * runner.speed);
        return;
      }
      if (bgap < 250 && bgap > 70 && runner.type === buddy.type && runner.cool <= 0 &&
          free(runner) && Math.random() < 0.3) {
        runner.cool = random(18, 30);
        runner.mode = "walk";
        walkTo(runner, buddy.x + (runner.x < buddy.x ? -42 : 42), buddy.y, 80);
        runner.then = function () {
          runner.mode = "idle";
          runner.idle = 2.5;
          runner.hop = 1;
          emote(runner, "\u266a", 1.2);
          if (buddy !== null) {
            buddy.hop = 1;
            emote(buddy, "\u266a", 1.2);
          }
        };
        return;
      }
    }
    // The player. What happens depends on who is asking.
    if (runner.temper === "shy" || runner.wary > 0) {
      if (d < (running ? 250 : 115)) {
        if (runner.cool <= 0) {
          emote(runner, "!", 0.7);
          runner.cool = 3;
        }
        flee(runner, player.x, player.y, 1.2, 112 * runner.speed);
        // One goes, and the rest of its kind go with it.
        runners.forEach(function (other) {
          if (other !== runner && other !== player && !other.buddy && !other.aquatic &&
              other.type === runner.type && other.scare <= 0 && other.partner === null &&
              !other.caught && Math.abs(other.x - runner.x) + Math.abs(other.y - runner.y) < 150) {
            flee(other, player.x, player.y, 1, 105 * other.speed);
          }
        });
      }
    } else if (runner.temper === "curious") {
      if (d < 280 && d > 140 && runner.cool <= 0 && free(runner) && Math.random() < 0.6) {
        // Not this time.
        runner.cool = random(5, 10);
      } else if (d < 280 && d > 140 && runner.cool <= 0 && free(runner)) {
        emote(runner, "?", 1.2);
        runner.mode = "follow";
        runner.then = null;
        runner.followTime = random(5, 11);
      }
    } else if (runner.temper === "bold") {
      if (d < 150 && runner.cool <= 0 && free(runner) && Math.random() < 0.75) {
        // Only now and then, and it thinks twice.
        runner.cool = random(10, 20);
      } else if (d < 150 && runner.cool <= 0 && free(runner)) {
        emote(runner, "!", 0.8);
        feel(2, 1.5); // he has seen it coming
        runner.hop = 1;
        runner.mode = "charge";
        runner.then = null;
        // His own one will see most of them off.
        runner.seenOff = buddy !== null && Math.random() < 0.7;
      }
    }
    // Whoever is standing about keeps an eye on the player.
    if (runner.mode === "idle" && d < 190 && runner.emoteTime <= 0) {
      runner.facing = dx > 0 ? 1 : -1;
    }
  }

  // Something smaller to chase.
  function hunt(runner) {
    var strong = STRONG[runner.type] || [];
    var best = null;
    var bestGap = 380;
    runners.forEach(function (other) {
      var gap = Math.abs(other.x - runner.x) + Math.abs(other.y - runner.y);
      if (other !== runner && other !== player && !other.buddy && !other.aquatic && !other.flies &&
          !other.caught && !other.leaving && strong.indexOf(other.type) >= 0 &&
          gap < bestGap) {
        best = other;
        bestGap = gap;
      }
    });
    if (best === null) {
      return false;
    }
    runner.prey = best;
    runner.mode = "hunt";
    runner.then = null;
    runner.huntTime = random(4, 7);
    emote(runner, "!", 0.8);
    walkTo(runner, best.x, best.y, 96);
    return true;
  }

  // Lie down where it stands.
  function nap(runner) {
    runner.mode = "idle";
    runner.asleep = true;
    runner.idle = random(6, 11);
    runner.energy = 1;
    emote(runner, "Zzz", runner.idle - 0.5);
  }

  /* Things to do ---------------------------------------------------------- */

  // Go up to a tree (or rock, or cactus) and shake it, or doze beside it.
  function visitProp(runner, tired) {
    var near = props.filter(function (prop) {
      var spot = clamp(prop.x, prop.y);
      return !prop.house && spot.x === prop.x && spot.y === prop.y;
    });
    if (near.length === 0) {
      return false;
    }
    var prop = near[Math.floor(Math.random() * near.length)];
    var side = runner.x < prop.x ? -1 : 1;
    runner.mode = "walk";
    walkTo(runner, prop.x + side * 30, prop.y + 5, random(34, 50));
    runner.then = function () {
      runner.facing = -side;
      runner.mode = "idle";
      if (!tired && Math.random() < 0.7) {
        runner.hops = 3;
        runner.idle = 2.2;
        emote(runner, "!", 1.2);
        prop.el.classList.remove("shake");
        void prop.el.offsetWidth; // so that the shake starts again
        prop.el.classList.add("shake");
      } else {
        nap(runner);
      }
    };
    return true;
  }

  // Go to the edge of a pool for a drink.
  function visitPond(runner) {
    var near = pools.filter(function (pool) {
      var spot = clamp(pool.x, pool.y);
      return spot.x === pool.x && Math.abs(spot.y - pool.y) < 30;
    });
    if (near.length === 0) {
      return false;
    }
    var pond = near[Math.floor(Math.random() * near.length)];
    var side = runner.x < pond.x ? -1 : 1;
    runner.mode = "walk";
    walkTo(runner, pond.x + side * (pond.rx + 16), pond.y + random(0, 14), random(34, 50));
    runner.then = function () {
      runner.facing = -side;
      runner.mode = "idle";
      runner.idle = random(2.5, 4);
      runner.thirst = 0;
      emote(runner, "\u266a", 2);
    };
    return true;
  }

  function free(runner) {
    return runner !== player && !runner.buddy && runner.partner === null && !runner.leaving &&
      !runner.caught && !runner.swimming &&
      runner.scare <= 0 &&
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

  function leave(runner) {
    // Wander off, and let another species take its place.
    var width = field.clientWidth;
    runner.leaving = true;
    runner.mode = "walk";
    runner.then = null;
    walkTo(
      runner, runner.x < cam.x + width / 2 ? cam.x - 60 : cam.x + width + 60,
      runner.y, random(40, 55)
    );
  }

  // The ones that are about by night and asleep by day, and the ones that
  // go down to the bed of the sea when the tide is out.
  var NIGHTLY = ["Ghost", "Dark", "Psychic"];
  var COMBERS = ["Ground", "Bug", "Normal", "Flying", "Poison", "Rock", "Electric"];
  function comb(runner) {
    for (var attempt = 0; attempt < 10; attempt++) {
      var x = runner.x + random(-280, 280);
      var y = runner.y + random(-160, 160);
      if (lakeDepth(Math.floor(x / PIXEL / TILE), Math.floor(y / PIXEL / TILE)) > 0 && !wet(x, y) &&
          pathGap(x / PIXEL, y / PIXEL) > 6) {
        runner.mode = "walk";
        walkTo(runner, x, y, random(40, 60));
        runner.then = function () {
          // A scratch about in the sand, and something to eat.
          runner.mode = "idle";
          runner.idle = random(2.5, 4);
          runner.hops = 2;
          runner.hunger = 0;
          emote(runner, "\u2726", 1.4);
        };
        return true;
      }
    }
    return false;
  }
  var thiefSaid = 0;
  function steal(runner) {
    var best = null;
    var bestGap = 320;
    items.forEach(function (item) {
      var gap = Math.abs(item.x - runner.x) + Math.abs(item.y - runner.y);
      if (item.cheese && gap < bestGap) {
        best = item;
        bestGap = gap;
      }
    });
    if (best === null) {
      return false;
    }
    runner.mode = "walk";
    walkTo(runner, best.x, best.y, 70);
    emote(runner, "?", 0.9);
    runner.then = function () {
      runner.mode = "idle";
      runner.idle = 2.5;
      if (!state.taken[best.key]) {
        state.taken[best.key] = 1;
        mapKey = null;
        runner.hunger = 0;
        runner.hops = 2;
        emote(runner, "\ud83e\uddc0", 2);
        if (Math.abs(player.x - runner.x) < 420 && Date.now() - thiefSaid > 20000 && player.emoteTime <= 0) {
          thiefSaid = Date.now();
          say("thief");
        }
      }
    };
    return true;
  }

  function decide(runner) {
    var r = Math.random();
    if (runner.aquatic) {
      // Those in the water stay in it, or dive and are gone.
      if (r < 0.1) {
        enter(runner, false);
      } else {
        wander(runner);
      }
      return;
    }
    runner.asleep = false;
    // One that does not suit the land any more is more likely to go.
    var suits = landUnder(runner).types.indexOf(runner.type) >= 0;
    if (r < (suits ? 0.06 : 0.3)) {
      leave(runner);
      return;
    }
    // By night most of them sleep, and by day the ones of the night do.
    if ((dark > 0.5) !== (NIGHTLY.indexOf(runner.type) >= 0) && Math.random() < 0.4) {
      if (!visitProp(runner, true)) {
        nap(runner);
        runner.idle = random(12, 22);
        emote(runner, "Zzz", runner.idle - 0.5);
      }
      return;
    }
    // Somebody is at the piano: go and listen.
    if (friend.playTime > 0 && runner.temper !== "shy" && Math.random() < 0.6) {
      var seat = somewhere(friend.x, friend.y + 30, 90);
      runner.mode = "walk";
      walkTo(runner, seat.x, seat.y, 60);
      runner.then = function () {
        runner.mode = "idle";
        runner.idle = random(4, 8);
        runner.facing = friend.x > runner.x ? 1 : -1;
        runner.hop = 1;
        emote(runner, "\u266a", 1.5);
      };
      return;
    }
    // The tide is out: there are things to be had on the bed of the sea.
    if (COMBERS.indexOf(runner.type) >= 0 && Math.random() < 0.3 && comb(runner)) {
      return;
    }
    // A cheese lying about, and nobody looking (he is not let go hungry
    // for it: they leave them be when he is short of them himself).
    if (runner.hunger > 0.35 && (runner.temper === "curious" || runner.temper === "bold") &&
        state.health > 50 && Math.random() < 0.12 && steal(runner)) {
      return;
    }
    // What it needs comes first: rest, a drink, something to chase.
    if (runner.energy < 0.25) {
      if (!visitProp(runner, true)) {
        nap(runner);
      }
      return;
    }
    if (runner.thirst > 0.7 && visitPond(runner)) {
      return;
    }
    if (runner.hunger > 0.6 && runner.temper !== "shy" && hunt(runner)) {
      return;
    }
    r = Math.random();
    if (r < 0.2 && visitProp(runner, false)) {
      return;
    } else if (r < 0.5 && runner.temper !== "aloof" && pairUp(runner)) {
      return;
    } else if (r < 0.62 && runner.temper === "aloof") {
      // Stand about some more.
      runner.mode = "idle";
      runner.idle = random(3, 7);
    } else {
      wander(runner);
    }
  }

  // Playing tag: the one who is "it" runs after the other, who runs from
  // spot to spot, and when it catches up they swap.
  function play(runner) {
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
  function spar(runner) {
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

  // Thomas is French, and says so.
  var SAYINGS = {
    caught: ["Voil\u00e0 !", "Magnifique !", "Et hop !", "Formidable !", "Dans la poche !",
      "Impeccable !", "Nickel chrome !", "Et un de plus !", "Chapeau, Thomas."],
    missed: ["Zut alors !", "Mon Dieu !", "Sacrebleu !", "Oh l\u00e0 l\u00e0\u2026", "Mince !",
      "Fl\u00fbte !", "Nom d'un petit bonhomme !", "Rat\u00e9\u2026", "C'est rat\u00e9, mon vieux.",
      "Sacr\u00e9-C\u0153ur !"],
    shoved: ["A\u00efe !", "Mais enfin !", "Doucement !", "Oh l\u00e0 l\u00e0 !", "\u00c7a va pas, non ?"],
    found: ["Chouette !", "Merci bien !", "Pas mal !", "Tiens, tiens\u2026"],
    house: ["Bonjour !", "Merci, madame !", "Un petit caf\u00e9 ?"],
    empty: ["C'est pas possible\u2026", "Plus rien ! Quelle mis\u00e8re\u2026", "Bof."],
    water: ["Je ne sais pas nager !", "Non merci, trop mouill\u00e9.", "Pas en bateau, l\u00e0-dedans.", "De l'eau ? Je pr\u00e9f\u00e8re le vin.", "Ce n'est pas la Seine, mais non merci."],
    "ice field": ["Brrr, \u00e7a caille !", "Mon Dieu, quel froid !", "On se croirait \u00e0 Lille.", "Une fondue, vite !", "J'ai laiss\u00e9 mon \u00e9charpe \u00e0 Paris."],
    volcano: [
      "Il fait trop chaud !", "Oh l\u00e0 l\u00e0, quelle chaleur !", "\u00c7a br\u00fble !",
      "Trop chaud, beaucoup trop chaud\u2026", "Mon caf\u00e9 bout tout seul !",
      "C'est la canicule ou quoi ?", "Je fonds\u2026",
    ],
    desert: ["J'ai soif\u2026", "Du sable, encore du sable.", "Pas une seule terrasse.", "Un pastis, par piti\u00e9.", "C'est la C\u00f4te d'Azur, sans la c\u00f4te."],
    meadow: ["Ah, la campagne !", "Que c'est joli !", "Il ne manque qu'une nappe \u00e0 carreaux.", "On dirait la Normandie. O\u00f9 sont les vaches ?"],
    // What goes through his head: the anthem, a line at a time, and cheese.
    anthem: [
      "\u266a Allons enfants de la Patrie\u2026", "\u266a Le jour de gloire est arriv\u00e9 !",
      "\u266a Aux armes, citoyens\u2026", "\u266a Formez vos bataillons\u2026",
      "\u266a Marchons, marchons\u2026",
    ],
    cheese: [
      "\ud83e\uddc0 Mmm\u2026 un camembert bien fait\u2026", "\ud83e\uddc0 Du comt\u00e9, 24 mois\u2026",
      "\ud83e\uddc0 Un petit ch\u00e8vre, peut-\u00eatre ?", "\ud83e\uddc0 Roquefort\u2026 ou reblochon ?",
      "\ud83e\uddc0 Une raclette, l\u00e0, tout de suite\u2026", "\ud83e\uddc0 Et un bout de pain avec.",
    ],
    // And not only cheese.
    food: [
      "\ud83c\udf77 J'ai une de ces envies de coq au vin\u2026", "\ud83c\udf77 Un coq au vin, comme chez mamie\u2026",
      "\ud83c\udf57 Coq au vin. Avec des petits lardons.", "\ud83e\udd50 Un croissant, bien beurr\u00e9\u2026",
      "\ud83e\udd56 Une baguette encore chaude\u2026", "\ud83c\udf72 Un b\u0153uf bourguignon qui mijote\u2026",
      "\ud83e\udd5e Des cr\u00eapes ! Au sucre, au citron\u2026", "\ud83c\udf4e Une tarte Tatin, ti\u00e8de\u2026",
      "\ud83c\udf77 Et un petit verre de rouge avec.", "\ud83d\udc14 Ce Pok\u00e9mon ferait un bon coq au vin\u2026 non, non.",
    ],
    // He plays the drums, and would rather be doing that.
    drums: [
      "\ud83e\udd41 Ba-dum tss !", "\ud83e\udd41 Il me manque ma batterie\u2026",
      "\ud83e\udd41 Boum, tchak, boum-boum, tchak !", "\ud83e\udd41 Un petit solo de batterie ?",
      "\ud83e\udd41 Ce soir, r\u00e9p\u00e8te avec le groupe.", "\ud83e\udd41 Qui a pris mes baguettes ?",
      "\ud83e\udd41 En 7/8, c'est plus dr\u00f4le.", "\ud83e\udd41 Un, deux, un-deux-trois-quatre !",
    ],
    crowd: [
      "Trop de monde !", "Laissez-moi respirer !", "Un \u00e0 la fois, s'il vous pla\u00eet !",
      "Du calme, du calme\u2026", "C'est le m\u00e9tro ici ou quoi ?", "Oh l\u00e0 l\u00e0, quelle foule\u2026",
    ],
    ate: ["Miam !", "Ah, du comt\u00e9 !", "Enfin, du fromage !", "D\u00e9licieux.", "\u00c7a, c'est du fromage !"],
    faint: ["Oh l\u00e0 l\u00e0, je me suis \u00e9vanoui\u2026", "Il me fallait du fromage\u2026", "Ouf\u2026 \u00e7a va mieux."],
    hungry: [
      "Du fromage\u2026 par piti\u00e9\u2026", "Un bout de comt\u00e9, je vous en supplie !",
      "Bouhouhou\u2026 pas de fromage\u2026", "Sans fromage, la vie n'a aucun sens.",
      "Mon royaume pour un camembert !", "Maman\u2026 du fromage\u2026",
      "Quelqu'un a vu un brie ? Un tout petit brie ?", "M\u00eame du fromage en tranches, je prends !",
      "Je ne sens plus mes jambes\u2026 c'est le manque de fromage.",
      "Piti\u00e9, m\u00eame la cro\u00fbte, je la mange !", "Toi, l\u00e0, tu as du fromage ? Non ? Personne ?",
      "Je vais mourir ici, sans avoir revu un reblochon\u2026", "Ouin\u2026 ouin\u2026 fromaaage\u2026",
      "On m'avait promis du fromage !", "Adieu, monde cruel et sans fromage.",
    ],
    // What he sees when he shuts his eyes, by then.
    craving: [
      "\ud83e\uddc0 \ud83e\uddc0 \ud83e\uddc0", "\ud83e\uddc0 Une raclette qui coule\u2026", "\ud83e\uddc0 Un mont d'or, \u00e0 la cuill\u00e8re\u2026",
      "\ud83e\uddc0 Tout un plateau, rien que pour moi\u2026", "\ud83e\uddc0 Ce nuage ressemble \u00e0 un brie.",
      "\ud83e\uddc0 Est-ce que la lune est en fromage ?",
    ],
    // To the one that walks with him.
    buddy: ["Allez, viens, {name} !", "On fait \u00e9quipe, {name}, toi et moi.",
      "{name}, tu aimes le fromage, j'esp\u00e8re ?", "En route, {name} !"],
    pal: [
      "Toi au moins, {name}, tu m'\u00e9coutes.", "Tu vois, {name}, en France\u2026",
      "{name}, tu as vu un bistrot, toi ?", "Ne mange pas mon fromage, {name}.",
      "{name}, on fait une pause ? On a bien travaill\u00e9.", "Pas si vite, {name}, j'ai un caf\u00e9 \u00e0 la main.",
      "{name} est d'accord avec moi. N'est-ce pas ?", "Un jour, {name}, je t'emm\u00e8ne \u00e0 Paris.",
    ],
    kept: ["Je le garde pour plus tard.", "Dans le sac, le fromage !", "Un fromage d'avance, c'est la sagesse."],
    spare: ["Heureusement, j'en avais gard\u00e9 un bout !", "Ah ! Le fromage de secours."],
    full: ["Non merci, je n'ai plus faim. Si, si.", "Plus tard. Un fromage, \u00e7a se m\u00e9rite."],
    none: ["Plus de fromage dans le sac\u2026", "Le sac est vide. Tragique."],
    // On the water, and by it.
    aboard: ["Larguez les amarres !", "Oh\u00e9, matelot !", "Tiens, un bateau. Pratique.",
      "\u00c0 l'abordage !", "Je suis le roi de la mer !", "Un p\u00e9dalo aurait suffi."],
    ashore: ["Terre ! Terre !", "Ah, la terre ferme.", "J'ai encore le pied marin.",
      "On a surv\u00e9cu. Un fromage pour f\u00eater \u00e7a ?"],
    sailing: [
      "J'ai le mal de mer\u2026", "Il \u00e9tait un petit navire\u2026 \u266a", "\u00c7a tangue, \u00e7a tangue.",
      "Mon caf\u00e9 ! Attention, mon caf\u00e9 !", "C'est par o\u00f9, la Bretagne ?",
      "Un peu de vent et on est \u00e0 Marseille.", "Je rame, je rame. Et personne ne dit merci.",
      "\u00c7a sent la bouillabaisse, par ici.", "Capitaine Thomas. \u00c7a sonne bien.",
      "Le fromage ne flotte pas. J'ai v\u00e9rifi\u00e9.", "Des moules-frites, ce serait trop demander ?",
    ],
    tideLow: ["La mar\u00e9e est basse. On va aux coques ?", "Tiens, la mer est partie. Elle fait gr\u00e8ve ?",
      "Mar\u00e9e basse ! Comme au Mont-Saint-Michel."],
    tideHigh: ["La mar\u00e9e est haute !", "La mer est revenue. Elle a fini sa pause.",
      "Mar\u00e9e haute. Rangez les serviettes !"],
    nodrums: ["Pas de batterie en bateau : \u00e7a coule.", "La batterie est rest\u00e9e sur la plage."],
    // The game: errands, treasure, night and day, and his companion.
    done: ["Mission accomplie !", "Et voil\u00e0 le travail !", "De rien, de rien. Enfin, si : merci."],
    pearl: ["Une perle ! Pour maman.", "Tiens, un coquillage. Et dedans\u2026", "La mar\u00e9e basse, \u00e7a paie."],
    chest: ["Un tr\u00e9sor ! Je le savais.", "Un coffre ! Pourvu qu'il y ait du fromage.", "Pirate Thomas, pour vous servir."],
    dusk: ["La nuit tombe. L'heure de l'ap\u00e9ro.", "Il fait nuit. Et pas un r\u00e9verb\u00e8re.", "Bonsoir, les fant\u00f4mes."],
    dawn: ["Le jour se l\u00e8ve. Un croissant ?", "Bonjour, soleil. Tu es en retard.", "Ah, le matin. Un caf\u00e9, vite."],
    levelup: ["Bravo, {name} ! Tu grandis.", "{name} progresse. C'est mon entra\u00eenement.", "Chapeau, {name}."],
    thief: ["Mon fromage ! Au voleur !", "H\u00e9 ! C'\u00e9tait le mien !", "Rends-moi \u00e7a, sale b\u00eate !",
      "On me vole mon fromage. En plein jour.", "Il ne l'a m\u00eame pas partag\u00e9."],
    encore: ["Merci, merci !", "Et voil\u00e0 le travail !", "Ba-dum tss !", "Vous \u00eates trop aimables."],
    idle: [
      "Par le Sacr\u00e9-C\u0153ur !", "Sacr\u00e9-C\u0153ur, quelle journ\u00e9e\u2026",
      "Saperlipopette !", "Nom d'une pipe !", "Oh la vache !", "Pur\u00e9e\u2026", "Punaise !",
      "N'importe quoi.", "Bah oui.", "Bof, bof.", "Hop hop hop !", "\u00c7a roule.",
      "C'est pas faux.", "Quelle histoire\u2026", "Crotte de bique !", "Tranquille.",
      "Oh la vache, quelle variance !", "Un petit ap\u00e9ro, non ?", "On n'est pas sortis de l'auberge.",
      "Il pleut des cordes ? Non. Bon.", "Les carottes sont cuites.", "J'ai la p\u00eache !",
      "Bon\u2026", "C'est la vie.", "O\u00f9 est mon caf\u00e9 ?", "Une baguette, peut-\u00eatre ?",
      "Allez, allez !", "Encore un \u00e9chantillon\u2026", "Quelle belle diversit\u00e9 !",
      "Ne, toujours Ne\u2026", "Mon Dieu, quel pedigree !", "Et la recombinaison, alors ?",
      "\u00c7a, c'est un goulot d'\u00e9tranglement.", "Oh l\u00e0 l\u00e0.", "Hmm, pas tr\u00e8s neutre, tout \u00e7a.",
      "Oh l\u00e0 l\u00e0 l\u00e0 l\u00e0 l\u00e0 l\u00e0.",
      "Pfff.",
      "Bah\u2026 bof\u2026 pfff.",
      "Hon hon hon !",
      "Je r\u00e2le, donc je suis.",
      "Ah non, l\u00e0, je dis non.",
      "C'est scandaleux. Je ne sais pas quoi, mais c'est scandaleux.",
      "Je vais \u00e9crire une lettre au maire.",
      "C'est pas ma faute, c'est la gr\u00e8ve.",
      "Je fais gr\u00e8ve dans cinq minutes.",
      "Trente-cinq heures, pas une de plus.",
      "C'est l'heure de la pause. C'est toujours l'heure de la pause.",
      "Je ne suis pas en retard, je suis fran\u00e7ais.",
      "En France, on ferait \u00e7a mieux.",
      "Il est midi quelque part : \u00e0 table !",
      "Du vin \u00e0 midi ? \u00c9videmment, du vin \u00e0 midi.",
      "On dit \u00ab pain au chocolat \u00bb. Point.",
      "Ce n'est pas du champagne, c'est du mousseux.",
      "Le pain d'ici ? Je pr\u00e9f\u00e8re ne pas en parler.",
      "Un Pok\u00e9mon sans beurre, c'est triste.",
      "Quatre-vingt-dix-neuf Pok\u00e9mon. Pas nonante-neuf.",
      "En ao\u00fbt, je suis en vacances. Tout le mois.",
      "C'est compliqu\u00e9. Enfin, c'est fran\u00e7ais.",
      "\u00c7a me fait une belle jambe.",
      "J'ai d'autres chats \u00e0 fouetter.",
      "Faut pas pousser m\u00e9m\u00e9 dans les orties.",
      "Quand les poules auront des dents\u2026",
      "Je ne suis pas dans mon assiette.",
      "Un escargot ? O\u00f9 \u00e7a ? Avec du beurre persill\u00e9 ?",
      "Zidane l'aurait attrap\u00e9 de la t\u00eate.",
      "Hein ? Quoi ? Comment ?",
      "Ce caf\u00e9 est une insulte. Je le bois quand m\u00eame.",
      "Je ne cours pas, je fl\u00e2ne. Nuance.",
      "Mais oui, mais oui.",
      "Une simulation sans fromage, c'est un mod\u00e8le nul.",
      "La d\u00e9rive g\u00e9n\u00e9tique, c'est comme la SNCF : on ne sait jamais o\u00f9 \u00e7a arrive.",
      "Moi, je dis \u00e7a, je dis rien.",
      "C'est le pompon !",
    ],
    // What he has for his friend: a welcome, an answer, and applause.
    visitor: ["Ah, te voil\u00e0, Amjad !", "Salut, mon vieux !", "Tiens, le pianiste !", "Encore lui\u2026",
      "Amjad ! Tu as apport\u00e9 du fromage ?"],
    teased: ["N'importe quoi.", "Tr\u00e8s dr\u00f4le. Vraiment.", "Je ne r\u00e9pondrai pas \u00e0 \u00e7a.",
      "C'est de la jalousie.", "Oh, \u00e7a va, hein.", "Le houmous n'est pas un fromage.", "Pfff.",
      "Ce n'est pas un d\u00e9 \u00e0 coudre, c'est un expresso.", "On en reparlera apr\u00e8s la gr\u00e8ve.",
      "Je vais le dire \u00e0 ta m\u00e8re."],
    bravo: ["Bravo ! Chopin, c'est presque fran\u00e7ais.", "Magnifique ! Il a v\u00e9cu \u00e0 Paris, tu sais.",
      "Pas mal. Il manque une batterie.", "Bravo, Amjad ! Bis !"],
    // He is French: he complains.
    moan: [
      "Personne ne dit bonjour, ici.",
      "Et le service, il est compris ?",
      "Pas un seul bistrot \u00e0 l'horizon. Quel pays.",
      "On marche, on marche, et jamais de terrasse.",
      "Mes pieds. Mes pauvres pieds.",
      "J'avais demand\u00e9 un bureau avec fen\u00eatre.",
      "Ce n'est pas dans mon contrat, \u00e7a.",
      "Je veux parler au responsable.",
      "O\u00f9 sont les toilettes ? Non, s\u00e9rieusement.",
      "Qui a rang\u00e9 la Tour Eiffel ?",
      "\u00c7a manque de ronds-points, par ici.",
      "Trois heures sans manger. C'est inhumain.",
      "\u00c0 Paris, on m'aurait d\u00e9j\u00e0 klaxonn\u00e9.",
      "Je d\u00e9clare cette prairie en gr\u00e8ve.",
      "Encore un lundi. C'est toujours lundi, ici.",
      "Mon syndicat en entendra parler.",
    ],
  };
  var sayTime = 8; // until he next says something of his own accord
  var lastLand = null;
  var lastLine = null;
  var landSaid = 0; // when he last had something to say about where he is
  var waterSaid = 0;
  var boatSaid = 0;
  var tideTurn = 0;
  var HAPPY = ["caught", "found", "house", "meadow", "encore", "ate", "buddy", "kept", "spare", "visitor", "bravo",
    "aboard", "ashore",
    "done", "pearl", "chest", "levelup"];
  var SCARED = ["shoved", "water", "missed", "thief"];
  /* The drums ---------------------------------------------------------------- */

  // He plays the drums: a kit appears in front of him, and whoever is near
  // dances. There is sound only if he was asked to play, with the B key or
  // the button, since a page should not make a noise of its own accord.
  var audio = null;
  var hiss = null;
  var beat = 0;
  var beatTime = 0;
  // Eight steps to the bar: where the bass drum and the snare fall.
  var KICK = [1, 0, 0, 0, 1, 1, 0, 0];
  var SNARE = [0, 0, 1, 0, 0, 0, 1, 0];

  function unlockAudio() {
    var Audio = window.AudioContext || window.webkitAudioContext;
    if (audio === null && Audio) {
      audio = new Audio();
      hiss = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.2), audio.sampleRate);
      var samples = hiss.getChannelData(0);
      for (var j = 0; j < samples.length; j++) {
        samples[j] = Math.random() * 2 - 1;
      }
    } else if (audio !== null && audio.state === "suspended") {
      audio.resume();
    }
  }

  function sound(kind) {
    if (audio === null || audio.state !== "running") {
      return;
    }
    var t = audio.currentTime;
    var gain = audio.createGain();
    gain.connect(audio.destination);
    if (kind === "kick") {
      var drum = audio.createOscillator();
      drum.frequency.setValueAtTime(150, t);
      drum.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      gain.gain.setValueAtTime(0.45, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      drum.connect(gain);
      drum.start(t);
      drum.stop(t + 0.2);
    } else {
      var noise = audio.createBufferSource();
      var filter = audio.createBiquadFilter();
      var length = kind === "hat" ? 0.04 : 0.14;
      noise.buffer = hiss;
      filter.type = "highpass";
      filter.frequency.value = kind === "hat" ? 7000 : 1500;
      gain.gain.setValueAtTime(kind === "hat" ? 0.08 : 0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + length);
      noise.connect(filter);
      filter.connect(gain);
      noise.start(t);
      noise.stop(t + length + 0.02);
    }
  }

  // The kit: hi-hat, snare, bass drum, floor tom and a cymbal, and the two
  // sticks, each of them up or down.
  function drawKit(left, right, crash) {
    var ctx = player.kit.getContext("2d");
    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    }
    ctx.clearRect(0, 0, 34, 20);
    px("#8a8a8a", 4, 6, 1, 13); // the hi-hat
    px("#e0b93f", 1, 5 + left, 8, 1);
    px("#c79a2a", 1, 6 + left, 8, 1);
    px("#8a8a8a", 29, 3, 1, 16); // the cymbal
    px("#e0b93f", 25, 2 + crash, 9, 1);
    px("#c79a2a", 27, 3 + crash, 5, 1);
    px("#8a8a8a", 6, 14, 1, 5); // the snare
    px("#8a8a8a", 10, 14, 1, 5);
    px("#b3261e", 5, 11, 7, 3);
    px("#f4f4f4", 5, 10, 7, 1);
    px("#b3261e", 23, 11, 6, 7); // the floor tom
    px("#f4f4f4", 23, 10, 6, 1);
    px("#8a8a8a", 23, 18, 1, 2);
    px("#8a8a8a", 28, 18, 1, 2);
    px("#7d1a15", 12, 8, 10, 12); // the bass drum
    px("#b3261e", 13, 7, 8, 13);
    px("#f4f4f4", 14, 9, 6, 9);
    px("#e6e6e6", 15, 10, 4, 7);
    px("#b3261e", 16, 12, 2, 3);
    // The sticks.
    var j;
    for (j = 0; j < 5; j++) {
      px("#d9b077", left ? 12 - j : 13 - Math.floor(j / 2), left ? 5 + j : 5 - j, 1, 1);
      px("#d9b077", right ? 20 + j : 19 + Math.floor(j / 2), right ? 5 + j : 5 - j, 1, 1);
    }
  }

  // The boat: a wooden rowing boat, seen from the side, with a little water
  // breaking against it.
  function drawHull(canvas) {
    var ctx = canvas.getContext("2d");
    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    }
    px("#4f3620", 1, 1, 44, 2);
    px("#f3ead2", 2, 1, 42, 1);
    px("#a9783f", 2, 3, 42, 3);
    px("#8f6233", 3, 6, 40, 2);
    px("#6b4a2b", 5, 8, 36, 2);
    px("#4f3620", 8, 10, 30, 1);
    px("#c0392b", 2, 4, 42, 1);
    px("#4f3620", 0, 0, 2, 3);
    px("#4f3620", 44, 0, 2, 3);
    px("#f2fbff", 3, 11, 5, 1);
    px("#f2fbff", 38, 11, 5, 1);
    px("#cdeeff", 9, 12, 28, 1);
    px("#f2fbff", 14, 13, 6, 1);
    px("#f2fbff", 27, 13, 5, 1);
  }

  function startDrums(seconds) {
    if (player.drumTime > 0) {
      return;
    }
    if (player.boat) {
      say("nodrums"); // there is no room for the kit
      return;
    }
    player.drumTime = seconds;
    beat = 0;
    beatTime = 0;
    player.kit.style.display = "block";
    emote(player, "\ud83e\udd41 Un, deux, un-deux-trois-quatre !", 1.6);
    player.thinking = false;
    player.drumming = true;
    player.bubble.classList.remove("thought");
    sayTime = seconds + random(6, 12);
  }

  function stopDrums(bow) {
    player.drumTime = 0;
    player.kit.style.display = "none";
    if (bow) {
      sound("kick");
      sound("snare");
      say("encore");
    }
  }

  // A note that floats up and away.
  function note() {
    var el = document.createElement("span");
    el.className = "note";
    el.textContent = Math.random() < 0.5 ? "\u266a" : "\u266b";
    el.style.left = Math.round(random(10, 80)) + "px";
    el.addEventListener("animationend", function () {
      el.remove();
    });
    player.el.appendChild(el);
  }

  function drum(dt) {
    player.drumTime -= dt;
    beatTime -= dt;
    if (player.drumTime <= 0) {
      stopDrums(true);
      return;
    }
    if (beatTime > 0) {
      return;
    }
    beatTime += 0.21;
    var part = beat % 8;
    var fill = player.drumTime < 1; // a roll to finish
    sound("hat");
    if (KICK[part] || fill) {
      sound("kick");
    }
    if (SNARE[part] || fill) {
      sound("snare");
    }
    drawKit(SNARE[part] || (fill && beat % 2) ? 1 : 0, beat % 2, part === 0 ? 1 : 0);
    player.nod = KICK[part] ? 1 : 0;
    if (beat % 2 === 0) {
      note();
    }
    if (part === 0 || part === 4) {
      // Everybody within earshot stops what it was doing and dances.
      runners.forEach(function (other) {
        var gap = Math.abs(other.x - player.x) + Math.abs(other.y - player.y);
        if (other !== player && !other.aquatic && !other.caught && !other.leaving &&
            other.partner === null && other.scare <= 0 && gap < 300 &&
            other.mode !== "hunt") {
          other.mode = "idle";
          other.then = null;
          other.asleep = false;
          other.idle = 0.9;
          other.hop = 1;
          other.facing = (part === 0) === (other.x < player.x) ? 1 : -1;
          if (Math.random() < 0.12) {
            emote(other, "\u266a", 0.8);
          }
        }
      });
    }
    beat += 1;
  }

  /* Bumping into them -------------------------------------------------------- */

  // What he says when he walks into one of them: something about its type,
  // a greeting by name, or an apology.
  var TOUCH = {
    Normal: ["Coucou, toi !", "Qu'il est doux !"],
    Fire: ["A\u00efe, c'est chaud !", "Ouh, \u00e7a br\u00fble les doigts !"],
    Water: ["Ah non, je suis tout mouill\u00e9 !", "Plouf."],
    Grass: ["Mmm, \u00e7a sent la salade.", "Tiens, \u00e7a pousse bien, ici."],
    Electric: ["Bzzzt ! \u00c7a pique !", "A\u00efe ! 220 volts, au moins !"],
    Ice: ["Brrr, un gla\u00e7on !", "Parfait pour le pastis."],
    Fighting: ["Pardon, pardon, je ne veux pas d'ennuis !", "Tout doux, champion."],
    Poison: ["Beurk !", "\u00c7a ne se mange pas, \u00e7a."],
    Ground: ["Oh, excusez-moi.", "J'ai de la terre partout\u2026"],
    Flying: ["Attention les plumes !", "Cui-cui, toi-m\u00eame."],
    Psychic: ["Il lit dans mes pens\u00e9es ?", "Ne regarde pas dans ma t\u00eate !"],
    Bug: ["Oh, une petite b\u00eate !", "\u00c7a chatouille !"],
    Rock: ["A\u00efe, mon pied !", "Dur comme du vieux pain."],
    Ghost: ["Il y a quelqu'un ?", "Brrr, un courant d'air\u2026"],
    Dragon: ["Gentil, gentil\u2026", "Oh la vache, la b\u00eate !"],
    Dark: ["Oh, pardon monsieur.", "Je n'ai rien vu, rien entendu."],
    Steel: ["Clong ! A\u00efe\u2026", "C'est du solide, \u00e7a."],
    Fairy: ["Oh, trop mignon !", "Qu'il est chou !"],
  };
  var SORRY = [
    "Pardon !", "Oh, excusez-moi !", "Oups, d\u00e9sol\u00e9.", "Tu veux du caf\u00e9 ?",
    "Pousse-toi un peu, mon grand.", "On se conna\u00eet ?", "Apr\u00e8s vous, je vous en prie.",
  ];
  var touchCool = 2;
  var touched = null;
  function touch(dt) {
    touchCool -= dt;
    var near = null;
    for (var j = 0; j < runners.length; j++) {
      var other = runners[j];
      if (other !== player && !other.buddy && !other.aquatic && !other.caught &&
          Math.abs(other.x - player.x) < 30 && Math.abs(other.y - player.y) < 16) {
        near = other;
        break;
      }
    }
    if (near === null) {
      touched = null;
      return;
    }
    if (near === touched || touchCool > 0 || player.drumTime > 0) {
      return;
    }
    touched = near;
    touchCool = 3.5;
    var lines = TOUCH[near.type] || SORRY;
    var r = Math.random();
    var line = r < 0.5 ? lines[Math.floor(Math.random() * lines.length)]
      : r < 0.75 ? (Math.random() < 0.5 ? "Bonjour, " : "Salut, ") + near.entry[0] + " !"
      : SORRY[Math.floor(Math.random() * SORRY.length)];
    emote(player, line, 3);
    player.bubble.classList.remove("thought");
    player.thinking = false;
    player.drumming = false;
    sayTime = random(8, 15);
    // And the other has something to say about it too.
    if (near.temper !== "shy" && near.scare <= 0) {
      near.hop = 1;
      emote(near, near.temper === "bold" ? "!" : "\u266a", 0.9);
    }
  }

  /* Remarks ------------------------------------------------------------------ */

  // He is a population geneticist, and cannot look at one of them without
  // thinking of its catalog entry: the scenario of its models, the size
  // of its population. An @ stands for the name, and a # for the size.
  var SCENARIO_LINES = {
    IsolationMigration: [
      "@ : isolement avec migration. Un classique.", "Deux populations de @, et \u00e7a migre encore !",
    ],
    SecondaryContact: [
      "Contact secondaire chez @\u2026 \u00e7a s'hybride !", "@ : s\u00e9par\u00e9s, puis retrouv\u00e9s. C'est beau.",
    ],
    SteppingStone: [
      "@ en pas japonais : isolement par la distance.", "Cinq d\u00e8mes de @ \u00e0 la queue leu leu.",
    ],
    IslandFounder: [
      "@ a fond\u00e9 une \u00eele. Petit effectif, grosse d\u00e9rive.", "Effet fondateur chez @, \u00e9videmment.",
    ],
    GhostIntrogression: [
      "Il y a un fant\u00f4me dans le g\u00e9nome de @\u2026", "@ : introgression d'une lign\u00e9e fant\u00f4me. Brrr.",
    ],
    SerialFounder: [
      "@ : fondations en s\u00e9rie. Les all\u00e8les surfent !", "Plus @ va loin, moins il a de diversit\u00e9.",
    ],
    Admixture: [
      "@, c'est du m\u00e9tissage r\u00e9cent. f3 n\u00e9gatif !", "Quelles proportions d'admixture, ce @ ?",
    ],
    BoomBust: [
      "@ : goulots \u00e0 r\u00e9p\u00e9tition. Pauvre spectre de fr\u00e9quences.", "\u00c7a monte, \u00e7a descend\u2026 sacr\u00e9 @.",
    ],
    RapidGrowth: [
      "@ en pleine croissance : que de singletons !", "Croissance exponentielle chez @. Tajima n\u00e9gatif !",
    ],
    AncientSamples: [
      "@, un \u00e9chantillon ancien ! Vite, de l'ADN !", "Un fossile ressuscit\u00e9\u2026 et tr\u00e8s consanguin.",
    ],
    Relict: [
      "@ : Ne = #. Bonjour la consanguinit\u00e9 !", "# individus\u2026 quel goulot d'\u00e9tranglement, @ !",
      "@ : que des segments homozygotes, le pauvre.",
    ],
  };
  var REMARKS = [
    "Je s\u00e9quencerais bien @ \u00e0 30x.", "@, tu me donnes un peu d'ADN ?",
    "Il a un bel haplotype, ce @.", "Regarde-moi ce @\u2026 pas tr\u00e8s neutre.",
    "Tajima serait content de voir @.", "@ : Ne = #. Pas mal.",
    "Et ton taux de recombinaison, @ ?", "@ ferait un joli arbre de coalescence.",
    "Tiens, un @. Diplo\u00efde, j'esp\u00e8re.", "Oh, un @ ! Il est en \u00e9quilibre de Hardy-Weinberg ?",
  ];
  function remark() {
    var best = null;
    var bestGap = 260;
    runners.forEach(function (other) {
      var gap = Math.abs(other.x - player.x) + Math.abs(other.y - player.y);
      if (other !== player && !other.buddy && !other.caught && gap < bestGap) {
        best = other;
        bestGap = gap;
      }
    });
    if (best === null) {
      return false;
    }
    var entry = best.entry;
    var lines = SCENARIO_LINES[entry[6]];
    var line;
    if (entry[1] === "PikVol") {
      line = "Pikachu ! L'organisme mod\u00e8le. Cinq mod\u00e8les d\u00e9mographiques !";
    } else if (entry[1] === "DitMut") {
      line = "Ditto : recombinaison bact\u00e9rienne. Va comprendre.";
    } else if (entry[7] >= 200000 && Math.random() < 0.5) {
      line = "@ : Ne = #. La s\u00e9lection doit \u00eatre efficace !";
    } else if (lines !== undefined && Math.random() < 0.7) {
      line = lines[Math.floor(Math.random() * lines.length)];
    } else {
      line = REMARKS[Math.floor(Math.random() * REMARKS.length)];
    }
    var size = entry[7] === undefined ? "?" : String(entry[7]).replace(/\B(?=(\d{3})+$)/g, "\u202f");
    emote(player, line.replace("@", entry[0]).replace("#", size), 4.2);
    player.bubble.classList.remove("thought");
    player.thinking = false;
    player.drumming = false;
    player.facing = best.x > player.x ? 1 : -1;
    sayTime = random(9, 16);
    return true;
  }

  /* Health ------------------------------------------------------------------ */

  // He runs on cheese. He gets hungry as time goes by, the heat of the
  // volcano wears him down, and so does being shoved; a cheese puts it
  // right. With nothing left he faints for a moment, and gets up again.
  var healthBar = document.createElement("div");
  healthBar.className = "meadow-health";
  healthBar.innerHTML = "<span>Thomas</span><i><b></b></i>";
  meadow.appendChild(healthBar);
  var shownHealth = -1;
  function showHealth() {
    var health = Math.max(0, Math.round(state.health));
    if (health !== shownHealth) {
      shownHealth = health;
      healthBar.lastChild.firstChild.style.width = health + "%";
      healthBar.className = "meadow-health" + (health < 25 ? " low" : health < 55 ? " middling" : "");
      healthBar.title = "Health " + health + "/100: cheese restores it";
    }
  }
  // Eat one of the cheeses in the bag.
  function eat(asked) {
    if (state.cheese <= 0) {
      say("none");
    } else if (state.health > 90 && asked) {
      say("full");
    } else {
      state.cheese -= 1;
      state.health = Math.min(100, state.health + 35);
      say(asked ? "ate" : "spare");
      save();
    }
    showHealth();
    showBag();
  }
  function hurt(amount) {
    state.health -= amount;
    if (state.health <= 8 && state.cheese > 0) {
      eat(false); // before he falls over, he remembers the one in the bag
    }
    if (state.health <= 0) {
      // Out cold for a moment, and up again where he fell.
      state.health = 50;
      stopDrums(false);
      player.vx = player.vy = 0;
      player.hops = 1;
      say("faint");
      save();
    }
    showHealth();
  }

  // How he feels shows: 1 is happy, 2 is scared, 3 is stressed.
  var crowdCool = 4;
  var verse = 0;
  function feel(mood, seconds) {
    player.mood = mood;
    player.moodTime = seconds;
  }

  function say(kind, extra) {
    var lines = SAYINGS[kind];
    var line = lines[Math.floor(Math.random() * lines.length)];
    if (line === lastLine && lines.length > 1) {
      line = lines[(lines.indexOf(line) + 1) % lines.length];
    }
    var thought = kind === "anthem" || kind === "cheese" || kind === "food" || kind === "craving";
    if (kind === "anthem") {
      // In order, and from the top again when he gets to the end.
      line = lines[verse % lines.length];
      verse += 1;
    }
    lastLine = line;
    if (buddy !== null) {
      line = line.replace("{name}", buddy.entry[0]);
    }
    emote(player, extra ? extra + " " + line : line, thought ? 4 : 3.4);
    // A thought has a bubble of its own, and he does not move his lips.
    player.bubble.classList.toggle("thought", thought);
    player.drumming = kind === "drums";
    player.thinking = thought;
    if (HAPPY.indexOf(kind) >= 0) {
      feel(1, 2);
      player.hops = kind === "caught" ? 2 : 1;
    } else if (SCARED.indexOf(kind) >= 0) {
      feel(2, 1.8);
    } else if (kind === "hungry" || kind === "craving") {
      feel(4, 5); // in tears
    } else if (kind === "crowd" || kind === "volcano" || kind === "faint" || kind === "teased") {
      feel(3, 3); // sweating
    }
    sayTime = random(5, 10);
    friendSees(kind);
  }

  // The frame is for the legs; the mouth opens when he speaks, and the cup
  // goes up and down with what he says.
  function drawPerson(frame, mouth, cup, side, mood) {
    var ctx = player.person.getContext("2d");
    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    }
    var shake = mood === 2 ? Math.floor(clock * 18) % 2 : 0;
    var key = frame + 5 * mouth + 10 * cup + 40 * (side ? 1 : 0) + 80 * mood + 240 * shake +
      480 * (mood === 1 || mood === 3 || mood === 4 ? Math.floor(clock * 6) % 2 : 0);
    if (key === player.frame) {
      return;
    }
    player.frame = key;
    ctx.clearRect(0, 0, 24, 44);
    var shine = Math.floor(clock * 6) % 2;
    ctx.save();
    ctx.translate(shake, 0); // trembling, when scared
    // Slim faded jeans, and white trainers with stripes. A stride has four
    // parts: one foot out in front and the other behind, then the back
    // leg lifted and passing, and the same again with the legs changed
    // over. Walking sideways the feet go apart; walking up or down the
    // field they only lift in turn.
    function leg(x, reach, lift) {
      px("#93abca", x, 25, 4, 9 - lift);
      px("#b7c9e0", x + 1, 28, 2, 5 - lift);
      px("#93abca", x + reach, 34 - lift, 4, 8);
      px("#b7c9e0", x + reach + 1, 34 - lift, 2, 3);
      px("#7690b4", x + reach + 3, 34 - lift, 1, 8);
      var toe = x + reach - 2;
      px("#fcfcfc", toe, 42 - lift, 6, 2);
      px("#d2d2d2", toe, 43 - lift, 6, 1);
      px("#202020", toe + 2, 42 - lift, 1, 1);
      px("#202020", toe + 4, 42 - lift, 1, 1);
    }
    var reach = side ? 2 : 0;
    if (frame === 1) {
      leg(12, reach, side ? 0 : 0);
      leg(8, -reach, side ? 0 : 2);
    } else if (frame === 2) {
      leg(12, 0, side ? 2 : 0);
      leg(8, 0, 0);
    } else if (frame === 3) {
      leg(8, reach, 0);
      leg(12, -reach, side ? 0 : 2);
    } else if (frame === 4) {
      leg(8, 0, side ? 2 : 0);
      leg(12, 0, 0);
    } else {
      leg(12, 0, 0);
      leg(8, 0, 0);
    }
    px("#7690b4", 11, 30, 1, frame === 0 ? 12 : 4);
    // The rest of him rises a little as one leg passes the other.
    ctx.save();
    ctx.translate(0, frame === 2 || frame === 4 ? -1 : 0);
    px("#7690b4", 8, 26, 8, 1);
    px("#c8a05a", 12, 26, 1, 1);
    var skin = "#f0c8a0";
    var shade = "#dcaa82";
    var beard = "#4a3024";
    var wool = "#232327";
    var fold = "#34343a";
    // His head goes a little from side to side with each step.
    ctx.save();
    ctx.translate(frame === 1 ? -1 : frame === 3 ? 1 : 0, mood === 4 ? 1 : 0); // and hangs
    // A bald head, long more than round, with a shine on it, and ears.
    px(skin, 10, 0, 4, 1);
    px(skin, 9, 1, 6, 6);
    px("#fbe6cc", 10, 1, 2, 1);
    px("#fbe6cc", 9, 2, 1, 1);
    px(shade, 14, 2, 1, 4);
    px(shade, 8, 4, 1, 2);
    px(shade, 15, 4, 1, 2);
    // Soft eyebrows, kind eyes, a little colour in the cheeks.
    px("#a07c5e", 10, 3, 1, 1);
    px("#a07c5e", 13, 3, 1, 1);
    px("#2f2622", 10, 4, 1, 1);
    px("#2f2622", 13, 4, 1, 1);
    px(shade, 11, 5, 2, 1);
    px("#f2ae98", 9, 5, 1, 1);
    px("#f2ae98", 14, 5, 1, 1);
    // A trimmed beard, tapering to the chin, a moustache, and a small
    // smile.
    px(beard, 9, 6, 6, 3);
    px(beard, 10, 9, 4, 1);
    px("#fcfcfc", 11, 7, 2, 1);
    if (mouth === 1) {
      px("#5a1f1a", 10, 8, 4, 1); // open, mid-word
      px("#5a1f1a", 10, 7, 1, 1);
      px("#5a1f1a", 13, 7, 1, 1);
    }
    px("#63432f", 10, 7, mouth === 1 ? 0 : 1, 1);
    px("#63432f", 13, 7, 1, 1);
    px("#63432f", 9, 8, 1, 1);
    if (mood === 1) {
      // Happy: eyebrows up, a grin from ear to ear, and a glow about him.
      px(skin, 10, 3, 1, 1);
      px(skin, 13, 3, 1, 1);
      px("#a07c5e", 10, 2, 1, 1);
      px("#a07c5e", 13, 2, 1, 1);
      px("#fcfcfc", 10, 7, 4, 1);
      px("#e08f7e", 11, 8, 2, 1);
      px("#f2ae98", 9, 5, 1, 2);
      px("#f2ae98", 14, 5, 1, 2);
      px("#ffe97a", 6, 2 + shine, 1, 1);
      px("#ffe97a", 17, 1 + shine, 1, 1);
      px("#ffe97a", 5, 6 - shine, 1, 1);
      px("#ffe97a", 18, 5 - shine, 1, 1);
    } else if (mood === 4) {
      // Crying for cheese: eyebrows up in the middle, a wobbling mouth,
      // and tears that run down into his beard.
      px(skin, 10, 3, 1, 1);
      px(skin, 13, 3, 1, 1);
      px("#6b4a35", 9, 3, 1, 1);
      px("#6b4a35", 10, 2, 1, 1);
      px("#6b4a35", 13, 2, 1, 1);
      px("#6b4a35", 14, 3, 1, 1);
      px(beard, 10, 7, 4, 1);
      px("#3a1512", 11 + shine, 8, 2, 1);
      px("#bfe3f5", 10, 5, 1, 1);
      px("#bfe3f5", 13, 5, 1, 1);
      px("#7fc4ee", 10, 6 + shine, 1, 2);
      px("#7fc4ee", 13, 7 - shine, 1, 2);
      px("#7fc4ee", 9 - shine, 9 + shine, 1, 1);
      px("#7fc4ee", 14 + shine, 10 - shine, 1, 1);
    } else if (mood === 3) {
      // Stressed: eyebrows down in the middle, teeth gritted, eyes going
      // from side to side, and sweat on both sides.
      px(skin, 10, 3, 1, 1);
      px(skin, 13, 3, 1, 1);
      px("#6b4a35", 9, 2, 1, 1);
      px("#6b4a35", 10, 3, 1, 1);
      px("#6b4a35", 13, 3, 1, 1);
      px("#6b4a35", 14, 2, 1, 1);
      px("#fcfcfc", 9, 4, 2, 1);
      px("#fcfcfc", 13, 4, 2, 1);
      px("#2f2622", 9 + shine, 4, 1, 1);
      px("#2f2622", 13 + shine, 4, 1, 1);
      px(beard, 10, 7, 4, 2);
      px("#fcfcfc", 10, 7, 4, 1);
      px("#9a9a9a", 11, 7, 1, 1);
      px("#9a9a9a", 13, 7, 1, 1);
      px("#7fc4ee", 16, 1 + shine, 1, 2);
      px("#7fc4ee", 7, 2 - shine, 1, 2);
      px("#e9a08c", 9, 5, 1, 1);
      px("#e9a08c", 14, 5, 1, 1);
    } else if (mood === 2) {
      // Scared: eyes wide, mouth open, and a drop of sweat.
      px(skin, 10, 3, 1, 1);
      px(skin, 13, 3, 1, 1);
      px("#a07c5e", 9, 2, 2, 1);
      px("#a07c5e", 13, 2, 2, 1);
      px("#fcfcfc", 9, 3, 2, 2);
      px("#fcfcfc", 13, 3, 2, 2);
      px("#2f2622", 10, 4, 1, 1);
      px("#2f2622", 13, 4, 1, 1);
      px(beard, 10, 7, 4, 1);
      px("#3a1512", 11, 7, 2, 2);
      px("#7fc4ee", 16, 1, 1, 2);
      px("#bfe3f5", 16, 1, 1, 1);
      // And the coffee goes everywhere.
      px("#8a5a2b", 9 + shake, 10 - cup, 1, 1);
      px("#8a5a2b", 13 - shake, 9 - cup, 1, 1);
      px("#8a5a2b", 11, 8 - cup + shake, 1, 1);
    }
    ctx.restore();
    // The collar of a shirt, and a dark jumper over it.
    px("#8a3a2c", 10, 10, 4, 1);
    px(wool, 7, 11, 10, 1);
    px(wool, 8, 12, 8, 14);
    px(fold, 10, 19, 1, 5);
    px(fold, 13, 16, 1, 7);
    px(fold, 8, 25, 8, 1);
    // One hand in a pocket, with a watch on the wrist.
    px(wool, 16, 12, 2, 11);
    px(fold, 16, 13, 1, 9);
    px("#0c0c0c", 16, 23, 2, 1);
    px(skin, 16, 24, 1, 2);
    // The other raised, with the little cup.
    px(wool, 6, 12, 2, 6);
    px(wool, 6, 17, 4, 2);
    px("#8a3a2c", 9, 17, 1, 2);
    px(skin, 9, 15 - cup, 2, 2);
    px("#ece3ca", 10, 13 - cup, 3, 3);
    px("#f8f3e4", 10, 13 - cup, 3, 1);
    px("#b5a67f", 11, 14 - cup, 1, 1);
    px("#b5a67f", 10, 15 - cup, 1, 1);
    px("#cfc3a0", 12, 15 - cup, 1, 1);
    ctx.restore();
    ctx.restore();
  }

  function draw(runner) {
    if (runner === player) {
      var pace = Math.abs(runner.vx) + Math.abs(runner.vy);
      var talking = (runner.emoteTime > 0 && !runner.thinking) || runner.drumTime > 0;
      // The stride keeps time with the ground covered, so the feet do
      // not slide.
      var part = pace > 8 && !runner.boat ? 1 + (Math.floor(runner.step / 0.8) % 4) : 0;
      drawPerson(
        part,
        talking && !(runner.drumTime > 0 && runner.emoteTime <= 0) ? Math.floor(clock * 9) % 2 : 0,
        // A wave of the cup with each phrase, and a sway of it in step.
        runner.moodTime > 0 && runner.mood === 1 ? 3 // held up high, in triumph
          : talking && (runner.drumming || runner.drumTime > 0) ? Math.floor(clock * 8) % 2 // tapping it out
          : talking ? (Math.floor(clock * 3.5) % 2) * 2 : part === 2 || part === 4 ? 1 : 0,
        Math.abs(runner.vx) > Math.abs(runner.vy),
        runner.moodTime > 0 ? runner.mood : state.health < 25 ? 4 : 0
      );
    }
    var speed = Math.sqrt(runner.vx * runner.vx + runner.vy * runner.vy);
    var moving = speed > 4;
    var gait = runner.gait;
    var lift = 0;
    var turn = 0;
    var squash = 1;
    if (gait === "hop") {
      // A bound for each stride, and a squash on landing.
      var bound = Math.abs(Math.sin(runner.step * 0.55));
      lift = moving ? Math.round(bound * 11) : 0;
      squash = moving && bound < 0.2 ? 0.88 : 1;
    } else if (gait === "waddle") {
      turn = moving ? Math.sin(runner.step) * 11 : 0;
    } else if (gait === "slither") {
      turn = moving ? Math.sin(runner.step * 0.8) * 9 : 0;
      squash = 0.94;
    } else if (gait === "roll") {
      turn = moving ? (runner.x * 2.2) % 360 : 0;
    } else if (gait === "stomp") {
      lift = moving ? Math.round(Math.abs(Math.sin(runner.step * 0.45)) * 4) : 0;
    } else if (gait === "float" || gait === "blink") {
      lift = 7 + Math.round(Math.sin(clock * 2.2 + runner.phase) * 3);
    } else if (gait === "prowl") {
      squash = moving ? 0.9 : 1;
    } else if (gait === "swim") {
      turn = Math.sin(clock * 2 + runner.phase) * 5;
    } else {
      // Two small steps for each stride, snapped to whole pixels.
      lift = moving ? Math.round(Math.abs(Math.sin(runner.step)) * 2) : 0;
    }
    if (runner.flies && !runner.asleep) {
      // In the air: rising and falling a little, and banking into a turn.
      lift += 14 + Math.round(Math.sin(clock * 3 + runner.phase) * 3);
      if (gait === "fly") {
        turn = Math.max(-14, Math.min(14, runner.vy * 0.2));
      }
    }
    if (runner.hop > 0) {
      lift += Math.round(Math.sin(runner.hop * Math.PI) * 9);
    }
    if (runner === player && runner.drumTime > 0) {
      lift -= runner.nod * 2; // nodding along
    }
    if (runner.boat || runner.aboard) {
      // In the boat, which rides the water.
      lift = 5 + Math.round(Math.sin(clock * 2.4) * 1.5) + (runner.hop > 0 ? Math.round(Math.sin(runner.hop * Math.PI) * 5) : 0);
      turn = Math.sin(clock * 1.2) * 2;
    }
    if (runner.asleep) {
      lift = 0;
      turn = 0;
      squash = 0.85;
    }
    var y = Math.round(runner.y - cam.y);
    runner.el.style.transform =
      "translate3d(" + Math.round(runner.x - cam.x) + "px," + y + "px,0)";
    // Whoever is speaking is in front, so that the words can be read.
    runner.el.style.zIndex = String(runner === player && runner.emoteTime > 0 ? 4500 : y + 1000);
    // The pictures face left, so they are mirrored when walking right.
    runner.body.style.transform =
      "translateY(" + -lift + "px) scale(" + (runner.facing > 0 ? -1 : 1) + "," + squash + ")" +
      " rotate(" + Math.round(turn) + "deg)";
  }

  function step(runner, dt) {
    var wantX = 0;
    var wantY = 0;
    var j;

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

    if (runner === player) {
      // The keys decide where the player goes.
      // The keys, or the stick on a touch screen, which can also be pushed
      // only a little way for a slow walk.
      var kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + stick.x;
      var ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + stick.y;
      var k = Math.max(1, Math.sqrt(kx * kx + ky * ky));
      sayTime -= dt;
      runner.moodTime -= dt;
      // Too many of them too close, and it gets to him. Those that were
      // tagging along take the hint and give him some room.
      crowdCool -= dt;
      if (crowdCool <= 0) {
        crowdCool = 0.5;
        var crowd = runners.filter(function (other) {
          return other !== player && !other.buddy && !other.aquatic && !other.caught &&
            Math.abs(other.x - player.x) < 120 && Math.abs(other.y - player.y) < 80;
        });
        if (crowd.length >= 5) {
          crowdCool = 9;
          say("crowd");
          crowd.forEach(function (other) {
            if (other.mode === "follow" || other.mode === "charge" || other.mode === "idle") {
              other.cool = random(12, 20);
              flee(other, player.x, player.y, 0.9, 70);
            }
          });
        }
      }
      if (sayTime <= 0 && runner.emoteTime <= 0) {
        var whim = Math.random();
        if (state.health < 25) {
          say(whim < 0.3 ? "craving" : "hungry"); // nothing else on his mind
        } else if (runner.boat && whim < 0.45) {
          say("sailing");
        } else if (whim < 0.12 && !runner.boat && Math.abs(runner.vx) + Math.abs(runner.vy) < 5) {
          startDrums(random(5, 8)); // without a sound, unless he was asked before
        } else if (whim > 0.78 && remark()) {
          // Said: something about whoever is nearest.
          whim = 0;
        } else {
          // Mostly whatever comes into his head; the heat only now and then.
          whim = Math.random();
          say(lastLand === "volcano" && whim < 0.2 ? "volcano" :
            buddy !== null && whim > 0.86 ? "pal" : whim < 0.08 ? "anthem" :
            whim < 0.18 ? "cheese" : whim < 0.3 ? "food" : whim < 0.37 ? "drums" :
              whim < 0.57 ? "moan" : "idle");
        }
      }
      var pace = keys.run || stick.x * stick.x + stick.y * stick.y > 0.85 ? 1.7 : 1;
      // How long since he last ran: the ones he walks up to are not alarmed.
      var speedNow = Math.abs(runner.vx) + Math.abs(runner.vy);
      runner.quiet = speedNow > 150 ? 0 : (runner.quiet || 0) + dt;
      runner.walked = (runner.walked || 0) + speedNow * dt;
      if (runner.walked > 260) {
        tutor(0);
      }
      if (speedNow > 30 && !runner.boat && Math.floor(runner.step / 1.6) !== runner.footfall) {
        runner.footfall = Math.floor(runner.step / 1.6);
        blip(95 + Math.random() * 30, 0, 0.035, "triangle", 0.035);
      }
      if (perk(3)) {
        pace *= 1.08;
      }
      // The less cheese he has had, the less strength in his legs: from half
      // his health down he slows, to a shuffle when there is almost none.
      pace *= 0.4 + 0.6 * Math.min(1, Math.max(0, state.health) / 50);
      pace *= sailable(runner.x, runner.y) ? 1 : footing(runner.x, runner.y); // the ground has its say
      // On the water he is in the boat, which is there when he needs it
      // and gone when he steps ashore.
      var afloat = sailable(runner.x, runner.y);
      if (afloat !== runner.boat) {
        runner.boat = afloat;
        runner.el.classList.toggle("afloat", afloat);
        runner.hop = 1;
        if (afloat) {
          stopDrums(false);
        }
        if (Date.now() - boatSaid > 15000 && runner.emoteTime <= 0) {
          boatSaid = Date.now();
          say(afloat ? "aboard" : "ashore");
        }
      }
      if (runner.boat) {
        pace *= 0.9 * (perk(1) ? 1.2 : 1) * (trick() === "boat" ? 1.35 : 1);
      }
      // The tide turns: he has something to say if he can see the sea.
      var turn_ = Math.floor(clock / (TIDE / 2) + 0.5);
      if (turn_ !== tideTurn) {
        tideTurn = turn_;
        if (clock - seaSeen < 1 && clock > 5 && runner.emoteTime <= 0) {
          say(turn_ % 2 ? "tideLow" : "tideHigh");
        }
      }
      // And the going is easier on a path.
      if (pathGap(runner.x / PIXEL, runner.y / PIXEL) < 6) {
        pace *= 1.15;
      }
      if (Math.abs(runner.vx) + Math.abs(runner.vy) > 25) {
        // Where he has just come from: his own one walks there.
        var going = Math.sqrt(runner.vx * runner.vx + runner.vy * runner.vy);
        runner.backX = -runner.vx / going;
        runner.backY = -runner.vy / going;
      }
      if (state.health < 25 && sayTime > 5) {
        sayTime = 5; // and he goes on about it
      }
      hurt(dt * (lastLand === "volcano" && trick() !== "heat" ? 2.2 : 0.25));
      touch(dt);
      wantX = (kx / k) * 125 * pace;
      wantY = (ky / k) * 95 * pace;
      if (runner.drumTime > 0) {
        // Playing, until he is walked off.
        if (Math.abs(kx) + Math.abs(ky) > 0.15) {
          stopDrums(false);
        } else {
          drum(dt);
        }
      }
      pickUp();
    } else if (runner.buddy) {
      // His own one keeps at his heels: a little way behind him, on the
      // side that he has come from, and it stops when he does.
      if (player.boat) {
        var stern = player.facing > 0 ? -1 : 1;
        var swims = runner.type === "Water";
        var sx_ = player.x + stern * (swims ? 78 : runner.flies ? 60 : 24);
        var sy_ = player.y + (swims ? 12 : runner.flies ? -6 : -2);
        var near_ = runner.aboard ? Math.min(1, dt * 7) : 1;
        runner.x += (sx_ - runner.x) * near_;
        runner.y += (sy_ - runner.y) * near_;
        runner.vx = player.vx;
        runner.vy = player.vy;
        runner.facing = player.facing;
        if (!runner.aboard) {
          runner.hop = 1;
        }
        runner.aboard = !swims && !runner.flies;
        runner.afloat = true;
        runner.el.classList.toggle("aboard", runner.aboard);
        runner.el.classList.toggle("swimming", swims);
        return;
      }
      if (runner.afloat) {
        // Ashore again.
        runner.afloat = runner.aboard = false;
        runner.el.classList.remove("aboard", "swimming");
        heel(runner);
        return;
      }
      var bx = player.x + (player.backX || -player.facing) * 50 - runner.x;
      var by = player.y + (player.backY || 0) * 34 - runner.y;
      if (runner.sic) {
        // He has taken aim: in it goes, and the other is worn down by it.
        var quarry = runner.sic;
        bx = quarry.x - runner.x;
        by = quarry.y - runner.y;
        if (Math.abs(bx) + Math.abs(by) < 46) {
          quarry.tired = 5 + level(runner.entry[1]) * 0.5;
          quarry.scare = 0;
          quarry.mode = "idle";
          quarry.idle = 4;
          quarry.then = null;
          emote(quarry, "\ud83d\udcab", 2.2);
          runner.hop = 1;
          runner.sic = null;
          addXp(4);
        }
      }
      runner.trail = (runner.trail || 0) + (Math.abs(runner.vx) + Math.abs(runner.vy)) * dt;
      if (runner.trail > 320) {
        runner.trail = 0;
        addXp(1);
      }
      runner.forage = (runner.forage || 0) + dt;
      if (runner.forage > 85 && trick() === "forage") {
        runner.forage = 0;
        state.cheese += 1;
        emote(runner, "\ud83e\uddc0", 2);
        runner.hops = 2;
        toast("\u2605 " + runner.entry[0] + " has found a cheese for the bag");
        showBag();
      }
      var bd = Math.sqrt(bx * bx + by * by);
      var away = Math.abs(player.x - runner.x) + Math.abs(player.y - runner.y);
      runner.lag = away > 230 ? (runner.lag || 0) + dt : 0;
      if (away > 560 || runner.lag > 2.5 || runner.blocked > 1) {
        // Left behind, or on the wrong side of the water: there it is again.
        heel(runner);
        return;
      }
      if (bd > 14) {
        var keep = Math.min(270, 30 + bd * 2.4);
        wantX = (bx / bd) * keep;
        wantY = (by / bd) * keep;
      } else if (Math.abs(player.vx) + Math.abs(player.vy) < 8) {
        runner.facing = player.x > runner.x ? 1 : -1;
      }
      runner.heart -= dt;
      if (runner.heart <= 0 && runner.emoteTime <= 0) {
        runner.heart = random(10, 22);
        runner.hop = 1;
        emote(runner, Math.random() < 0.6 ? "\u2665" : "\u266a", 1.2);
      }
    } else {
      if (pointer !== null) {
        var px = runner.x - cam.x - pointer.x;
        var py = runner.y - cam.y - 30 - pointer.y;
        var near = Math.sqrt(px * px + py * py);
        if (near < 70 && near > 26) {
          // Something is coming: back away, then carry on from there.
          flee(runner, runner.x - px, runner.y - py, 0.5, 95);
        }
      }
      if (runner.partner !== null) {
        runner.beat -= dt;
        runner.pairTime -= dt;
        if (runner.pairTime <= 0) {
          unpair(runner, runner.mode);
        } else if (runner.mode === "play") {
          play(runner);
        } else {
          spar(runner);
        }
      }
      if (runner.caught) {
        runner.vx = runner.vy = 0;
        return;
      }
      perceive(runner, dt);
      if (runner.under && (runner.mode !== "walk" || runner.scare > 0)) {
        runner.under = false;
        runner.el.classList.remove("burrow");
        runner.hop = 1;
      }
      runner.thirst += dt * 0.012;
      runner.hunger += dt * 0.014;
      if (runner.scare > 0 && !runner.swimming) {
        runner.scare -= dt;
        wantX = runner.awayX * (runner.scareSpeed || 95);
        wantY = runner.awayY * (runner.scareSpeed || 95) * 0.65;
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
          var pace = runner.pace * runner.speed * Math.min(1, 0.35 + distance / 40);
          var free_ = runner.mode === "walk" && runner.then === null && !runner.leaving;
          if (runner.gait === "dash") {
            // A sprint, a stop, a sprint.
            pace *= Math.sin(clock * 2.4 + runner.phase) > -0.2 ? 1.8 : 0.1;
          } else if (runner.gait === "hop") {
            pace *= 0.45 + Math.abs(Math.sin(runner.step * 0.55)) * 1.1;
          } else if (runner.gait === "stomp") {
            pace *= 0.5 + Math.abs(Math.sin(runner.step * 0.45));
          } else if (runner.gait === "slither" || runner.gait === "fly") {
            // Not in a straight line: from side to side, or in a swoop.
            var sway = Math.cos(clock * (runner.gait === "fly" ? 1.6 : 3) + runner.phase) *
              Math.min(pace * 0.6, distance);
            wantX += (-dy / distance) * sway;
            wantY += (dx / distance) * sway;
          } else if (runner.gait === "blink" && free_ && distance > 110 &&
                     Math.random() < dt * 0.5) {
            // Gone from here, and there at once.
            runner.x = runner.tx;
            runner.y = runner.ty;
            runner.vx = runner.vy = 0;
            runner.el.classList.remove("blink");
            void runner.el.offsetWidth;
            runner.el.classList.add("blink");
            return;
          }
          // Under the ground for the long stretches, and up at the end.
          var under = runner.gait === "burrow" && free_ && distance > 50;
          if (under !== runner.under) {
            runner.under = under;
            runner.el.classList.toggle("burrow", under);
            if (!under) {
              runner.hop = 1;
            }
          }
          wantX += (dx / distance) * pace;
          wantY += (dy / distance) * pace;
          runner.energy -= dt * 0.016;
        }
      }
      // Left behind by the window: come back in from one of its sides.
      if (runner.x < cam.x - 220 || runner.x > cam.x + field.clientWidth + 220 ||
          runner.y < cam.y - 160 || runner.y > cam.y + field.clientHeight + 200) {
        if (runner.partner !== null) {
          unpair(runner, "gone");
        }
        enter(runner, false);
        return;
      }
    }

    // Go round the trees and houses, and keep off each other's toes.
    for (j = 0; j < props.length; j++) {
      var qx = runner.x - props[j].x;
      var qy = (runner.y - props[j].y) * 2.5;
      var q = Math.sqrt(qx * qx + qy * qy);
      var room = props[j].room;
      if (q < room && q > 0.01) {
        wantX += (qx / q) * (room - q) * 8;
        wantY += (qy / q) * (room - q) * 4;
      }
    }
    for (j = 0; j < runners.length; j++) {
      var other = runners[j];
      if (other !== runner && runner !== player && !runner.swimming) {
        var sx = runner.x - other.x;
        var sy = (runner.y - other.y) * 2;
        var gap = Math.sqrt(sx * sx + sy * sy);
        if (gap < 44 && gap > 0.01) {
          var push = (44 - gap) * (other === player ? 3 : 1.2);
          wantX += (sx / gap) * push;
          wantY += (sy / gap) * push * 0.5;
        } else if (other === player && gap < 125 && !runner.buddy && !runner.flies &&
                   runner.mode !== "follow" && runner.mode !== "charge") {
          // Round him, and not through him: off to one side as it passes.
          var berth = (125 - gap) * 0.9;
          var side = runner.phase > 3 ? 1 : -1;
          wantX += (sx / gap) * berth - (sy / gap) * berth * 0.6 * side;
          wantY += (sy / gap) * berth * 0.5 + (sx / gap) * berth * 0.4 * side;
        } else if (other !== player && !other.buddy && !runner.buddy && gap < 130 &&
                   runner.mode === "walk" && runner.partner === null) {
          if ((STRONG[other.type] || []).indexOf(runner.type) >= 0) {
            // Give a wide berth to one that could have it for dinner.
            wantX += (sx / gap) * (130 - gap) * 0.5;
            wantY += (sy / gap) * (130 - gap) * 0.25;
          } else if (other.type === runner.type && other.mode === "walk") {
            // And fall in with its own kind.
            wantX += other.vx * 0.25;
            wantY += other.vy * 0.25;
          }
        }
      }
    }

    if (runner.wary > 0) {
      runner.wary -= dt;
    }
    if (runner.tired > 0) {
      // Worn down: it can hardly move.
      runner.tired -= dt;
      wantX *= 0.15;
      wantY *= 0.15;
    }
    // Ease towards the wanted velocity, so that nobody starts, stops or
    // turns in an instant.
    // (A boat is slower still to get going, and to stop.)
    var ease = Math.min(1, dt * (runner !== player ? 5 : runner.boat ? 2.6 : 9));
    runner.vx += (wantX - runner.vx) * ease;
    runner.vy += (wantY - runner.vy) * ease;
    // Those on land keep out of the water, and those in the water keep in
    // it: a step that would cross the shore is not taken.
    var nx = runner.x + runner.vx * dt;
    var ny = runner.y + runner.vy * dt;
    var water = runner.aquatic === true;
    if (runner.flies) {
      water = wet(nx, ny); // over land and water alike
    } else if (runner === player) {
      water = sailable(nx, ny); // on to the water in the boat, but not the lava
    }
    // (One that is somehow on the wrong side may always move.)
    if (runner.leaving || wet(nx, ny) === water || wet(runner.x, runner.y) !== water) {
      runner.x = nx;
      runner.y = ny;
      runner.blocked = 0;
    } else if (wet(nx, runner.y) === water) {
      runner.x = nx;
      runner.vy = 0;
    } else if (wet(runner.x, ny) === water) {
      runner.y = ny;
      runner.vx = 0;
    } else {
      runner.vx = runner.vy = 0;
      runner.blocked = (runner.blocked || 0) + dt;
      if (runner === player && runner.blocked > 0.5 && runner.emoteTime <= 0) {
        runner.blocked = 0;
        if (Date.now() - waterSaid > 12000) {
          waterSaid = Date.now();
          say("water");
        }
      }
      if (runner !== player && !runner.buddy && runner.blocked > 0.6 && runner.partner === null) {
        runner.blocked = 0;
        wander(runner);
      }
    }
    var speed = Math.sqrt(runner.vx * runner.vx + runner.vy * runner.vy);
    runner.step += speed * dt * 0.33;
    if (Math.abs(runner.vx) > 7 && runner.mode !== "spar") {
      runner.facing = runner.vx > 0 ? 1 : -1;
    }
  }

  /* Catching --------------------------------------------------------------- */

  // The state of the game is kept in the browser, so that it is all still
  // there after the page is loaded again.
  function load() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(STORE) || "null");
      if (saved !== null && typeof saved === "object") {
        Object.keys(state).forEach(function (key) {
          if (saved[key] !== undefined && saved[key] !== null) {
            state[key] = saved[key];
          }
        });
      }
    } catch (error) {
      // No storage, or nonsense in it: start afresh.
    }
    bag = [];
    state.caught.forEach(function (id) {
      var entry = data.filter(function (e) {
        return e[1] === id;
      })[0];
      if (entry !== undefined) {
        bag.push(entry);
      }
    });
  }

  function save() {
    state.x = Math.round(player.x);
    state.y = Math.round(player.y);
    state.caught = bag.map(function (entry) {
      return entry[1];
    });
    try {
      window.localStorage.setItem(STORE, JSON.stringify(state));
    } catch (error) {
      // No storage: the game lasts as long as the page.
    }
  }

  // The bag in the corner: a button that opens it, the one that walks with
  // him, and the newest of the rest, each a link to its catalog entry.
  var panel = document.createElement("div");
  panel.className = "meadow-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", PLAYER_NAME + "'s bag");
  meadow.appendChild(panel);
  var panelType = "All";
  var panelPage = "bag";

  function make(tag, className, text) {
    var el = document.createElement(tag);
    if (className) {
      el.className = className;
    }
    if (text !== undefined) {
      el.textContent = text;
    }
    return el;
  }
  function picture(entry) {
    var img = document.createElement("img");
    img.src = entry[3];
    img.alt = entry[0];
    img.loading = "lazy";
    return img;
  }

  function showBag() {
    bagElement.textContent = "";
    var open = make("button", "bag-open", "Bag");
    open.type = "button";
    open.title = "Open the bag (I)";
    open.addEventListener("click", function () {
      togglePanel();
    });
    bagElement.appendChild(open);
    bag.filter(function (entry) {
      return buddy === null || entry !== buddy.entry;
    }).slice(0, 5).forEach(function (entry) {
      var a = document.createElement("a");
      a.href = href(entry);
      a.title = entry[0] + " \u00b7 " + entry[1] + ": open its catalog entry";
      a.appendChild(picture(entry));
      bagElement.appendChild(a);
    });
    hud.textContent = "balls " + state.balls + " \u00b7 cheese " + state.cheese +
      (state.pearls > 0 ? " \u00b7 pearls " + state.pearls : "") +
      " \u00b7 caught " + bag.length + "/" + data.length;
    if (!panel.hidden) {
      showPanel();
    }
  }

  // The bag, opened: what he carries, who walks with him, and all that he
  // has caught, by type. A click on one of them and it walks with him.
  function showPanel() {
    var scroll = panel.lastChild ? panel.lastChild.scrollTop : 0;
    var held = panel.contains(document.activeElement);
    panel.textContent = "";
    var head = make("div", "panel-head");
    head.appendChild(make("b", "", PLAYER_NAME + "'s bag"));
    var close = make("button", "panel-close", "\u00d7");
    close.type = "button";
    close.setAttribute("aria-label", "Close the bag");
    close.addEventListener("click", function () {
      togglePanel(false);
    });
    head.appendChild(close);
    panel.appendChild(head);
    var pages = make("div", "panel-pages");
    [["bag", "Bag"], ["journal", "Journal"]].forEach(function (page) {
      var tab = make("button", panelPage === page[0] ? "on" : "", page[1]);
      tab.type = "button";
      tab.addEventListener("click", function () {
        panelPage = page[0];
        showPanel();
      });
      pages.appendChild(tab);
    });
    panel.appendChild(pages);
    if (panelPage === "journal") {
      showJournal();
      panel.lastChild.scrollTop = scroll;
      if (held) {
        meadow.focus({ preventScroll: true });
      }
      return;
    }

    var things = make("div", "panel-things");
    var balls = make("span", "thing");
    balls.appendChild(make("i", "thing-ball"));
    balls.appendChild(make("span", "", "Balls \u00d7 " + state.balls));
    things.appendChild(balls);
    var cheese = make("span", "thing");
    cheese.appendChild(make("span", "", "\ud83e\uddc0 Cheese \u00d7 " + state.cheese));
    var bite = make("button", "", "Eat (E)");
    bite.type = "button";
    bite.disabled = state.cheese <= 0;
    bite.addEventListener("click", function () {
      eat(true);
    });
    cheese.appendChild(bite);
    things.appendChild(cheese);
    panel.appendChild(things);

    var with_ = make("div", "panel-buddy");
    if (buddy === null) {
      with_.appendChild(make("span", "", bag.length === 0
        ? "Nothing caught yet. Throw a ball at one: click it, or press Space."
        : "Nobody walks with " + PLAYER_NAME + ". Pick one below."));
    } else {
      with_.appendChild(picture(buddy.entry));
      var lv = level(buddy.entry[1]);
      with_.appendChild(make("span", "", "\u2605 " + buddy.entry[0] + " (" + buddy.entry[4] +
        ") \u00b7 level " + lv + (lv < 10 ? " \u00b7 " + (state.xp[buddy.entry[1]] || 0) + "/" + 25 * lv * lv + " xp" : "") +
        " \u00b7 " + (lv >= 2 ? "it " : "at level 2 it ") + TRICKS[trickOf(buddy.entry)]));
      var home = make("button", "", "Back in the bag");
      home.type = "button";
      home.addEventListener("click", function () {
        setBuddy(null);
        save();
        showBag();
      });
      with_.appendChild(home);
    }
    panel.appendChild(with_);

    // By type: only the types that he has any of.
    var types = ["All"];
    bag.forEach(function (entry) {
      if (types.indexOf(entry[4]) < 0) {
        types.push(entry[4]);
      }
    });
    if (types.indexOf(panelType) < 0) {
      panelType = "All";
    }
    if (types.length > 2) {
      var tabs = make("div", "panel-types");
      types.forEach(function (type) {
        var tab = make("button", type === panelType ? "on" : "", type);
        tab.type = "button";
        tab.addEventListener("click", function () {
          panelType = type;
          showPanel();
        });
        tabs.appendChild(tab);
      });
      panel.appendChild(tabs);
    }

    var grid = make("div", "panel-grid");
    bag.forEach(function (entry) {
      if (panelType !== "All" && entry[4] !== panelType) {
        return;
      }
      var chosen = buddy !== null && buddy.entry === entry;
      var slot = make("div", chosen ? "slot chosen" : "slot");
      var pick = make("button", "pick");
      pick.type = "button";
      pick.title = chosen ? entry[0] + " walks with " + PLAYER_NAME
        : "Walk with " + entry[0];
      pick.appendChild(picture(entry));
      pick.appendChild(make("span", "", entry[0]));
      pick.appendChild(make("small", "", entry[4] + (entry[5] === 1 ? " \u00b7 legendary" : "")));
      pick.addEventListener("click", function () {
        if (chosen) {
          return;
        }
        setBuddy(entry);
        say("buddy");
        save();
        showBag();
      });
      slot.appendChild(pick);
      var link = make("a", "", "catalog \u2197");
      link.href = href(entry);
      link.title = entry[0] + " \u00b7 " + entry[1] + ": open its catalog entry";
      slot.appendChild(link);
      grid.appendChild(slot);
    });
    panel.appendChild(grid);
    grid.scrollTop = scroll;
    if (held) {
      meadow.focus({ preventScroll: true }); // what was clicked has gone
    }
  }

  function togglePanel(open) {
    panel.hidden = open === undefined ? !panel.hidden : !open;
    if (!panel.hidden) {
      tutor(3);
      showPanel();
    } else {
      meadow.focus({ preventScroll: true });
    }
  }

  // Walking over a ball picks it up, and calling at a house gets a few
  // more, though not from the same house twice in a minute.
  function pickUp() {
    var j;
    for (j = 0; j < items.length; j++) {
      if (Math.abs(items[j].x - player.x) < 20 && Math.abs(items[j].y - player.y) < 16) {
        state.taken[items[j].key] = 1;
        mapKey = null;
        if (items[j].pearl || items[j].chest) {
          if (items[j].pearl) {
            state.pearls += 1;
            state.balls += 2;
            say("pearl", "+1");
            toast("A pearl (" + state.pearls + " so far) and 2 balls");
          } else {
            state.balls += 6;
            state.cheese += 1;
            say("chest", "+6");
            toast("A chest on the islet: 6 balls and a cheese");
          }
          jingle("pick");
          checkStamps(false);
          showBag();
          save();
          continue;
        }
        jingle("pick");
        if (items[j].cheese) {
          if (state.health > 70) {
            // Not hungry: it goes into the bag, for later.
            state.cheese += 1;
            say("kept", "+1");
            showBag();
          } else {
            state.health = Math.min(100, state.health + 35);
            showHealth();
            say("ate");
          }
          save();
          continue;
        }
        state.balls += 2;
        say("found", "+2");
        showBag();
        save();
      }
    }
    for (j = 0; j < props.length; j++) {
      var prop = props[j];
      if (prop.house && Math.abs(prop.x - player.x) < 34 && player.y - prop.y > 0 && player.y - prop.y < 22) {
        callAt(prop);
      }
    }
  }

  // A throw is in two parts. The first click (or press) takes aim: a ring
  // closes on the one aimed at, again and again. The second throws, and
  // the smaller the ring at that moment the better the throw. The colour
  // of the ring says how good the chances are as things stand.
  var aim = null;
  function throwBall(runner) {
    if (runner.buddy) {
      // His own: a pat on the head.
      runner.hop = 1;
      emote(runner, "\u2665", 1.1);
      return;
    }
    if (runner === player || runner.caught || paused) {
      return;
    }
    if (aim !== null && aim.target === runner) {
      letFly();
      return;
    }
    if (state.balls <= 0) {
      // Nothing to throw: there are balls on the ground and in the houses.
      say("empty");
      return;
    }
    dropAim();
    var el = document.createElement("span");
    el.className = "aim";
    field.appendChild(el);
    aim = { target: runner, t: 0, el: el };
    player.facing = runner.x > player.x ? 1 : -1;
    if (buddy !== null && !player.boat && !runner.aquatic && !runner.flies) {
      buddy.sic = runner; // his own one goes in to wear it down
    }
  }
  function dropAim() {
    if (aim !== null) {
      field.removeChild(aim.el);
      aim = null;
    }
    if (buddy !== null) {
      buddy.sic = null;
    }
  }
  // How big the ring is: from wide to tight, and then wide again.
  function aimSize() {
    return 1.7 - 1.4 * ((aim.t % 1.1) / 1.1);
  }
  // The chances of a catch: better for one that is asleep, or has not been
  // alarmed because he walked up and did not run, or is near, or has been
  // worn down; better for a good throw; and the ones of legend are hard.
  function odds(target, throwBonus) {
    var chance = 0.4 + throwBonus;
    var gap = Math.abs(target.x - player.x) + Math.abs(target.y - player.y);
    if (target.asleep) {
      chance += 0.3;
    } else if (target.scare > 0 || target.mode === "charge") {
      chance -= 0.12;
    } else if (player.quiet > 1.2) {
      chance += 0.15;
    }
    chance += gap < 170 ? 0.1 : gap > 380 ? -0.1 : 0;
    if (target.tired > 0) {
      chance += 0.2;
    }
    if (target.wary > 0) {
      chance -= 0.1;
    }
    if (perk(2)) {
      chance += 0.07;
    }
    if (trick() === "arm") {
      chance += 0.08;
    }
    if (target.entry[5] === 1) {
      chance *= perk(4) ? 0.62 : 0.45;
    }
    return Math.max(0.05, Math.min(0.97, chance));
  }
  function stepAim(dt) {
    if (aim === null) {
      return;
    }
    var target = aim.target;
    aim.t += dt;
    if (target.caught || target.buddy || runners.indexOf(target) < 0 || aim.t > 5.5 ||
        Math.abs(target.x - player.x) > 700) {
      dropAim(); // gone, or he thought about it too long
      return;
    }
    var chance = odds(target, 0.12);
    aim.el.className = "aim " + (chance > 0.72 ? "good" : chance > 0.45 ? "fair" : "poor");
    aim.el.style.transform = "translate3d(" + Math.round(target.x - cam.x) + "px," +
      Math.round(target.y - cam.y - 34) + "px,0) scale(" + aimSize().toFixed(2) + ")";
  }
  function letFly() {
    var runner = aim.target;
    var size = aimSize();
    var bonus = size < 0.62 ? 0.25 : size < 0.95 ? 0.12 : 0;
    var chance = odds(runner, bonus);
    var word = document.createElement("span");
    word.className = "aim-word";
    word.textContent = bonus > 0.2 ? "Perfect!" : bonus > 0 ? "Good" : "Wide\u2026";
    word.style.left = Math.round(runner.x - cam.x) + "px";
    word.style.top = Math.round(runner.y - cam.y - 70) + "px";
    word.addEventListener("animationend", function () {
      word.remove();
    });
    field.appendChild(word);
    dropAim();
    tutor(1);
    jingle("throw");
    state.balls -= 1;
    showBag();
    var el = document.createElement("span");
    el.className = "ball";
    field.appendChild(el);
    if (runner.partner !== null) {
      unpair(runner, "caught");
    }
    runner.caught = true;
    player.facing = runner.x > player.x ? 1 : -1;
    player.hop = 1;
    runners.forEach(function (other) {
      var gap = Math.abs(other.x - runner.x) + Math.abs(other.y - runner.y);
      if (other !== runner && other !== player && !other.buddy && !other.aquatic && gap < 170 &&
          other.temper !== "aloof" && other.temper !== "bold") {
        emote(other, "!", 0.6);
        other.wary = 25; // it saw that, and will not be walked up to for a while
        flee(other, player.x, player.y, 1, 110);
      }
    });
    balls.push({ el: el, x0: player.x, y0: player.y - 40, target: runner, t: 0, odds: chance });
  }

  function stepBalls(dt) {
    balls = balls.filter(function (ball) {
      var target = ball.target;
      ball.t += dt * 1.8;
      var t = Math.min(1, ball.t);
      // An arc from the player to the one it was thrown at.
      var x = ball.x0 + (target.x - ball.x0) * t;
      var y = ball.y0 + (target.y - 24 - ball.y0) * t - Math.sin(t * Math.PI) * 70;
      ball.el.style.transform =
        "translate3d(" + Math.round(x - cam.x) + "px," + Math.round(y - cam.y) + "px,0)" +
        " rotate(" + Math.round(ball.t * 720) + "deg)";
      if (ball.t >= 1 && !ball.hit) {
        ball.hit = true;
        // The legendary ones are hard to catch, and nothing is certain.
        ball.held = Math.random() < ball.odds;
        target.el.classList.add("caught");
        ball.el.classList.add("wobble");
      }
      if (ball.t >= 2.4) {
        field.removeChild(ball.el);
        if (ball.held) {
          bag = [target.entry].concat(bag.filter(function (entry) {
            return entry !== target.entry;
          }));
          say("caught");
          jingle("catch");
          caughtOne(target.entry, landUnder(target).name);
          if (buddy !== null) {
            buddy.hops = 2; // and his own one is pleased for him
          }
          enter(target, false);
        } else {
          // It broke out, and it is not pleased.
          target.caught = false;
          target.el.classList.remove("caught");
          target.hops = 2;
          emote(target, "!", 1);
          say("missed");
          jingle("miss");
          if (!target.aquatic) {
            leave(target);
          }
        }
        showBag();
        save();
        return false;
      }
      return true;
    });
  }

  /* The game ----------------------------------------------------------------- */

  // What makes a game of it: errands for the people in the houses, a
  // journal that is stamped as it fills, night and day, a companion that
  // grows, a little sound for those who ask for it, and a few words at the
  // start on what to do.

  // A line across the top of the field, for news: one at a time.
  var toastElement = make("div", "meadow-toast");
  toastElement.setAttribute("aria-live", "polite");
  meadow.appendChild(toastElement);
  var toasts = [];
  var toastTime = 0;
  function toast(text) {
    toasts.push(text);
  }
  function stepToast(dt) {
    toastTime -= dt;
    if (toastTime <= 0 && toasts.length > 0) {
      toastElement.textContent = toasts.shift();
      toastElement.classList.add("on");
      toastTime = toasts.length > 2 ? 1.6 : 4.2;
    } else if (toastTime <= 0) {
      toastElement.classList.remove("on");
    }
  }

  // Sound: off until it is asked for.
  var soundOn = false;
  function blip(freq, after, length, wave, volume) {
    if (!soundOn || audio === null || audio.state !== "running") {
      return;
    }
    var t = audio.currentTime + after;
    var osc = audio.createOscillator();
    var gain = audio.createGain();
    osc.type = wave || "square";
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(volume || 0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
  var JINGLES = {
    "catch": [523, 659, 784, 1047], miss: [330, 262, 196], pick: [880, 1175],
    errand: [659, 784, 988], done: [523, 784, 659, 1047, 1319], level: [392, 523, 659, 784, 1047],
    stamp: [784, 988, 1175], "throw": [440, 660],
  };
  function jingle(name) {
    JINGLES[name].forEach(function (freq, n) {
      blip(freq, n * 0.09, name === "throw" ? 0.06 : 0.16, name === "miss" ? "sawtooth" : "square", 0.05);
    });
  }
  // The sea, where it is in sight: a wash of noise that swells and dies.
  var washTime = 3;
  function wash(dt) {
    washTime -= dt;
    if (washTime > 0 || !soundOn || audio === null || audio.state !== "running" || clock - seaSeen > 1) {
      return;
    }
    washTime = random(2.6, 4.2);
    var t = audio.currentTime;
    var source = audio.createBufferSource();
    var filter = audio.createBiquadFilter();
    var gain = audio.createGain();
    source.buffer = hiss;
    source.loop = true;
    filter.type = "lowpass";
    filter.frequency.value = 700;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(player.boat ? 0.09 : 0.05, t + 0.9);
    gain.gain.linearRampToValueAtTime(0.001, t + 2.4);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    source.start(t);
    source.stop(t + 2.5);
  }
  function setSound(on) {
    soundOn = on;
    state.sound = on;
    if (on) {
      unlockAudio();
    }
    var button = document.getElementById("sound");
    if (button !== null) {
      button.textContent = on ? "Sound: on" : "Sound: off";
      button.setAttribute("aria-pressed", String(on));
    }
  }

  // The first minute: what to do, a step at a time.
  var TUTOR = [
    "Walk: arrow keys or W A S D. On a phone, drag a finger across the field.",
    "Throw a ball: click a Pok\u00e9mon (or press Space) to aim, and again when the ring is small.",
    "Follow a path to a house: the people there give balls, and errands to run.",
    "Open the bag (I): pick one that you caught to walk with you. J is the journal.",
  ];
  var hint = make("div", "meadow-hint");
  meadow.appendChild(hint);
  function showHint() {
    hint.textContent = state.tut < TUTOR.length ? TUTOR[state.tut] : "";
    hint.hidden = state.tut >= TUTOR.length;
  }
  function tutor(step) {
    if (state.tut === step) {
      state.tut += 1;
      showHint();
    }
  }

  // Night and day. How dark it is, from 0 to 1: most of the time it is day.
  var DAY = 300;
  var dark = 0;
  var night = make("div", "meadow-night");
  meadow.appendChild(night);
  var shownDark = -1;
  function turnDay() {
    var was = dark > 0.5;
    dark = Math.max(0, Math.min(1, (Math.cos((clock / DAY + 0.1 - 0.75) * 2 * Math.PI) - 0.25) / 0.45));
    var shade_ = Math.round(dark * 20) / 20;
    if (shade_ !== shownDark) {
      shownDark = shade_;
      night.style.opacity = String(shade_ * 0.58);
      meadow.classList.toggle("night", shade_ > 0.5);
    }
    if (was !== dark > 0.5 && player.emoteTime <= 0 && clock > 5) {
      say(was ? "dawn" : "dusk");
    }
  }

  // The errands. Somebody at a house wants something: one of a type, a few
  // from one kind of land, or a parcel taken to another house. What is
  // wanted is caught after it is asked for, and the reward is at the house
  // that asked (or, for a parcel, at the house that it is for).
  var errandLine = make("div", "meadow-errand");
  meadow.appendChild(errandLine);
  function otherHouse(prop, seed) {
    var ci = Math.floor(prop.x / PIXEL / PROP_CELL);
    var cj = Math.floor(prop.y / PIXEL / PROP_CELL);
    for (var k = 0; k < 60; k++) {
      var angle = hash(k, seed, 61) * 2 * Math.PI;
      var reach = 7 + hash(k, seed, 62) * 11;
      for (var u = -1; u <= 1; u++) {
        for (var v = -1; v <= 1; v++) {
          var other = propIn(ci + Math.round(Math.cos(angle) * reach) + u, cj + Math.round(Math.sin(angle) * reach) + v);
          if (other !== null && other.house && other.key !== prop.key) {
            return other;
          }
        }
      }
    }
    return null;
  }
  function newErrand(prop) {
    var at = prop.key.split(",");
    var seed = 100 + state.done * 7;
    var r = hash(Number(at[0]), Number(at[1]), seed);
    var r2 = hash(Number(at[0]), Number(at[1]), seed + 1);
    var errand = { house: prop.key, hx: prop.x, hy: prop.y, got: 0, need: 1 };
    var to = r < 0.34 ? otherHouse(prop, seed) : null;
    if (to !== null) {
      errand.kind = "deliver";
      errand.to = to.key;
      errand.tx = to.x;
      errand.ty = to.y;
      errand.reward = 8 + Math.round((Math.abs(to.x - prop.x) + Math.abs(to.y - prop.y)) / 500);
    } else if (r < 0.7) {
      var types = prop.land.types.concat(["Water"]);
      errand.kind = "type";
      errand.type = types[Math.floor(r2 * types.length)];
      errand.need = r2 < 0.35 ? 2 : 1;
      errand.reward = 5 + 3 * errand.need;
    } else {
      errand.kind = "land";
      errand.land = r2 < 0.5 ? prop.land.name : SCENES[Math.floor(r * 40) % 4].name;
      errand.need = 2 + Math.floor(r2 * 2);
      errand.reward = 4 + 3 * errand.need;
    }
    return errand;
  }
  function errandAsk(errand) {
    return errand.kind === "deliver"
      ? "\u201cWould you take this parcel to my cousin? The house is marked on your map.\u201d"
      : errand.kind === "type"
        ? "\u201cCould you catch me " + (errand.need > 1 ? errand.need + " " + errand.type + " types" : "a " + errand.type + " type") + "? Then come back here.\u201d"
        : "\u201cI'd like to hear of " + errand.need + " caught in the " + errand.land + ". Then come back here.\u201d";
  }
  function errandGoal(errand) {
    return errand.kind === "deliver" ? { x: errand.tx, y: errand.ty } : { x: errand.hx, y: errand.hy };
  }
  function errandReady(errand) {
    return errand.kind === "deliver" || errand.got >= errand.need;
  }
  var ARROWS = ["\u2192", "\u2198", "\u2193", "\u2199", "\u2190", "\u2196", "\u2191", "\u2197"];
  function showErrand() {
    var errand = state.errand;
    errandLine.hidden = errand === null;
    if (errand === null) {
      return;
    }
    var goal = errandGoal(errand);
    var dx = goal.x - player.x;
    var dy = goal.y - player.y;
    var way = ARROWS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8] + " " +
      Math.round(Math.sqrt(dx * dx + dy * dy) / 40) + " steps";
    errandLine.textContent = "Errand: " + (errand.kind === "deliver" ? "parcel to the marked house " + way
      : errandReady(errand) ? "done, back to the house " + way
        : errand.kind === "type" ? "catch " + errand.type + " type " + errand.got + "/" + errand.need
          : "catch in the " + errand.land + " " + errand.got + "/" + errand.need);
  }
  function houseBalls() {
    return perk(0) ? 8 : 5;
  }
  // At the door of a house.
  function callAt(prop) {
    var errand = state.errand;
    if (errand !== null && errandReady(errand) &&
        prop.key === (errand.kind === "deliver" ? errand.to : errand.house)) {
      state.houses[prop.key] = Date.now();
      state.balls += errand.reward;
      state.cheese += 1;
      state.done += 1;
      state.errand = null;
      mapKey = null;
      toast("\u201cThank you!\u201d Errand done: " + errand.reward + " balls and a cheese");
      say("done", "+" + errand.reward);
      jingle("done");
      addXp(15);
      checkStamps(false);
      showErrand();
      showBag();
      save();
      return;
    }
    if (state.houses[prop.key] && Date.now() - state.houses[prop.key] < 60000) {
      return;
    }
    state.houses[prop.key] = Date.now();
    state.balls += houseBalls();
    say("house", "+" + houseBalls());
    tutor(2);
    if (errand === null) {
      state.errand = newErrand(prop);
      mapKey = null;
      toast(errandAsk(state.errand));
      jingle("errand");
      showErrand();
    }
    showBag();
    save();
  }
  // Something has been caught: it counts for the errand, and in the journal.
  function caughtOne(entry, land) {
    var errand = state.errand;
    state.lands[land] = (state.lands[land] || 0) + 1;
    if (errand !== null && errand.got < errand.need &&
        ((errand.kind === "type" && entry[4] === errand.type) ||
         (errand.kind === "land" && land === errand.land))) {
      errand.got += 1;
      mapKey = null;
      if (errand.got >= errand.need) {
        toast("That is what was asked for. Back to the house: it is marked on the map.");
        jingle("errand");
      }
      showErrand();
    }
    addXp(12);
    // (The bag has it only after this.)
    window.setTimeout(function () {
      checkStamps(false);
    }, 0);
  }

  // The journal. A stamp for each of three marks reached: of each type, in
  // each kind of land, in pearls and in errands. Stamps add up to perks.
  var TYPE_TOTAL = {};
  data.forEach(function (entry) {
    TYPE_TOTAL[entry[4]] = (TYPE_TOTAL[entry[4]] || 0) + 1;
  });
  var TYPES = Object.keys(TYPE_TOTAL).sort();
  var PERKS = [
    [2, "The houses give 8 balls, not 5"], [4, "The boat is quicker"],
    [7, "A steadier arm: better chances with every throw"], [11, "He walks faster"],
    [16, "The ones of legend are less wary of him"],
  ];
  var stampCount = 0;
  function perk(n) {
    return stampCount >= PERKS[n][0];
  }
  function tallies() {
    var rows = [];
    var have = {};
    bag.forEach(function (entry) {
      have[entry[4]] = (have[entry[4]] || 0) + 1;
    });
    TYPES.forEach(function (type) {
      rows.push({ key: "t:" + type, name: type, count: have[type] || 0,
        marks: [Math.min(3, TYPE_TOTAL[type]), Math.min(10, TYPE_TOTAL[type]), TYPE_TOTAL[type]], group: "type" });
    });
    SCENES.forEach(function (scene) {
      rows.push({ key: "l:" + scene.name, name: scene.name, count: state.lands[scene.name] || 0,
        marks: [5, 15, 40], group: "land" });
    });
    rows.push({ key: "p", name: "pearls", count: state.pearls, marks: [3, 10, 25], group: "other" });
    rows.push({ key: "e", name: "errands", count: state.done, marks: [1, 5, 15], group: "other" });
    return rows;
  }
  function checkStamps(quiet) {
    var before = stampCount;
    var fresh = 0;
    tallies().forEach(function (row) {
      row.marks.forEach(function (mark, n) {
        var key = row.key + ":" + n;
        if (row.count >= mark && !state.stamps[key]) {
          state.stamps[key] = 1;
          fresh += 1;
          if (!quiet) {
            state.balls += 3;
            toast("A stamp in the journal: " + row.name + " \u00d7 " + mark + ". 3 balls");
          }
        }
      });
    });
    stampCount = Object.keys(state.stamps).length;
    if (fresh > 0 && !quiet) {
      jingle("stamp");
      PERKS.forEach(function (one) {
        if (before < one[0] && stampCount >= one[0]) {
          toast("A perk: " + one[1].toLowerCase() + "!");
        }
      });
      showBag();
    }
  }

  // His companion grows: it learns from walking with him, from each catch
  // and each errand, and at the second level it has a trick, which goes
  // with its type.
  var TRICK_OF = {
    Water: "boat", Ice: "boat", Fire: "heat", Rock: "heat", Ground: "heat", Dragon: "heat",
    Flying: "scout", Psychic: "scout", Ghost: "scout",
    Grass: "forage", Bug: "forage", Fairy: "forage", Poison: "forage",
  };
  var TRICKS = {
    boat: "pulls the boat along faster", heat: "keeps the heat of the volcano off him",
    scout: "spots cheese from afar: it shows bigger on the map",
    forage: "finds him a cheese now and then",
    arm: "wears them down: better chances with every throw",
  };
  function level(id) {
    return Math.min(10, 1 + Math.floor(Math.sqrt((state.xp[id] || 0) / 25)));
  }
  function trickOf(entry) {
    return TRICK_OF[entry[4]] || "arm";
  }
  function trick() {
    return buddy !== null && level(buddy.entry[1]) >= 2 ? trickOf(buddy.entry) : null;
  }
  function buddyTag() {
    buddy.tag.textContent = "\u2605 " + buddy.entry[0] + " \u00b7 Lv " + level(buddy.entry[1]);
  }
  function addXp(amount) {
    if (buddy === null) {
      return;
    }
    var id = buddy.entry[1];
    var before = level(id);
    state.xp[id] = (state.xp[id] || 0) + amount;
    if (level(id) > before) {
      buddy.hops = 3;
      emote(buddy, "\u2605", 1.6);
      buddyTag();
      toast("\u2605 " + buddy.entry[0] + " is now level " + level(id) +
        (before === 1 ? ": it " + TRICKS[trickOf(buddy.entry)] : ""));
      jingle("level");
      if (player.emoteTime <= 0) {
        say("levelup");
      }
      mapKey = null;
      if (!panel.hidden) {
        showPanel();
      }
    }
  }

  // The journal, in the bag.
  function showJournal() {
    var box = make("div", "panel-errand");
    var errand = state.errand;
    if (errand === null) {
      box.appendChild(make("span", "", "No errand. Call at a house: somebody always wants something. Done so far: " + state.done));
    } else {
      box.appendChild(make("span", "", errandLine.textContent + " \u00b7 reward " + errand.reward + " balls and a cheese"));
      var drop = make("button", "", "Give it up");
      drop.type = "button";
      drop.addEventListener("click", function () {
        state.errand = null;
        mapKey = null;
        showErrand();
        save();
        showPanel();
      });
      box.appendChild(drop);
    }
    panel.appendChild(box);
    var perks = make("div", "panel-perks");
    perks.appendChild(make("b", "", "Stamps: " + stampCount));
    PERKS.forEach(function (one, n) {
      perks.appendChild(make("span", perk(n) ? "on" : "", (perk(n) ? "\u2713 " : one[0] + ": ") + one[1]));
    });
    panel.appendChild(perks);
    var grid = make("div", "panel-journal");
    var group = null;
    tallies().forEach(function (row) {
      if (row.group !== group) {
        group = row.group;
        grid.appendChild(make("h4", "", group === "type" ? "Caught, by type" : group === "land" ? "Caught, by land" : "And besides"));
      }
      var line = make("div", "tally");
      line.appendChild(make("span", "", row.name));
      var bar = make("i", "");
      var fill = make("b", "");
      fill.style.width = Math.round(100 * Math.min(1, row.count / row.marks[2])) + "%";
      bar.appendChild(fill);
      line.appendChild(bar);
      line.appendChild(make("small", "", row.count + "/" + row.marks[2]));
      var stamps = make("em", "");
      row.marks.forEach(function (mark, n) {
        var one = make("u", state.stamps[row.key + ":" + n] ? "on" : "", String(mark));
        one.title = "A stamp at " + mark;
        stamps.appendChild(one);
      });
      line.appendChild(stamps);
      grid.appendChild(line);
    });
    panel.appendChild(grid);
  }

  // What goes on all the time.
  var errandTime = 0;
  function stepGame(dt) {
    stepToast(dt);
    stepAim(dt);
    turnDay();
    wash(dt);
    errandTime -= dt;
    if (errandTime <= 0) {
      errandTime = 0.5;
      showErrand();
    }
  }

  /* The map ------------------------------------------------------------------ */

  // A small map of the country round about: the kinds of land, the lakes,
  // the path, the houses, and the cheeses that have not been eaten. It is
  // drawn again only when he has moved on, or eaten one.
  var map = document.createElement("canvas");
  map.width = 88;
  map.height = 66;
  map.className = "meadow-map";
  meadow.appendChild(map);
  var mapKey = null;
  var MAP = 2 * TILE; // the pixels of the land to one pixel of the map

  function drawMap() {
    var cx = Math.floor(player.x / PIXEL / MAP);
    var cy = Math.floor(player.y / PIXEL / MAP);
    var key = cx + "," + cy + "," + field.clientWidth + "," + field.clientHeight +
      (state.health < 40) + (trick() === "scout") +
      (state.errand === null ? "" : state.errand.house + errandReady(state.errand));
    if (key === mapKey) {
      return;
    }
    mapKey = key;
    var ctx = map.getContext("2d");
    var w = map.width;
    var h = map.height;
    var x0 = cx - w / 2;
    var y0 = cy - h / 2;
    var i, j, land;
    for (j = 0; j < h; j++) {
      for (i = 0; i < w; i++) {
        var lx = (x0 + i) * MAP + TILE;
        var ly = (y0 + j) * MAP + TILE;
        land = landAt(lx, ly);
        ctx.fillStyle = lakeTile(Math.floor(lx / TILE), Math.floor(ly / TILE))
          ? (waterKind(Math.floor(lx / TILE), Math.floor(ly / TILE)) === "sea" ? SEA[2] : land.pool[2])
          : wooded(lx, ly) ? land.backColours[1] : land.ground[0];
        ctx.fillRect(i, j, 1, 1);
      }
    }
    var road, at;
    for (road = Math.round((y0 * MAP - 20) / ROW) - 1; (road - 1) * ROW < (y0 + h) * MAP; road++) {
      for (i = 0; i < w; i++) {
        at = Math.round(roadY((x0 + i) * MAP, road) / MAP - y0);
        if (at >= 0 && at < h) {
          ctx.fillStyle = landAt((x0 + i) * MAP, (y0 + at) * MAP).path[1];
          ctx.fillRect(i, at, 1, 1);
        }
      }
    }
    for (road = Math.round((x0 * MAP - 70) / COL) - 1; (road - 1) * COL < (x0 + w) * MAP; road++) {
      for (j = 0; j < h; j++) {
        at = Math.round(roadX((y0 + j) * MAP, road) / MAP - x0);
        if (at >= 0 && at < w) {
          ctx.fillStyle = landAt((x0 + at) * MAP, (y0 + j) * MAP).path[1];
          ctx.fillRect(at, j, 1, 1);
        }
      }
    }
    var cell = PROP_CELL / MAP;
    for (j = Math.floor(y0 / cell); j * cell < y0 + h; j++) {
      for (i = Math.floor(x0 / cell); i * cell < x0 + w; i++) {
        var prop = propIn(i, j);
        if (prop !== null && prop.house) {
          ctx.fillStyle = "#3a2416";
          ctx.fillRect(Math.round(prop.x / PIXEL / MAP - x0) - 1, Math.round(prop.y / PIXEL / MAP - y0) - 1, 3, 3);
          ctx.fillStyle = "#e0553f";
          ctx.fillRect(Math.round(prop.x / PIXEL / MAP - x0), Math.round(prop.y / PIXEL / MAP - y0), 1, 1);
        }
      }
    }
    cell = ITEM_CELL / MAP;
    for (j = Math.floor(y0 / cell); j * cell < y0 + h; j++) {
      for (i = Math.floor(x0 / cell); i * cell < x0 + w; i++) {
        var item = itemIn(i, j);
        if (item !== null && item.cheese && !state.taken[item.key]) {
          // Bigger when he needs one badly, so that it can be found.
          var need = state.health < 40 || trick() === "scout" ? 1 : 0;
          ctx.fillStyle = "#1b1b1b";
          ctx.fillRect(Math.round(item.x / MAP - x0) - need, Math.round(item.y / MAP - y0) - need, 1 + 2 * need, 1 + 2 * need);
          ctx.fillStyle = "#ffd400";
          ctx.fillRect(Math.round(item.x / MAP - x0), Math.round(item.y / MAP - y0), 1, 1);
        }
      }
    }
    // Where the errand is to be taken: a flag, at the edge if it is off
    // the map.
    if (state.errand !== null) {
      var goal = errandGoal(state.errand);
      var gx = Math.max(2, Math.min(w - 3, Math.round(goal.x / PIXEL / MAP - x0)));
      var gy = Math.max(2, Math.min(h - 3, Math.round(goal.y / PIXEL / MAP - y0)));
      ctx.fillStyle = "#1b1b1b";
      ctx.fillRect(gx - 2, gy - 2, 5, 5);
      ctx.fillStyle = errandReady(state.errand) ? "#ff4fd8" : "#9a9a9a";
      ctx.fillRect(gx - 1, gy - 1, 3, 3);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(gx, gy, 1, 1);
    }
    // What can be seen in the window, and where he is.
    var vw = field.clientWidth / PIXEL / MAP;
    var vh = field.clientHeight / PIXEL / MAP;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(w / 2 - vw / 2) + 0.5, Math.round(h / 2 - vh * 0.62) + 0.5, Math.round(vw), Math.round(vh));
    ctx.fillStyle = "#1b1b1b";
    ctx.fillRect(w / 2 - 2, h / 2 - 2, 4, 4);
    ctx.fillStyle = "#ff3b30";
    ctx.fillRect(w / 2 - 1, h / 2 - 1, 2, 2);
  }

  /* The window on the world ------------------------------------------------ */

  // The window follows the player, a little behind.
  function follow(dt) {
    var wantX = player.x - field.clientWidth / 2;
    var wantY = player.y - field.clientHeight * 0.62;
    var ease = dt === null ? 1 : Math.min(1, dt * 4);
    cam.x += (wantX - cam.x) * ease;
    cam.y += (wantY - cam.y) * ease;
  }

  function render() {
    drawGround();
    drawItems();
    drawMap();
    placeProps();
    runners.forEach(draw);
    drawFriend();
    drawAngel();
    torchLight();
    var land = landUnder(player).name;
    var depthHere = lakeDepth(Math.floor(player.x / PIXEL / TILE), Math.floor(player.y / PIXEL / TILE));
    var kindHere = depthHere > 0 ? waterKind(Math.floor(player.x / PIXEL / TILE), Math.floor(player.y / PIXEL / TILE)) : null;
    label.textContent = player.boat ? { sea: "the sea", lake: "a lake", ice: "icy water" }[kindHere] || land
      : kindHere === "sea" && !wet(player.x, player.y) && pathGap(player.x / PIXEL, player.y / PIXEL) > 5
        ? "low tide" : land;
    if (dark > 0.5) {
      label.textContent += " \u00b7 night";
    }
    if (land !== lastLand) {
      // Somewhere new: he has an opinion about it.
      if (lastLand !== null && player.emoteTime <= 0 && Date.now() - landSaid > 40000 &&
          Math.random() < 0.5) {
        landSaid = Date.now();
        say(land);
      }
      lastLand = land;
    }
  }

  // Take the player somewhere else, a long way off, with a short fade.
  function travel() {
    meadow.classList.add("fading");
    window.setTimeout(function () {
      var angle = random(0, Math.PI * 2);
      var here = landUnder(player);
      for (var attempt = 0; attempt < 12; attempt++) {
        player.x += Math.cos(angle) * 1500;
        player.y += Math.sin(angle) * 1500;
        if (landUnder(player) !== here && !wet(player.x, player.y)) {
          break;
        }
      }
      follow(null);
      drawGround(); // so that the pools there are known
      friendGoes(random(2, 4)); // his friend will find him again
      angelGoes(random(6, 9)); // and so will the other
      runners.forEach(function (runner) {
        if (runner.buddy) {
          heel(runner);
        } else if (runner !== player) {
          enter(runner, true);
        }
      });
      render();
      meadow.classList.remove("fading");
    }, reduced ? 0 : 450);
  }

  function frame(now) {
    if (last !== null && !paused) {
      var dt = Math.min((now - last) / 1000, 0.05);
      clock += dt;
      turnTide();
      saveTime += dt;
      if (saveTime > 3) {
        saveTime = 0;
        save();
      }
      for (var j = 0; j < runners.length; j++) {
        step(runners[j], dt);
      }
      stepBalls(dt);
      stepFriend(dt);
      stepAngel(dt);
      stepGame(dt);
      follow(dt);
      render();
    }
    last = now;
    window.requestAnimationFrame(frame);
  }

  function release(count) {
    for (var j = 0; j < count && runners.length < MAX; j++) {
      var runner = makeRunner();
      enter(runner, true);
      runners.push(runner);
    }
  }

  function recall(count) {
    for (var j = 0; j < count && runners.length > (buddy === null ? 1 : 2); j++) {
      var gone = runners.pop();
      if (gone.partner !== null) {
        unpair(gone, "gone");
      }
      field.removeChild(gone.el);
    }
  }

  function resize() {
    canvas.width = Math.ceil(meadow.clientWidth / PIXEL);
    canvas.height = Math.ceil(meadow.clientHeight / PIXEL);
    render();
  }

  /* The controls ----------------------------------------------------------- */

  // Throw at whoever is nearest.
  function throwNearest() {
    var nearest = null;
    var gap = 300;
    runners.forEach(function (runner) {
      var d = Math.abs(runner.x - player.x) + Math.abs(runner.y - player.y);
      if (runner !== player && !runner.buddy && !runner.caught && d < gap) {
        nearest = runner;
        gap = d;
      }
    });
    if (aim !== null) {
      letFly(); // the second press throws
    } else if (nearest !== null) {
      throwBall(nearest);
    }
  }

  // For a touch screen: dragging a finger across the field walks him, and
  // there are buttons to throw and to play the drums. They are on the
  // field itself, and shown on devices whose pointer is a finger, or as
  // soon as the field is touched.
  var stickElement = document.createElement("div");
  stickElement.className = "meadow-stick";
  stickElement.setAttribute("aria-label", "Walk");
  stickElement.innerHTML = "<span></span>";
  meadow.appendChild(stickElement);
  var pad = document.createElement("div");
  pad.className = "meadow-pad";
  pad.innerHTML =
    '<button type="button" class="pad-throw" aria-label="Throw a ball"><i></i></button>' +
    '<button type="button" class="pad-drums" aria-label="Play the drums">\ud83e\udd41</button>';
  meadow.appendChild(pad);
  var stickPointer = null;

  // A finger put down on the field and dragged is the stick: he walks the
  // way it is dragged, and faster the further it goes. The ring shows
  // where the finger came down.
  var stickOrigin = null;
  var REACH = 46;
  function moveStick(event) {
    var dx = event.clientX - stickOrigin.x;
    var dy = event.clientY - stickOrigin.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > REACH) {
      dx *= REACH / d;
      dy *= REACH / d;
    }
    stick.x = dx / REACH;
    stick.y = dy / REACH;
    // A little play in the middle, so that a tap does not walk.
    if (Math.abs(stick.x) + Math.abs(stick.y) < 0.25) {
      stick.x = stick.y = 0;
    }
    stickElement.firstChild.style.transform =
      "translate(" + Math.round(dx) + "px," + Math.round(dy) + "px)";
  }
  function dropStick(event) {
    if (event.pointerId === stickPointer) {
      stickPointer = null;
      stickOrigin = null;
      stick.x = stick.y = 0;
      stickElement.classList.remove("held");
      stickElement.firstChild.style.transform = "";
    }
  }
  meadow.addEventListener("pointerdown", function (event) {
    var target = event.target;
    if (event.pointerType === "mouse" || stickPointer !== null ||
        (target.closest && target.closest("a, button, .meadow-pad, .meadow-bag, .meadow-panel"))) {
      return; // a tap on one of them, or on a button, is a tap
    }
    var box = meadow.getBoundingClientRect();
    stickPointer = event.pointerId;
    stickOrigin = { x: event.clientX, y: event.clientY };
    stickElement.style.left = Math.round(event.clientX - box.left) + "px";
    stickElement.style.top = Math.round(event.clientY - box.top) + "px";
    stickElement.classList.add("held");
    meadow.classList.add("touch");
    moveStick(event);
  });
  window.addEventListener("pointermove", function (event) {
    if (event.pointerId === stickPointer) {
      moveStick(event);
    }
  });
  window.addEventListener("pointerup", dropStick);
  window.addEventListener("pointercancel", dropStick);
  pad.firstChild.addEventListener("click", function (event) {
    event.stopPropagation();
    throwNearest();
  });
  pad.lastChild.addEventListener("click", function (event) {
    event.stopPropagation();
    unlockAudio();
    if (player.drumTime > 0) {
      stopDrums(true);
    } else {
      startDrums(9);
    }
  });
  window.addEventListener("touchstart", function () {
    meadow.classList.add("touch");
  }, { passive: true, once: true });

  var KEYS = {
    ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
    a: "left", d: "right", w: "up", s: "down", Shift: "run",
  };
  // The keys are ours only while the field has the focus, so that the arrow
  // keys scroll the page as usual the rest of the time.
  meadow.addEventListener("focusin", function () {
    active = true;
  });
  meadow.addEventListener("focusout", function (event) {
    // To a button on the field, or to the bag, is not away from it.
    if (!meadow.contains(event.relatedTarget)) {
      active = false;
      keys = {};
    }
  });
  meadow.addEventListener("pointerdown", function () {
    meadow.focus({ preventScroll: true });
  });
  window.addEventListener("keydown", function (event) {
    var key = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (active && (event.key === " " || event.key === "Enter") && event.target === meadow) {
      event.preventDefault();
      throwNearest();
      return;
    }
    if (active && (event.key === "b" || event.key === "B")) {
      unlockAudio();
      startDrums(9);
      return;
    }
    if (soundOn) {
      unlockAudio(); // it may not start until a key or a click
    }
    if (active && (event.key === "i" || event.key === "I")) {
      panelPage = "bag";
      togglePanel();
      return;
    }
    if (active && (event.key === "j" || event.key === "J")) {
      panelPage = "journal";
      togglePanel(panel.hidden ? true : undefined);
      return;
    }
    if (active && (event.key === "e" || event.key === "E")) {
      eat(true);
      return;
    }
    if (active && event.key === "Escape") {
      if (!panel.hidden) {
        togglePanel(false);
        return;
      }
      setBig(false);
    }
    if (active && key !== undefined && !event.metaKey && !event.ctrlKey) {
      keys[key] = true;
      idleTime = -600; // somebody is at the keys: no more travelling
      event.preventDefault();
    }
  });
  window.addEventListener("keyup", function (event) {
    var key = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (key !== undefined) {
      keys[key] = false;
    }
  });
  meadow.addEventListener("pointermove", function (event) {
    if (event.pointerType === "touch") {
      return; // a finger is not something to run from
    }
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
  document.getElementById("scenery").addEventListener("click", function () {
    idleTime = Math.min(idleTime, 0);
    travel();
  });
  if (document.getElementById("sound") !== null) {
    document.getElementById("sound").addEventListener("click", function () {
      setSound(!soundOn);
      jingle("pick");
      save();
      meadow.focus({ preventScroll: true });
    });
  }
  meadow.addEventListener("pointerdown", function () {
    if (soundOn) {
      unlockAudio();
    }
  });
  document.getElementById("drums").addEventListener("click", function () {
    unlockAudio();
    startDrums(9);
    meadow.focus({ preventScroll: true });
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
  // The field can be dragged taller by its corner, or fill the window.
  if (window.ResizeObserver) {
    new window.ResizeObserver(resize).observe(meadow);
  } else {
    window.addEventListener("resize", resize);
  }
  function setBig(big) {
    meadow.classList.toggle("big", big);
    document.getElementById("big").textContent = big ? "Small" : "Fill the window";
    meadow.focus({ preventScroll: true });
  }
  document.getElementById("big").addEventListener("click", function () {
    setBig(!meadow.classList.contains("big"));
  });
  document.getElementById("meadow-close").addEventListener("click", function () {
    setBig(false);
  });
  document.getElementById("reset").addEventListener("click", function () {
    // Start again: back to the start, with an empty bag.
    setBuddy(null);
    state = {
      x: 0, y: 0, balls: START_BALLS, health: 100, caught: [], taken: {}, houses: {},
      cheese: 0, buddy: null,
    errand: null, done: 0, lands: {}, stamps: {}, xp: {}, pearls: 0, tut: 0, sound: false,
    };
    state.sound = soundOn;
    state.tut = TUTOR.length; // he has been here before
    dropAim();
    toasts = [];
    showHint();
    showErrand();
    showHealth();
    bag = [];
    stampCount = 0;
    player.x = 0;
    player.y = pathY(0) * PIXEL;
    follow(null);
    drawGround();
    runners.forEach(function (runner) {
      if (runner !== player) {
        enter(runner, true);
      }
    });
    showBag();
    save();
    render();
  });
  window.addEventListener("pagehide", save);

  /* The friend --------------------------------------------------------------- */

  // Thomas has a friend, who turns up soon after he does, on foot and in a
  // good jacket, and stays about him from then on, strolling close by. He says what his family would say, laughs a great deal,
  // mostly at Thomas and at France, and plays Chopin on a piano that is
  // there whenever he wants one. A click on him, and he plays.
  var FRIEND_NAME = "Amjad"; // what the tag over him says
  var FRIEND = {
    boat: [
      "Habibi, wait! My boat is slower. It has a piano in it.",
      "My uncle had a boat. Bigger. Much bigger.",
      "You row, Thomas. I am the captain.",
      "A boat! My mother says: never trust water you cannot drink.",
      "Ya Thomas, is this the ferry to Marseille?",
    ],
    hello: [
      "Habibi! Ya Thomas! I was five minutes away. For an hour.",
      "Salam, ya Thomas! Did you eat? You look thin. Eat.",
      "Yalla, Thomas! Still walking? My family would have taken the car.",
      "Ahlan, ahlan! The Frenchman is loose in the field again!",
      "Thomas, habibi! I came as fast as I could. Inshallah-fast.",
      "Marhaba! Who let France out without a baguette?",
    ],
    wisdom: [
      "Wallah, my mother thinks \u201cI'm full\u201d is an opening offer.",
      "Inshallah means yes. Also no. Mostly \u201cwe will see\u201d, habibi.",
      "I said \u201cyalla bye\u201d forty minutes ago. I am still at the door.",
      "My cousin can get you these Pok\u00e9mon cheaper. Wallah.",
      "Tea without three sugars is hot water with regrets.",
      "Bukra, habibi. Everything is bukra. Tomorrow never comes. Beautiful.",
      "I have forty cousins. Effective population size: one wedding.",
      "Khalas, I'm leaving. \u2026After one more tea.",
      "You paid full price for that ball? Ya haram. Nobody haggled?",
      "My teta would feed this whole meadow. Twice. And pack leftovers.",
      "Mashallah, look at that one! Don't tell it, it will get the evil eye.",
      "We say goodbye, then we talk at the car for an hour.",
      "Shway shway, habibi. The species are not going anywhere.",
      "Hummus is a food group. Wallah, I checked.",
      "Only three hundred guests? So, a small family dinner.",
      "My uncle has a theory about your coalescent. He has a theory about everything.",
    ],
    tease: [
      "Four hundred cheeses and not one hummus. Explain, ya Thomas.",
      "That is not a coffee, habibi. That is a thimble with ambitions.",
      "Oh l\u00e0 l\u00e0! Hon hon hon! \u2026Am I doing it right?",
      "On strike again? You have been walking for two minutes.",
      "A baguette is bread that refused to become pita.",
      "You cried. Over cheese. Wallah, I saw it.",
      "Thirty-five hours a week? My mother cooks that before lunch.",
      "Two kisses to say hello? We do three. You lose, France.",
      "Say \u201cthe\u201d, Thomas. No, \u201cthe\u201d. Not \u201cze\u201d.",
      "You eat snails, and my grape leaves are \u201cadventurous\u201d?",
      "Your anthem is so angry, habibi. Who hurt you?",
      "The whole country shuts in August. Even my cousin's shop stays open.",
      "Stop shrugging. \u2026That was a shrug. \u2026That too.",
      "A drummer! Mashallah. Every pianist needs somebody to keep time, badly.",
      "You complain like it is a sport. France would take the gold.",
      "Is it true you put butter on the butter?",
    ],
    piano: [
      "\ud83c\udfb9 Yalla. A little Chopin.",
      "\ud83c\udfb9 Sit, sit. Nocturne, opus 9, number 2.",
      "\ud83c\udfb9 Khalas, enough talking. Chopin!",
      "\ud83c\udfb9 Listen, habibi. This one is for your cheese.",
    ],
    after: [
      "Chopin lived in Paris and stayed Polish. Smart man.",
      "You're welcome, habibi. No, no, stay seated.",
      "Now you, on the drums! \u2026No. Please, no.",
      "My teta cried at that one. Then she asked if I had eaten.",
    ],
    bye: [
      "Yalla bye, habibi! \u2026I said bye. I'm going. \u2026Really.",
      "Khalas, I'm late. Inshallah I was there an hour ago.",
      "Ma'a salama, Thomas! Eat something that isn't cheese!",
      "Bukra, habibi! Same field!",
      "Yalla, I go. My mother has called eleven times.",
    ],
    laugh: ["HAHAHA!", "Hahahaha!", "HA! Hahaha!", "Hahaha, wallah!", "Hihihi\u2026 HAHAHA!"],
    // What he has to say about what happens to Thomas while he is there.
    sees: {
      missed: [
        "HAHAHA! My teta throws better!", "Yalla, again! HAHAHA!",
        "Wallah, that one landed in Marseille! Hahaha!",
      ],
      shoved: [
        "HAHAHA! It doesn't like the French either!", "Hahaha! Say pardon, Thomas!",
      ],
      water: ["Hahaha! Habibi, it's a puddle!", "HAHAHA! France cannot swim!"],
      faint: ["Ya Allah! Somebody bring cheese! \u2026Hahaha, he's fine."],
      hungry: ["Habibi, stop crying. Here, hummus. \u2026No? HAHAHA!"],
      caught: ["Mashallah! Ya batal!", "Yalla! That's my Frenchman!"],
    },
  };

  // The opening of the Nocturne in E flat, opus 9 number 2: the tune, as
  // [when, which note, how long] in quavers, and under it a chord for each
  // of the four beats of a bar, as the bass note and the notes above it.
  var QUAVER = 0.24;
  var TUNE = [
    [0, 70, 1],
    [1, 79, 5], [6, 77, 0.5], [6.5, 79, 0.5], [7, 77, 2], [9, 75, 3], [12, 70, 1],
    [13, 79, 2], [15, 72, 1], [16, 84, 2], [18, 79, 1], [19, 82, 3], [22, 80, 2], [24, 79, 1],
    [25, 77, 3], [28, 79, 2], [30, 74, 1], [31, 75, 3], [34, 72, 3],
    [37, 70, 3], [40, 86, 2], [42, 84, 1], [43, 82, 1], [44, 80, 1], [45, 79, 1], [46, 80, 1],
    [47, 72, 1], [48, 74, 1],
    [49, 75, 6],
  ];
  var E_FLAT = [39, 55, 58, 63];
  var C_SEVENTH = [40, 55, 58, 60];
  var F_MINOR = [41, 56, 60, 65];
  var B_FLAT_SEVENTH = [34, 56, 58, 62];
  var CHORDS = [
    E_FLAT, E_FLAT, E_FLAT, E_FLAT,
    C_SEVENTH, F_MINOR, B_FLAT_SEVENTH, B_FLAT_SEVENTH,
    B_FLAT_SEVENTH, B_FLAT_SEVENTH, E_FLAT, E_FLAT,
    E_FLAT, B_FLAT_SEVENTH, B_FLAT_SEVENTH, B_FLAT_SEVENTH,
  ];
  var NOCTURNE = 55 * QUAVER + 0.5; // how long it takes him, in seconds

  var friend = {
    x: 0, y: 0, vx: 0, vy: 0, facing: 1, step: 0, hop: 0, hops: 0,
    mode: "away", wait: random(4, 8), queue: [], walking: false, patience: 0, away: 1,
    ox: 62, oy: 3, strollTime: 0, pianoCool: 0,
    emoteTime: 0, laughTime: 0, playTime: 0, noteTime: 0,
    answer: null, answerTime: 0, seen: null, seenTime: 0, seenCool: 0,
    asked: false, frame: -1, pianoFrame: -1, out: null,
  };
  friend.el = document.createElement("a");
  friend.el.className = "runner player friend";
  friend.el.innerHTML =
    '<span class="tag"></span><span class="emote"></span><span class="shadow"></span>' +
    '<span class="body"><canvas class="person" width="24" height="44"></canvas></span>' +
    '<canvas class="piano" width="34" height="20"></canvas>' +
    '<canvas class="hull" width="46" height="14"></canvas>';
  friend.body = friend.el.querySelector(".body");
  friend.tag = friend.el.querySelector(".tag");
  friend.bubble = friend.el.querySelector(".emote");
  friend.person = friend.el.querySelector(".person");
  friend.piano = friend.el.querySelector(".piano");
  friend.tag.textContent = FRIEND_NAME;
  friend.boat = false;
  drawHull(friend.el.querySelector(".hull"));
  friend.el.setAttribute("role", "button");
  friend.el.setAttribute("aria-label", FRIEND_NAME + ", a friend of " + PLAYER_NAME + ": plays Chopin when asked");
  friend.el.style.display = "none";
  friend.el.addEventListener("click", function (event) {
    // Asked to play, so there may be sound.
    event.preventDefault();
    event.stopPropagation();
    unlockAudio();
    if (friend.playTime > 0 || friend.queue.indexOf("play") >= 0) {
      return;
    }
    if (friend.mode === "visit") {
      friend.queue = friend.queue.filter(function (act) {
        return act !== "piano";
      });
      friend.queue.unshift("piano");
      friend.wait = Math.min(friend.wait, 0.3);
    } else {
      friend.asked = true;
    }
  });
  field.appendChild(friend.el);

  // One of them, and not the one before: each is said once before any of
  // them is said again.
  function pick(lines) {
    if (lines.left === undefined || lines.left.length === 0) {
      lines.left = lines.slice().sort(function () {
        return Math.random() - 0.5;
      });
    }
    return lines.left.pop();
  }

  function friendSays(text, seconds) {
    friend.bubble.textContent = text;
    friend.bubble.className = "emote on";
    friend.emoteTime = seconds;
  }

  function friendLaughs(seconds) {
    friendSays(pick(FRIEND.laugh), seconds);
    friend.laughTime = seconds;
    friend.hops = 1;
  }

  // What Thomas has to say to that, in a moment.
  function answerWith(kind, seconds) {
    friend.answer = kind;
    friend.answerTime = seconds;
  }

  function tone(out, midi, when, length, loud) {
    var string = audio.createOscillator();
    var gain = audio.createGain();
    var ring = Math.max(0.7, length * 1.5);
    string.type = midi < 52 ? "sine" : "triangle";
    string.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(loud, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + ring);
    string.connect(gain);
    gain.connect(out);
    string.start(when);
    string.stop(when + ring + 0.05);
  }

  // The whole of it is set going at once, through a gain of its own, so
  // that it can be cut short if he has to go.
  function playNocturne() {
    if (audio === null || audio.state !== "running") {
      return;
    }
    var out = audio.createGain();
    var start = audio.currentTime + 0.1;
    out.connect(audio.destination);
    friend.out = out;
    TUNE.forEach(function (played) {
      tone(out, played[1], start + played[0] * QUAVER, played[2] * QUAVER, 0.22);
    });
    CHORDS.forEach(function (chord, beat) {
      var when = start + (1 + beat * 3) * QUAVER;
      tone(out, chord[0], when, 3 * QUAVER, 0.2);
      for (var j = 1; j < 3; j++) {
        for (var k = 1; k < chord.length; k++) {
          tone(out, chord[k], when + j * QUAVER, QUAVER * 1.3, 0.06);
        }
      }
    });
    E_FLAT.forEach(function (midi, k) {
      tone(out, midi, start + 49 * QUAVER, 6 * QUAVER, k === 0 ? 0.2 : 0.07);
    });
  }

  function hush() {
    if (friend.out !== null) {
      friend.out.gain.setTargetAtTime(0, audio.currentTime, 0.08);
      friend.out = null;
    }
  }

  // The piano, seen from the front: the keys along the top, one of them
  // lit while it sounds, the case, the legs and the pedals.
  function drawPiano(lit) {
    if (lit === friend.pianoFrame) {
      return;
    }
    friend.pianoFrame = lit;
    var ctx = friend.piano.getContext("2d");
    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    }
    ctx.clearRect(0, 0, 34, 20);
    px("#141214", 1, 5, 32, 1);
    px("#f8f5ec", 2, 6, 30, 3);
    px("#cfc8b8", 2, 8, 30, 1);
    var j;
    for (j = 0; j < 15; j++) {
      px("#b9b2a2", 3 + j * 2, 6, 1, 3);
      if (j % 7 !== 2 && j % 7 !== 6) {
        px("#141214", 3 + j * 2, 6, 1, 2);
      }
    }
    if (lit >= 0) {
      px("#ffd84a", 2 + lit * 2, 7, 1, 2);
    }
    px("#141214", 1, 6, 1, 3);
    px("#141214", 32, 6, 1, 3);
    px("#1c1a1c", 1, 9, 32, 7);
    px("#3a3438", 1, 9, 32, 1);
    px("#2a262a", 3, 11, 28, 1);
    px("#c79a2a", 15, 12, 4, 1);
    px("#141214", 3, 16, 2, 4);
    px("#141214", 29, 16, 2, 4);
    px("#2a262a", 16, 16, 2, 3);
    px("#e0b93f", 14, 19, 2, 1);
    px("#e0b93f", 18, 19, 2, 1);
  }

  // Dark wavy hair to the jaw, a full beard, a navy jacket over a blue
  // shirt. The frame is for the legs, as for Thomas; the pose is for the
  // arms: 0 at his sides, 1 and 2 a hand in the air as he makes his point,
  // 3 and 4 at the keys. Laughing, his eyes shut and his head goes back.
  function paintFriend(frame, mouth, pose, side, laugh) {
    var key = frame + 5 * mouth + 10 * pose + 50 * (side ? 1 : 0) + 100 * laugh;
    if (key === friend.frame) {
      return;
    }
    friend.frame = key;
    var ctx = friend.person.getContext("2d");
    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    }
    var cloth = "#3b3f4c";
    var crease = "#2a2d38";
    function leg(x, reach, lift) {
      px(cloth, x, 25, 4, 9 - lift);
      px(cloth, x + reach, 34 - lift, 4, 8);
      px(crease, x + reach + 3, 34 - lift, 1, 8);
      px("#6a4426", x + reach - 2, 42 - lift, 6, 2);
      px("#3a2414", x + reach - 2, 43 - lift, 6, 1);
    }
    ctx.clearRect(0, 0, 24, 44);
    var reach = side ? 2 : 0;
    if (frame === 1) {
      leg(12, reach, 0);
      leg(8, -reach, side ? 0 : 2);
    } else if (frame === 2) {
      leg(12, 0, side ? 2 : 0);
      leg(8, 0, 0);
    } else if (frame === 3) {
      leg(8, reach, 0);
      leg(12, -reach, side ? 0 : 2);
    } else if (frame === 4) {
      leg(8, 0, side ? 2 : 0);
      leg(12, 0, 0);
    } else {
      leg(12, 0, 0);
      leg(8, 0, 0);
    }
    px(crease, 11, 30, 1, frame === 0 ? 12 : 4);
    ctx.save();
    ctx.translate(0, frame === 2 || frame === 4 ? -1 : 0);
    var skin = "#eec39c";
    var shade = "#d9a47d";
    var hair = "#1e1a1c";
    var wave = "#3d3438";
    var beard = "#2a2224";
    var navy = "#22305a";
    var lapel = "#152040";
    var shirt = "#8fb4e3";
    ctx.save();
    ctx.translate(frame === 1 ? -1 : frame === 3 ? 1 : 0, laugh === 2 ? -1 : 0);
    // The hair: thick on top, swept to one side, and down past the ears
    // in waves.
    px(hair, 9, 0, 6, 1);
    px(hair, 8, 1, 8, 2);
    px(hair, 7, 2, 1, 6);
    px(hair, 16, 2, 1, 6);
    px(hair, 8, 3, 1, 6);
    px(hair, 15, 3, 1, 6);
    px(hair, 6, 6, 1, 2);
    px(hair, 17, 6, 1, 2);
    px(wave, 10, 0, 2, 1);
    px(wave, 13, 1, 2, 1);
    px(wave, 7, 5, 1, 1);
    px(wave, 16, 4, 1, 1);
    px(skin, 9, 2, 6, 5);
    px(hair, 9, 2, 2, 1);
    px(hair, 14, 2, 1, 1);
    px(shade, 14, 3, 1, 3);
    // Dark eyebrows, warm eyes, and the beard, with a smile in it.
    px("#2a2022", 10, 3, 1, 1);
    px("#2a2022", 13, 3, 1, 1);
    px("#2f2622", 10, 4, 1, 1);
    px("#2f2622", 13, 4, 1, 1);
    px(shade, 12, 5, 1, 1);
    px(beard, 9, 6, 6, 3);
    px(beard, 10, 9, 4, 1);
    px(skin, 9, 6, 1, 1);
    px(skin, 14, 6, 1, 1);
    px("#e39a88", 11, 7, 2, 1);
    if (mouth === 1) {
      px("#5a1f1a", 10, 7, 4, 1);
      px("#fcfcfc", 11, 7, 2, 1);
    }
    if (laugh > 0) {
      // Eyes shut tight, mouth as wide as it goes, and a tear or two.
      px(skin, 10, 4, 1, 1);
      px(skin, 13, 4, 1, 1);
      px("#2f2622", 9, 4, 2, 1);
      px("#2f2622", 13, 4, 2, 1);
      px("#5a1f1a", 10, 7, 4, 2);
      px("#fcfcfc", 10, 7, 4, 1);
      px("#e08f7e", 11, 8, 2, 1);
      px("#7fc4ee", laugh === 1 ? 9 : 14, 5, 1, 1);
    }
    ctx.restore();
    // The jacket, open over the shirt.
    px(shirt, 10, 10, 4, 1);
    px(navy, 7, 11, 10, 1);
    px(navy, 8, 12, 8, 14);
    px(shirt, 11, 11, 2, 4);
    px(lapel, 10, 11, 1, 5);
    px(lapel, 13, 11, 1, 5);
    px(lapel, 11, 15, 2, 1);
    px("#0d1326", 12, 18, 1, 1);
    px("#0d1326", 12, 21, 1, 1);
    px(lapel, 8, 25, 8, 1);
    if (pose === 3 || pose === 4) {
      // Both hands at the keys, one going down as the other comes up.
      px(navy, 6, 12, 2, 8);
      px(navy, 16, 12, 2, 8);
      px(navy, 7, 19, 2, 1);
      px(navy, 15, 19, 2, 1);
      px(skin, 8, pose === 3 ? 20 : 21, 2, 2);
      px(skin, 14, pose === 3 ? 21 : 20, 2, 2);
    } else {
      if (pose === 1) {
        px(navy, 6, 12, 2, 3);
        px(navy, 4, 10, 2, 4);
        px(skin, 4, 8, 2, 2);
      } else {
        px(navy, 6, 12, 2, 11);
        px(lapel, 7, 13, 1, 9);
        px(skin, 6, 23, 2, 2);
      }
      if (pose === 2) {
        px(navy, 16, 12, 2, 3);
        px(navy, 18, 10, 2, 4);
        px(skin, 18, 8, 2, 2);
      } else {
        px(navy, 16, 12, 2, 11);
        px(lapel, 16, 13, 1, 9);
        px(skin, 16, 23, 2, 2);
      }
    }
    ctx.restore();
  }

  // What he does on a visit, one thing after another. Each of these does
  // its part and says how long until the next.
  var ACTS = {
    hello: function () {
      friendSays(pick(FRIEND.hello), 4);
      friend.hops = 1;
      answerWith("visitor", 2.4);
      return 4.8;
    },
    wisdom: function () {
      friendSays(pick(FRIEND.wisdom), 4.6);
      if (Math.random() < 0.6) {
        friend.queue.unshift("laugh");
      }
      return 4.8;
    },
    tease: function () {
      friendSays(pick(FRIEND.tease), 4.4);
      friend.queue.unshift("laugh");
      if (Math.random() < 0.7) {
        answerWith("teased", 5);
      }
      return 4.5;
    },
    laugh: function () {
      friendLaughs(1.9);
      return 2.6;
    },
    piano: function () {
      friendSays(pick(FRIEND.piano), 2.3);
      friend.queue.unshift("play");
      return 2.2;
    },
    play: function () {
      friend.playTime = NOCTURNE;
      friend.pianoCool = 90;
      friend.noteTime = 0;
      friend.piano.style.display = "block";
      drawPiano(-1);
      playNocturne();
      friend.queue.unshift("bow");
      return NOCTURNE;
    },
    bow: function () {
      friend.hops = 1;
      answerWith("bravo", 0.2);
      friend.queue.unshift("after");
      return 3;
    },
    after: function () {
      friendSays(pick(FRIEND.after), 4.2);
      friend.queue.unshift("laugh");
      return 4.3;
    },
    bye: function () {
      friendSays(pick(FRIEND.bye), 4);
      return 3.4;
    },
  };

  // In from one side of the window, to wherever Thomas is.
  function friendArrives() {
    var acts = ["tease", "wisdom", Math.random() < 0.5 ? "tease" : "wisdom"];
    if (friend.asked) {
      acts.unshift("piano");
    } else if (Math.random() < 0.75) {
      acts.splice(1 + Math.floor(Math.random() * 3), 0, "piano");
    }
    friend.asked = false;
    friend.queue = ["hello"].concat(acts);
    friend.x = Math.random() < 0.5 ? cam.x - 50 : cam.x + field.clientWidth + 50;
    friend.y = player.y + random(-30, 30);
    friend.vx = friend.vy = 0;
    friend.mode = "coming";
    friend.walking = true;
    friend.patience = 10;
    friend.wait = 0;
    friend.answer = friend.seen = null;
    friend.emoteTime = friend.laughTime = friend.playTime = 0;
    friend.bubble.className = "emote";
    friend.el.style.display = "block";
  }

  // Gone, until the next time.
  function friendGoes(seconds) {
    hush();
    friend.mode = "away";
    friend.wait = seconds;
    friend.playTime = friend.emoteTime = friend.laughTime = 0;
    friend.answer = friend.seen = null;
    friend.bubble.className = "emote";
    friend.piano.style.display = "none";
    friend.el.style.display = "none";
  }

  // Something has happened to Thomas, and he saw it.
  function friendSees(kind) {
    if (friend.mode === "visit" && friend.playTime <= 0 && friend.seenCool <= 0 &&
        FRIEND.sees[kind] !== undefined && Math.random() < 0.75) {
      friend.seen = kind;
      friend.seenTime = 0.8;
      friend.seenCool = 7;
    } else {
      angelSees(kind);
    }
  }

  function friendNote() {
    var el = document.createElement("span");
    el.className = "note";
    el.textContent = Math.random() < 0.5 ? "\u266a" : "\u266b";
    el.style.left = Math.round(random(10, 80)) + "px";
    el.addEventListener("animationend", function () {
      el.remove();
    });
    friend.el.appendChild(el);
  }

  function stepFriend(dt) {
    var f = friend;
    if (f.mode === "away") {
      f.wait -= dt;
      if (f.wait <= 0 && player.drumTime <= 0) {
        friendArrives();
      }
      return;
    }
    if (f.hop > 0) {
      f.hop = Math.max(0, f.hop - dt * 2.6);
    } else if (f.hops > 0) {
      f.hops -= 1;
      f.hop = 1;
    }
    if (f.emoteTime > 0) {
      f.emoteTime -= dt;
      if (f.emoteTime <= 0) {
        f.bubble.className = "emote";
      }
    }
    f.laughTime -= dt;
    f.seenCool -= dt;
    // Thomas waits for him to finish before starting on something of his
    // own, and answers when he has been given something to answer.
    if (f.emoteTime > 0 || f.playTime > 0) {
      sayTime = Math.max(sayTime, Math.max(f.emoteTime, Math.min(f.playTime, 3)) + 1);
    }
    if (f.answer !== null) {
      f.answerTime -= dt;
      if (f.answerTime <= 0) {
        if (player.drumTime <= 0) {
          say(f.answer);
        }
        f.answer = null;
      }
    }
    if (f.seen !== null) {
      f.seenTime -= dt;
      if (f.seenTime <= 0) {
        friendSays(pick(FRIEND.sees[f.seen]), 3.4);
        if (f.seen !== "caught") {
          f.laughTime = 3.4;
        }
        f.hops = 2;
        f.wait = Math.max(f.wait, 3.8);
        f.seen = null;
      }
    }

    var dx = player.x - f.x;
    var dy = player.y - f.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var width = field.clientWidth;
    var tx;
    var ty = f.y;
    var pace = 95;
    if (f.mode === "leaving") {
      tx = f.x + f.away * 400;
      if (f.x < cam.x - 70 || f.x > cam.x + width + 70) {
        friendGoes(random(40, 80));
        return;
      }
    } else {
      if (d > 900) {
        friendGoes(random(2, 4)); // left behind: he comes running after
        return;
      }
      // With something to say he stands beside Thomas; the rest of the
      // time he strolls about close by, now here and now there.
      f.strollTime -= dt;
      f.pianoCool -= dt;
      var busy = f.mode === "coming" || f.wait < 1.5 || f.emoteTime > 0;
      if (busy) {
        f.ox = f.x < player.x ? -62 : 62;
        f.oy = 3;
      } else if (f.strollTime <= 0) {
        f.strollTime = random(5, 10);
        f.ox = (Math.random() < 0.5 ? -1 : 1) * random(60, 135);
        f.oy = random(-40, 45);
      }
      tx = player.x + f.ox;
      ty = player.y + f.oy;
      // Not where Angel is standing: on the other side of Thomas from him.
      if (angel.mode !== "away" && !angel.walking && Math.abs(tx - angel.x) < 56 && Math.abs(ty - angel.y) < 80) {
        f.ox = (angel.x > player.x ? -1 : 1) * Math.max(62, Math.abs(f.ox));
        tx = player.x + f.ox;
      }
      pace = d > 300 ? 250 : d > 170 ? 170 : busy ? 82 : 55;
      f.walking = f.playTime <= 0 && Math.abs(tx - f.x) + Math.abs(ty - f.y) > (f.walking ? 10 : 50);
    }
    if (f.walking) {
      var gx = tx - f.x;
      var gy = ty - f.y;
      var g = Math.max(1, Math.sqrt(gx * gx + gy * gy));
      f.vx = (gx / g) * pace;
      f.vy = (gy / g) * pace;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.step += pace * dt * 0.33;
    } else {
      f.vx = f.vy = 0;
    }
    f.facing = f.walking && Math.abs(f.vx) > 7 ? (f.vx > 0 ? 1 : -1) : dx > 0 ? 1 : -1;
    // On the water he has a boat of his own, like Thomas.
    var afloat = sailable(f.x, f.y);
    if (afloat !== f.boat) {
      f.boat = afloat;
      f.hop = 1;
      f.el.classList.toggle("afloat", afloat);
      if (afloat && f.mode === "visit" && f.emoteTime <= 0 && f.playTime <= 0 && Math.random() < 0.5) {
        friendSays(pick(FRIEND.boat), 3.6);
      }
    }
    f.el.classList.toggle("swimming", !afloat && wet(f.x, f.y));

    if (f.mode === "coming") {
      f.patience -= dt;
      if (!f.walking || f.patience <= 0) {
        f.mode = "visit";
        f.wait = 0.3;
      }
    } else if (f.mode === "visit") {
      if (f.playTime > 0) {
        f.playTime -= dt;
        f.noteTime -= dt;
        drawPiano(1 + (Math.floor(clock * 7) * 7) % 13);
        if (f.noteTime <= 0) {
          f.noteTime = 0.55;
          friendNote();
        }
        if (f.playTime <= 0) {
          f.piano.style.display = "none";
          hush();
        }
      }
      f.wait -= dt;
      // The next thing, once he has caught up with Thomas, or given up on it.
      if (f.wait <= 0 && (!f.walking || f.wait < -4)) {
        if (f.queue.length === 0) {
          // Nothing for a while, and then whatever comes to him next.
          var whim = Math.random();
          f.queue.push(whim < 0.14 && f.pianoCool <= 0 ? "piano" : whim < 0.57 ? "tease" : "wisdom");
          f.wait = random(9, 18);
        } else {
          f.wait = ACTS[f.queue.shift()]();
        }
      }
    }
  }

  // The torch. When it gets dark Thomas lights one, and carries it in the
  // hand that was in his pocket: the night is held off in a ring about
  // him, which wavers as the flame does.
  function torchLight() {
    var lit = dark > 0.3;
    if (player.torch === undefined) {
      player.torch = document.createElement("span");
      player.torch.className = "torch";
      player.body.appendChild(player.torch);
      player.lit = false;
    }
    if (lit !== player.lit) {
      player.lit = lit;
      player.torch.style.display = lit ? "block" : "none";
      night.style.background = "";
    }
    if (lit) {
      var reach = Math.round(215 + Math.sin(clock * 9) * 6 + Math.sin(clock * 23) * 3);
      night.style.background = "radial-gradient(circle at " + Math.round(player.x - cam.x) + "px " +
        Math.round(player.y - cam.y - 42) + "px, #fff3d6 0, #ffe3ab " + Math.round(reach * 0.32) +
        "px, #0a1238 " + reach + "px)";
    }
  }

  function drawFriend() {
    var f = friend;
    if (f.mode === "away") {
      return;
    }
    var part = f.walking && !f.boat ? 1 + (Math.floor(f.step / 0.8) % 4) : 0;
    var talking = f.emoteTime > 0;
    var laughing = f.laughTime > 0;
    var playing = f.playTime > 0;
    var shake = Math.floor(clock * 10) % 2;
    paintFriend(
      part,
      talking && !laughing ? Math.floor(clock * 9) % 2 : 0,
      playing ? 3 + (Math.floor(clock * 7) % 2) : talking && !laughing ? 1 + (Math.floor(clock * 2.5) % 2) : 0,
      Math.abs(f.vx) > Math.abs(f.vy),
      laughing ? 1 + shake : 0
    );
    var lift = (laughing ? shake * 2 : 0) + (f.hop > 0 ? Math.round(Math.sin(f.hop * Math.PI) * 9) : 0);
    if (f.boat) {
      lift += 5 + Math.round(Math.sin(clock * 2.4 + 1.3) * 1.5); // riding the water
    }
    var y = Math.round(f.y - cam.y);
    f.el.style.transform = "translate3d(" + Math.round(f.x - cam.x) + "px," + y + "px,0)";
    f.el.style.zIndex = String(talking ? 4400 : y + 1000);
    f.body.style.transform = "translateY(" + -lift + "px) scale(" + (f.facing > 0 ? -1 : 1) + ",1)";
  }

  /* The other friend --------------------------------------------------------- */

  // And there is Angel, from Puerto Rico, in a checked shirt, with a tody
  // on his shoulder. He turns up a little after Amjad and keeps the two of
  // them company: on the other side of Thomas when he has something to
  // say, at Amjad's elbow when he has not, and never on top of either. He
  // has read The Lord of the Rings more often than is good for anybody,
  // and he sings, with everything he has. A click on him, and he does.
  var ANGEL_NAME = "Angel";
  var ANGEL = {
    hello: [
      "\u00a1Wepa! Thomas! Amjad! The fellowship is complete.",
      "\u00a1Buenas! I walked here from Mayag\u00fcez. Well. From the car park.",
      "One does not simply walk into the tall grass. Wait for me!",
      "\u00a1Mano! A wizard is never late. I am, though. Sorry.",
    ],
    lore: [
      "One does not simply walk into the tall grass.",
      "It's eleven. Second breakfast. I don't make the rules, the hobbits do.",
      "That ball is the One Ring, Thomas. Do not put it on.",
      "I read the Silmarillion. Twice. On purpose.",
      "Fly, you fools! \u2026Sorry. It was a bird. Habit.",
      "That hill? Mordor. That pond? Also Mordor. I have a system.",
      "Extended editions only. Eleven hours. Then the appendices.",
      "You shall not pass! \u2026It passed.",
      "Why didn't the eagles just fly them there? Sit down. I have slides.",
      "I can't carry the cheese for you, Thomas. But I can carry you.",
      "Po-ta-toes. Boil 'em, mash 'em, stick 'em in a mofongo.",
      "I speak a little Elvish. Mostly the menu.",
      "They cut Tom Bombadil from the films and I am still not over it.",
      "Not all those who wander are lost. Thomas is, though.",
      "A bottleneck is when only nine walkers leave Rivendell.",
      "Linkage is just the Fellowship refusing to split up.",
    ],
    nerd: [
      "I rolled a natural 20 on perception. There is one behind you.",
      "Um, actually, it's the coalescent WITH recombination.",
      "I named my laptop Shadowfax. It is not fast.",
      "My thesis has more appendices than The Return of the King.",
      "This is San Pedrito. He has read your code. He has notes.",
      "I brought dice. Nobody asked. I brought dice.",
      "Effective population size of hobbits? I have a spreadsheet.",
      "That was not singing, before. THIS is\u2014 no. I'm saving it.",
      "I don't sing. I unleash. There is a difference. Ask the bird.",
    ],
    island: [
      "In Puerto Rico the frogs sing you to sleep. Coqu\u00ed! Coqu\u00ed!",
      "This meadow needs a lechonera. And a beach. And to be Puerto Rico.",
      "Mofongo beats cheese, Thomas. I said it. \u00a1Ay bendito!",
      "You call that a hill? El Yunque would eat it for breakfast.",
      "Not one plantain anywhere. What do these Pok\u00e9mon even eat?",
      "It's cold. It's twenty-two degrees. I need a jacket.",
      "My abuela puts sofrito in everything. She'd put it in your coffee.",
      "\u00a1Wepa! That's the whole sentence. It means everything.",
      "Tostones or amarillos? Wrong. Both.",
    ],
    night: [
      "Listen. \u2026No coqu\u00eds. How do you people sleep?",
      "The torch! Thomas, you look like you're going into Moria.",
      "Night. This is when the Nazg\u00fbl come out. Or Zubats. Same thing.",
    ],
    boat: [
      "The Grey Havens! I'm not ready to sail west, mano!",
      "A boat! Now this is like home. Where's the beach?",
      "San Pedrito, get off the oar.",
    ],
    piano: [
      "Shh. It's the Shire theme. \u2026It isn't. Shh anyway.",
      "\u00a1Eso! \u2026I could sing over this. I won't. I could, though.",
      "Play the one from Rivendell next!",
    ],
    intro: [
      "\ud83c\udfb8 Stand back. This one came to me in a dream.",
      "\ud83c\udfb8 Ladies, gentlemen, Pok\u00e9mon: I wrote a ballad.",
      "\ud83c\udfb8 Amjad, give me an E. No? Fine. A cappella. With guitar.",
    ],
    songs: [
      [
        "\u266a There was a RING\u2026 forged in a FIRE\u2026",
        "\u266a And a Frenchman\u2026 who walked through the BRIAR\u2026",
        "\u266a He threw the ball! He MISSED them all!",
        "\u266a But the CHEEEESE\u2026 shall never EXPIIIRE! \u266b",
      ],
      [
        "\u266a From the shores of BORINQUEN I came\u2026",
        "\u266a With a tody, some dice, and no SHAME\u2026",
        "\u266a Nine walkers! Forty cousins! One BAGUETTE!",
        "\u266a It's the greatest meadow\u2026 YEEEAAAH, you BET! \u266b",
      ],
      [
        "\u266a Coqu\u00ed, coqu\u00ed, sings the frog in the NIGHT\u2026",
        "\u266a One does not simply\u2026 give up the FIGHT\u2026",
        "\u266a Amjad on the keys! Thomas on the DRUMS!",
        "\u266a And I\u2014 skiddly-bap\u2014 ROCK till Mordor COMES! \u266b",
      ],
    ],
    encore: [
      "Thank you, meadow! You've been beautiful! Good night!",
      "That was the short version. The extended edition is eleven hours.",
      "San Pedrito did the harmonies. Give it up for San Pedrito!",
    ],
    // What Amjad makes of it.
    review: [
      "Mashallah, the voice! The words, habibi\u2026 we will pray for the words.",
      "Wallah, my teta heard that. She is in Amman.",
      "Beautiful. Now once more, quietly. In another field.",
      "Ya Angel! Chopin is crying. Happy tears. Inshallah.",
    ],
    laugh: ["\u00a1Jajaja!", "Jajajaja!", "\u00a1JA! Jajaja!"],
    sees: {
      missed: ["And my axe! \u2026would also have missed.", "Roll again, mano. That was a one."],
      shoved: ["They're taking the Frenchman to Isengard!", "\u00a1Ay bendito!"],
      water: ["Thomas, you fool of a Took!"],
      faint: ["He has fallen into shadow! Somebody get lembas!"],
      hungry: ["One small bite fills a grown man. Here: a tost\u00f3n."],
      caught: ["\u00a1Wepa! For Frodo!", "Critical hit! \u00a1Dale!"],
    },
    // What he says to Amjad, and what he gets back.
    banter: [
      ["Amjad, can you play Concerning Hobbits?", "Habibi, I play Chopin. He never met a hobbit."],
      ["Gandalf or Dumbledore? Careful, Amjad.", "My uncle. He also vanishes and comes back with fireworks."],
      ["In Puerto Rico we kiss once to say hello.", "Once? Ya haram. We do three. Thomas does two. You both lose."],
      ["Amjad. Mofongo or hummus?", "Bring both, habibi. My mother will judge. Fairly. For hummus."],
      ["Eleven hours of film, Amjad. You'd love it.", "Eleven hours? That is one lunch at my teta's."],
      ["My abuela says I'm too thin.", "Your abuela and my teta must never meet. Nobody would survive the lunch."],
      ["Forty cousins? That's four fellowships and a spare.", "Three, habibi. Some of them are not speaking."],
      ["I'm the ranger, Thomas is the hobbit, you're the wizard.", "Obviously. I arrive exactly when I mean to. Inshallah."],
      ["Duet? You play, I sing. We'd be legends, Amjad.", "Wallah, yes. Bukra. Always bukra."],
    ],
  };
  SAYINGS.hola = ["Ah, Angel ! Et l'oiseau, bien s\u00fbr.", "Tiens, le Portoricain !",
    "Salut, Angel ! Encore les hobbits ?", "Angel ! Dis-moi que tu as apport\u00e9 \u00e0 manger."];
  SAYINGS.nerd = ["Je n'ai vu aucun de ces films.", "Encore les hobbits\u2026", "Onze heures ? Sans entracte ?",
    "Nous, on a Ast\u00e9rix. C'est mieux.", "Il recommence.",
    "Le deuxi\u00e8me petit-d\u00e9jeuner, \u00e7a, je respecte."];
  SAYINGS.rock = ["Bravo ! On dirait Johnny.", "Mes oreilles. Mais bravo.", "Pas mal. Il manque une batterie.",
    "Johnny faisait \u00e7a mieux. Mais bravo."];
  HAPPY.push("hola", "rock");

  var SONG_LINE = 2.8; // seconds to a line of one of his songs
  var angel = {
    x: 0, y: 0, vx: 0, vy: 0, facing: 1, step: 0, hop: 0, hops: 0,
    mode: "away", wait: random(15, 22), walking: false, patience: 0,
    ox: -68, oy: 6, by: false, strollTime: 0, talkWait: 0, next: null,
    emoteTime: 0, laughTime: 0, laughs: 0, heard: false,
    answer: null, answerTime: 0, reply: null, replyTime: 0,
    seen: null, seenTime: 0, seenCool: 0,
    song: null, line: 0, lineTime: 0, noteTime: 0, songCool: 40, asked: false,
    frame: -1, boat: false, out: null, placed: false,
  };
  angel.el = document.createElement("a");
  angel.el.className = "runner player friend angel";
  angel.el.innerHTML =
    '<span class="tag"></span><span class="emote"></span><span class="shadow"></span>' +
    '<span class="body"><canvas class="person" width="24" height="44"></canvas></span>' +
    '<canvas class="hull" width="46" height="14"></canvas>';
  angel.body = angel.el.querySelector(".body");
  angel.tag = angel.el.querySelector(".tag");
  angel.bubble = angel.el.querySelector(".emote");
  angel.person = angel.el.querySelector(".person");
  angel.tag.textContent = ANGEL_NAME;
  drawHull(angel.el.querySelector(".hull"));
  angel.el.setAttribute("role", "button");
  angel.el.setAttribute("aria-label", ANGEL_NAME + ", a friend of " + PLAYER_NAME + ": sings when asked");
  angel.el.style.display = "none";
  angel.el.addEventListener("click", function (event) {
    // Asked to sing, so there may be sound.
    event.preventDefault();
    event.stopPropagation();
    unlockAudio();
    if (angel.song === null && angel.next !== "intro") {
      angel.asked = true;
      angel.talkWait = Math.min(angel.talkWait, 0.3);
    }
  });
  field.appendChild(angel.el);

  function angelSays(text, seconds) {
    angel.bubble.textContent = text;
    angel.bubble.className = "emote on";
    angel.emoteTime = seconds;
  }

  // A guitar that is not there, and loud: a chord to each line, struck in
  // quavers, with a tune over it that climbs to the last word.
  function playRock(lines) {
    if (audio === null || audio.state !== "running") {
      return;
    }
    var out = audio.createGain();
    var dull = audio.createBiquadFilter();
    var start = audio.currentTime + 0.05;
    var beat = SONG_LINE / 8;
    var roots = [40, 43, 45, 47];
    var tune = [[64, 67, 69, 71], [67, 71, 72, 74], [69, 72, 76, 76], [71, 74, 76, 83]];
    dull.type = "lowpass";
    dull.frequency.value = 1500;
    out.gain.value = 0.5;
    dull.connect(out);
    out.connect(audio.destination);
    angel.out = out;
    function pluck(midi, when, length, loud, kind) {
      var string = audio.createOscillator();
      var gain = audio.createGain();
      string.type = kind;
      string.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(loud, when + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, when + length);
      string.connect(gain);
      gain.connect(dull);
      string.start(when);
      string.stop(when + length + 0.05);
    }
    for (var j = 0; j < lines; j++) {
      var root = roots[j % roots.length];
      for (var k = 0; k < 8; k++) {
        var when = start + (j * 8 + k) * beat;
        var held = j === lines - 1 && k >= 6;
        if (k !== 3 || j === lines - 1) {
          pluck(root, when, held ? 1.6 : beat * 0.9, 0.16, "sawtooth");
          pluck(root + 7, when, held ? 1.6 : beat * 0.9, 0.11, "sawtooth");
        }
        if (k % 2 === 0) {
          var last = j === lines - 1 && k === 6;
          pluck(tune[j % tune.length][k / 2], when, last ? 1.8 : beat * 1.8, 0.2, "triangle");
        }
      }
    }
  }

  function angelHush() {
    if (angel.out !== null) {
      angel.out.gain.setTargetAtTime(0, audio.currentTime, 0.08);
      angel.out = null;
    }
  }

  function angelNote() {
    var el = document.createElement("span");
    el.className = "note";
    el.textContent = Math.random() < 0.5 ? "\u266a" : "\u266b";
    el.style.left = Math.round(random(0, 60)) + "px";
    el.addEventListener("animationend", function () {
      el.remove();
    });
    angel.el.appendChild(el);
  }

  // Short brown hair, a short beard with a grin in it, a shirt in red and
  // navy checks, jeans, and the tody: green, with a red throat and a long
  // bill. The frame is for the legs; the pose is for the arms: 0 at his
  // sides, 1 and 2 a hand in the air, the second with the bird on it, 3
  // and 4 at a guitar that is not there. The bird is 0 on his shoulder, 1
  // with its wings up, 2 and 3 in the air over his head.
  function paintAngel(frame, mouth, pose, side, laugh, bird) {
    var key = frame + 5 * mouth + 10 * pose + 50 * (side ? 1 : 0) + 100 * laugh + 300 * bird;
    if (key === angel.frame) {
      return;
    }
    angel.frame = key;
    var ctx = angel.person.getContext("2d");
    function px(colour, x, y, w, h) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    }
    var denim = "#3d5a80";
    var seam = "#2c4463";
    function leg(x, reach, lift) {
      px(denim, x, 25, 4, 9 - lift);
      px(denim, x + reach, 34 - lift, 4, 8);
      px(seam, x + reach + 3, 34 - lift, 1, 8);
      px("#5b4a3c", x + reach - 2, 42 - lift, 6, 2);
      px("#2e241c", x + reach - 2, 43 - lift, 6, 1);
    }
    ctx.clearRect(0, 0, 24, 44);
    var reach = side ? 2 : 0;
    if (frame === 1) {
      leg(12, reach, 0);
      leg(8, -reach, side ? 0 : 2);
    } else if (frame === 2) {
      leg(12, 0, side ? 2 : 0);
      leg(8, 0, 0);
    } else if (frame === 3) {
      leg(8, reach, 0);
      leg(12, -reach, side ? 0 : 2);
    } else if (frame === 4) {
      leg(8, 0, side ? 2 : 0);
      leg(12, 0, 0);
    } else {
      leg(12, 0, 0);
      leg(8, 0, 0);
    }
    px(seam, 11, 30, 1, frame === 0 ? 12 : 4);
    ctx.save();
    ctx.translate(0, frame === 2 || frame === 4 ? -1 : 0);
    var skin = "#f0c8a4";
    var shade = "#dba887";
    var hair = "#3a2a22";
    var beard = "#4c382d";
    var red = "#b5303a";
    var navy = "#27304f";
    ctx.save();
    ctx.translate(frame === 1 ? -1 : frame === 3 ? 1 : 0, laugh === 2 ? -1 : 0);
    px(hair, 9, 0, 6, 1);
    px(hair, 8, 1, 8, 2);
    px(skin, 9, 2, 6, 5);
    px(hair, 8, 3, 1, 2);
    px(hair, 15, 3, 1, 2);
    px(hair, 9, 2, 3, 1);
    px("#56402f", 10, 0, 3, 1);
    px(shade, 14, 3, 1, 3);
    px("#2a2022", 10, 3, 1, 1);
    px("#2a2022", 13, 3, 1, 1);
    px("#2f2622", 10, 4, 1, 1);
    px("#2f2622", 13, 4, 1, 1);
    px(shade, 12, 5, 1, 1);
    px(beard, 9, 6, 6, 2);
    px(beard, 10, 8, 4, 1);
    px(skin, 9, 6, 1, 1);
    px(skin, 14, 6, 1, 1);
    px("#fcfcfc", 11, 7, 2, 1); // he is always grinning
    if (mouth === 1) {
      px("#5a1f1a", 10, 7, 4, 1);
      px("#fcfcfc", 11, 7, 2, 1);
    } else if (mouth === 2) {
      // Singing: as wide as it goes.
      px("#5a1f1a", 10, 6, 4, 3);
      px("#fcfcfc", 10, 6, 4, 1);
      px("#e08f7e", 11, 8, 2, 1);
    }
    if (laugh > 0) {
      px(skin, 10, 4, 1, 1);
      px(skin, 13, 4, 1, 1);
      px("#2f2622", 9, 4, 2, 1);
      px("#2f2622", 13, 4, 2, 1);
      if (mouth !== 2) {
        px("#5a1f1a", 10, 7, 4, 2);
        px("#fcfcfc", 10, 7, 4, 1);
      }
    }
    ctx.restore();
    // The shirt: red, with navy checks, open at the neck.
    px(navy, 10, 10, 4, 1);
    px(red, 7, 11, 10, 1);
    px(red, 8, 12, 8, 14);
    px(navy, 10, 11, 1, 15);
    px(navy, 13, 11, 1, 15);
    px(navy, 8, 14, 8, 1);
    px(navy, 8, 18, 8, 1);
    px(navy, 8, 22, 8, 1);
    px(skin, 11, 10, 2, 2);
    function sleeve(x, y, h) {
      px(red, x, y, 2, h);
      px(navy, x, y + 2, 2, 1);
    }
    if (pose === 3 || pose === 4) {
      // One hand out along the neck of it, the other going at the strings.
      sleeve(16, 12, 4);
      px(skin, 18, 14, 2, 2);
      px(skin, 20, 13, 2, 2);
      sleeve(6, 12, 5);
      px(skin, 7, 17, 2, 2);
      px(skin, 9, pose === 3 ? 18 : 20, 2, 2);
    } else {
      if (pose === 1) {
        sleeve(6, 12, 3);
        px(red, 4, 10, 2, 4);
        px(skin, 4, 8, 2, 2);
      } else {
        sleeve(6, 12, 7);
        px(skin, 6, 19, 2, 6);
      }
      if (pose === 2) {
        sleeve(16, 12, 3);
        px(red, 18, 10, 2, 4);
        px(skin, 18, 8, 2, 2);
      } else {
        sleeve(16, 12, 7);
        px(skin, 16, 19, 2, 6);
      }
    }
    // The tody: on his shoulder, on his hand when that is in the air, and
    // up over his head when he sings.
    var bx = pose === 2 ? 17 : 15;
    var by = bird >= 2 ? (bird === 2 ? 1 : 0) : pose === 2 ? 5 : 8;
    if (bird >= 2) {
      bx = 18;
    }
    var green = "#4fb34a";
    px(green, bx, by + 1, 3, 2);
    px(green, bx + 2, by, 2, 2);
    px("#f2f2e6", bx + 1, by + 3, 2, 1);
    px("#e23a3a", bx + 3, by + 2, 1, 1);
    px("#141214", bx + 3, by, 1, 1);
    px("#d9b46a", bx + 4, by + 1, 2, 1);
    if (bird === 1 || bird === 3) {
      px("#3a8f38", bx, by - 1, 2, 2);
    } else if (bird === 2) {
      px("#3a8f38", bx, by + 2, 2, 2);
    }
    ctx.restore();
  }

  function angelArrives() {
    var a = angel;
    a.x = Math.random() < 0.5 ? cam.x - 50 : cam.x + field.clientWidth + 50;
    a.y = player.y + random(-30, 30);
    a.vx = a.vy = 0;
    a.mode = "coming";
    a.walking = true;
    a.patience = 10;
    a.next = "hello";
    a.talkWait = a.strollTime = 0;
    a.answer = a.reply = a.seen = a.song = null;
    a.emoteTime = a.laughTime = a.laughs = 0;
    a.bubble.className = "emote";
    a.el.style.display = "block";
  }

  // Gone, until he finds them again.
  function angelGoes(seconds) {
    angelHush();
    angel.mode = "away";
    angel.wait = seconds;
    angel.emoteTime = angel.laughTime = angel.laughs = 0;
    angel.answer = angel.reply = angel.seen = angel.song = null;
    angel.bubble.className = "emote";
    angel.el.style.display = "none";
  }

  // Something has happened to Thomas, and Amjad has let it pass.
  function angelSees(kind) {
    if (angel.mode === "visit" && angel.song === null && angel.seenCool <= 0 && angel.emoteTime <= 0 &&
        ANGEL.sees[kind] !== undefined && Math.random() < 0.6) {
      angel.seen = kind;
      angel.seenTime = 0.8;
      angel.seenCool = 9;
    }
  }

  function angelSings() {
    var a = angel;
    a.song = pick(ANGEL.songs);
    a.line = 0;
    a.lineTime = 0;
    a.noteTime = 0;
    a.songCool = 110;
    a.hops = 2;
    playRock(a.song.length);
  }

  // The next thing he has to say.
  function angelTalks() {
    var a = angel;
    var whim = Math.random();
    var kind;
    if (a.asked && a.next !== "hello") {
      a.next = "intro";
    }
    if (a.next !== null) {
      kind = a.next;
      a.next = null;
    } else if (whim < 0.09 && a.songCool <= 0) {
      kind = "intro";
    } else if (whim < 0.34 && friend.mode === "visit") {
      kind = "banter";
    } else if (whim < 0.44 && dark > 0.5) {
      kind = "night";
    } else {
      kind = whim < 0.66 ? "lore" : whim < 0.83 ? "nerd" : "island";
    }
    a.talkWait = random(12, 22);
    if (kind === "banter") {
      var pair = pick(ANGEL.banter);
      angelSays(pair[0], 4.2);
      a.reply = pair[1];
      a.replyTime = 4.5;
    } else if (kind === "intro") {
      a.asked = false;
      angelSays(pick(ANGEL.intro), 2.4);
      a.next = "sing";
      a.talkWait = 2.5;
    } else if (kind === "sing") {
      angelSings();
    } else {
      angelSays(pick(ANGEL[kind]), kind === "hello" ? 4 : 4.6);
      if (kind === "hello") {
        a.hops = 1;
        a.answer = "hola";
        a.answerTime = 2.4;
      } else if (kind === "lore" && Math.random() < 0.3) {
        a.answer = "nerd";
        a.answerTime = 4.8;
      }
    }
  }

  function stepAngel(dt) {
    var a = angel;
    if (a.mode === "away") {
      a.wait -= dt;
      if (a.wait <= 0 && player.drumTime <= 0 && friend.mode === "visit") {
        angelArrives();
      }
      return;
    }
    var amjad = friend.mode !== "away";
    if (a.hop > 0) {
      a.hop = Math.max(0, a.hop - dt * 2.6);
    } else if (a.hops > 0) {
      a.hops -= 1;
      a.hop = 1;
    }
    if (a.emoteTime > 0) {
      a.emoteTime -= dt;
      if (a.emoteTime <= 0) {
        a.bubble.className = "emote";
      }
    }
    a.laughTime -= dt;
    a.seenCool -= dt;
    a.songCool -= dt;
    // The other two wait for him to finish, as he waits for them.
    var holding = Math.max(a.emoteTime, a.song !== null ? 3 : 0, a.reply !== null ? a.replyTime : 0);
    if (holding > 0) {
      sayTime = Math.max(sayTime, holding + 1);
      if (friend.mode === "visit") {
        friend.wait = Math.max(friend.wait, holding + 0.8);
      }
    }
    if (a.answer !== null) {
      a.answerTime -= dt;
      if (a.answerTime <= 0) {
        if (player.drumTime <= 0) {
          say(a.answer);
        }
        a.answer = null;
      }
    }
    if (a.reply !== null) {
      a.replyTime -= dt;
      if (a.replyTime <= 0) {
        if (friend.mode === "visit" && friend.playTime <= 0) {
          friendSays(a.reply, 4.4);
          friend.wait = Math.max(friend.wait, 5);
          a.laughs = Math.random() < 0.6 ? 4.6 : 0;
          a.talkWait = Math.max(a.talkWait, 8);
        }
        a.reply = null;
      }
    }
    if (a.laughs > 0) {
      a.laughs -= dt;
      if (a.laughs <= 0 && a.emoteTime <= 0 && a.song === null) {
        angelSays(pick(ANGEL.laugh), 1.8);
        a.laughTime = 1.8;
        a.hops = 1;
      }
    }
    if (a.seen !== null) {
      a.seenTime -= dt;
      if (a.seenTime <= 0) {
        if (friend.emoteTime <= 0 && friend.seen === null) {
          angelSays(pick(ANGEL.sees[a.seen]), 3.4);
          a.hops = 2;
          a.talkWait = Math.max(a.talkWait, 4);
        }
        a.seen = null;
      }
    }

    var dx = player.x - a.x;
    var dy = player.y - a.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > 900) {
      angelGoes(random(4, 7)); // left behind: he comes after them
      return;
    }
    // Where he ought to be: by the piano if it is being played, across
    // Thomas from Amjad if he is talking, and otherwise at Amjad's elbow
    // or off on the far side of Thomas.
    var speaking = a.mode === "coming" || a.talkWait < 1.5 || a.emoteTime > 0;
    var tx;
    var ty;
    a.strollTime -= dt;
    if (amjad && friend.playTime > 0) {
      tx = friend.x + (a.x < friend.x ? -86 : 86);
      ty = friend.y + 8;
    } else {
      if (speaking) {
        // The side is settled once, when he starts, and kept.
        if (!a.placed) {
          a.placed = true;
          a.by = false;
          a.ox = (amjad ? friend.x > player.x : a.x < player.x) ? -68 : 68;
          a.oy = 6;
          a.strollTime = 0;
        }
      } else if (a.strollTime <= 0) {
        a.placed = false;
        a.strollTime = random(6, 11);
        a.by = amjad && Math.random() < 0.6;
        if (a.by) {
          a.ox = (friend.x < player.x ? -1 : 1) * random(56, 74);
          a.oy = random(-12, 14);
        } else {
          a.ox = (amjad ? (friend.x > player.x ? -1 : 1) : Math.random() < 0.5 ? -1 : 1) * random(70, 140);
          a.oy = random(-40, 45);
        }
      }
      var beside = a.by && amjad;
      tx = (beside ? friend.x : player.x) + a.ox;
      ty = (beside ? friend.y : player.y) + a.oy;
    }
    // Room for everybody: he does not stand on top of either of them.
    if (Math.abs(tx - player.x) < 50 && Math.abs(ty - player.y) < 80) {
      tx = player.x + ((amjad ? friend.x > player.x : a.x < player.x) ? -64 : 64);
    }
    if (amjad && Math.abs(tx - friend.x) < 50 && Math.abs(ty - friend.y) < 80) {
      tx = friend.x + (friend.x < player.x ? -64 : 64);
    }
    var pace = d > 300 ? 250 : d > 170 ? 170 : speaking ? 82 : 52;
    a.walking = (a.song === null || d > 260) &&
      Math.abs(tx - a.x) + Math.abs(ty - a.y) > (a.walking ? 10 : 40);
    if (a.walking) {
      var gx = tx - a.x;
      var gy = ty - a.y;
      var g = Math.max(1, Math.sqrt(gx * gx + gy * gy));
      a.vx = (gx / g) * pace;
      a.vy = (gy / g) * pace;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.step += pace * dt * 0.33;
    } else {
      a.vx = a.vy = 0;
    }
    var toward = a.by && amjad && a.emoteTime <= 0 ? friend.x - a.x : dx;
    a.facing = a.walking && Math.abs(a.vx) > 7 ? (a.vx > 0 ? 1 : -1) : toward > 0 ? 1 : -1;
    var afloat = sailable(a.x, a.y);
    if (afloat !== a.boat) {
      a.boat = afloat;
      a.hop = 1;
      a.el.classList.toggle("afloat", afloat);
      if (afloat && a.mode === "visit" && a.emoteTime <= 0 && a.song === null && friend.emoteTime <= 0 &&
          Math.random() < 0.4) {
        angelSays(pick(ANGEL.boat), 3.6);
      }
    }
    a.el.classList.toggle("swimming", !afloat && wet(a.x, a.y));

    if (a.mode === "coming") {
      a.patience -= dt;
      if (!a.walking || a.patience <= 0) {
        a.mode = "visit";
        a.talkWait = 0.3;
      }
    } else if (a.song !== null) {
      // A line at a time, and at the end of it a bow, and the reviews.
      a.lineTime -= dt;
      a.noteTime -= dt;
      if (a.noteTime <= 0) {
        a.noteTime = 0.4;
        angelNote();
      }
      if (a.lineTime <= 0) {
        if (a.line < a.song.length) {
          angelSays(a.song[a.line], SONG_LINE + 0.1);
          a.line += 1;
          a.lineTime = SONG_LINE;
          if (a.line === a.song.length) {
            a.hops = 3;
            a.lineTime += 0.9;
          }
        } else {
          a.song = null;
          angelHush();
          angelSays(pick(ANGEL.encore), 3.8);
          a.hops = 1;
          a.answer = "rock";
          a.answerTime = 1.2;
          a.reply = pick(ANGEL.review);
          a.replyTime = 4;
          a.talkWait = random(14, 22);
        }
      }
    } else {
      a.talkWait -= dt;
      if (amjad && friend.playTime > 0) {
        if (!a.heard && !a.walking && friend.playTime < NOCTURNE - 3 && a.emoteTime <= 0) {
          a.heard = true;
          angelSays(pick(ANGEL.piano), 3.6);
        }
      } else {
        a.heard = false;
        if (a.talkWait <= 0 && (!a.walking || a.talkWait < -4) && a.emoteTime <= 0 && a.reply === null &&
            a.seen === null && friend.emoteTime <= 0 && friend.answer === null && player.drumTime <= 0) {
          angelTalks();
        }
      }
    }
  }

  function drawAngel() {
    var a = angel;
    if (a.mode === "away") {
      return;
    }
    var part = a.walking && !a.boat ? 1 + (Math.floor(a.step / 0.8) % 4) : 0;
    var singing = a.song !== null && a.line > 0;
    var talking = a.emoteTime > 0;
    var laughing = a.laughTime > 0;
    var shake = Math.floor(clock * 10) % 2;
    paintAngel(
      part,
      singing ? 1 + (Math.floor(clock * 4) % 2) : talking && !laughing ? Math.floor(clock * 9) % 2 : 0,
      singing ? 3 + (Math.floor(clock * 8) % 2) : talking && !laughing ? 1 + (Math.floor(clock * 2.5) % 2) : 0,
      Math.abs(a.vx) > Math.abs(a.vy),
      laughing || singing ? 1 + shake : 0,
      singing ? 2 + shake : a.hop > 0 || laughing ? shake : 0
    );
    var lift = (laughing ? shake * 2 : 0) + (a.hop > 0 ? Math.round(Math.sin(a.hop * Math.PI) * 9) : 0);
    if (a.boat) {
      lift += 5 + Math.round(Math.sin(clock * 2.4 + 2.6) * 1.5);
    }
    var y = Math.round(a.y - cam.y);
    a.el.style.transform = "translate3d(" + Math.round(a.x - cam.x) + "px," + y + "px,0)";
    a.el.style.zIndex = String(talking ? 4390 : y + 1000);
    a.body.style.transform = "translateY(" + -lift + "px) scale(" + (a.facing > 0 ? -1 : 1) + ",1)";
  }

  /* The start --------------------------------------------------------------- */

  // The player is Thomas, out on fieldwork: black jumper, jeans, and a cup
  // that never spills. Drawn here, in two frames for the walk.
  player = makeRunner();
  player.el.classList.add("player");
  player.el.removeAttribute("href");
  player.img.style.display = "none";
  player.person = document.createElement("canvas");
  player.person.width = 24;
  player.person.height = 44;
  player.person.className = "person";
  player.body.appendChild(player.person);
  player.tag.textContent = PLAYER_NAME;
  player.type = "Normal";
  player.frame = -1;
  player.kit = document.createElement("canvas");
  player.kit.width = 34;
  player.kit.height = 20;
  player.kit.className = "kit";
  player.el.appendChild(player.kit);
  player.drumTime = 0;
  player.nod = 0;
  player.boat = false;
  player.hull = document.createElement("canvas");
  player.hull.width = 46;
  player.hull.height = 14;
  player.hull.className = "hull";
  player.el.appendChild(player.hull);
  drawHull(player.hull);
  drawKit(0, 0, 0);
  player.mood = 0;
  player.moodTime = 0;
  drawPerson(0, 0, 0, false, 0);
  load();
  setSound(state.sound === true);
  checkStamps(true);
  showHint();
  showErrand();
  player.x = state.x === null ? 0 : state.x;
  player.y = state.y === null ? pathY(0) * PIXEL : state.y;
  player.vx = player.vy = 0;
  player.facing = 1;
  player.step = player.hop = player.hops = 0;
  player.emoteTime = 0;
  player.partner = null;
  player.mode = "player";
  showHealth();
  player.swimming = false;
  player.caught = false;
  runners.push(player);
  follow(null);
  if (state.buddy !== null) {
    var mine = bag.filter(function (entry) {
      return entry[1] === state.buddy;
    })[0];
    setBuddy(mine === undefined ? null : mine);
  }
  showBag();
  canvas.width = Math.ceil(meadow.clientWidth / PIXEL);
  canvas.height = Math.ceil(meadow.clientHeight / PIXEL);
  drawGround();
  release(field.clientWidth < 600 ? 6 : 12);
  render();
  showPaused();
  window.requestAnimationFrame(frame);
})();

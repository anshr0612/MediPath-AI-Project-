/* MediPath — Hospital Test Route Optimizer (A* Algorithm)
 * Pure vanilla JS, 100% offline, real A*, Dijkstra, BFS, and permutation optimization.
 */

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Hospital 20 x 14 Grid Map Definition
  // '#' = Wall, '.' = Corridor/Lounge, other letters = Room tiles
  // ---------------------------------------------------------------------------
  const GRID_ROWS = 14;
  const GRID_COLS = 20;
  const WALK_MIN_PER_STEP = 0.5; // 30 seconds per grid unit

  const GRID_STRINGS = [
    "####################", // 00
    "#BBB#UUU#.#XXX#MMM.#", // 01
    "#BBB#UUU#.#XXX#MMM.#", // 02
    "##.###.##.##.###.#.#", // 03
    "#..................#", // 04
    "####.#.#######.#.#.#", // 05
    "#EEE.LLL######.CCC.#", // 06
    "#EEE.LLL######.CCC.#", // 07
    "##.#.#########.#.#.#", // 08
    "#..................#", // 09
    "#..##.#.###...##.#.#", // 10
    "#SS#RRR#DDD...#PPP.#", // 11
    "#SS#RRR#DDD...#PPP.#", // 12
    "####################"  // 13
  ];

  // ---------------------------------------------------------------------------
  // 2. Department Definitions & Queue Models
  // ---------------------------------------------------------------------------
  // Each department has:
  // - id, name, shortLabel, wing
  // - target: { r, c } inside the room
  // - box: { r1, c1, r2, c2 } for rendering clean room overlay label
  // - defaultSelected: true for Blood Test, X-Ray, ECG, Urine Test
  // - normal: { baseWait (min at t=0), trendPerMin (min/min) }
  // - rush: { baseWait (min at t=0), trendPerMin (min/min) }
  //
  // Notice the queue dynamics:
  // Wait time at arrival t (minutes): max(1, baseWait + trendPerMin * t)
  // In Normal mode (default 4: Blood Test, X-Ray, ECG, Urine Test):
  //   ECG is close to Entrance and rising, Blood Test is up the west wing and rising,
  //   while Urine Test & X-Ray are draining (falling trend).
  //   So Normal Optimal Order visits: ECG -> Blood Test -> Urine Test -> X-Ray.
  // In Rush Hour mode:
  //   All 10 queues spike sharply! X-Ray & Urine Test surge rapidly upward (+0.85 / +0.65 per min),
  //   while ECG & Blood Test spike but clear slowly (-0.25 / +0.05 per min).
  //   Waiting until last to reach X-Ray would push its queue past 45+ min, so MediPath
  //   re-plans and sends the patient to X-Ray -> Urine Test -> Blood Test -> ECG!
  const START_NODE = {
    id: "start",
    name: "Entrance (Start)",
    shortLabel: "START",
    target: { r: 12, c: 1 },
    box: { r1: 11, c1: 1, r2: 12, c2: 2 }
  };

  const DEPARTMENTS = [
    {
      id: "reception",
      name: "Reception",
      shortLabel: "Reception",
      wing: "Lobby",
      target: { r: 11, c: 5 },
      box: { r1: 11, c1: 4, r2: 12, c2: 6 },
      defaultSelected: false,
      normal: { baseWait: 4, trendPerMin: 0.15 },
      rush: { baseWait: 16, trendPerMin: 0.35 }
    },
    {
      id: "blood",
      name: "Blood Test",
      shortLabel: "Blood Test",
      wing: "Wing A",
      target: { r: 2, c: 2 },
      box: { r1: 1, c1: 1, r2: 2, c2: 3 },
      defaultSelected: true,
      normal: { baseWait: 6, trendPerMin: 0.25 },
      rush: { baseWait: 18, trendPerMin: 0.10 }
    },
    {
      id: "xray",
      name: "X-Ray",
      shortLabel: "X-Ray",
      wing: "Imaging",
      target: { r: 2, c: 12 },
      box: { r1: 1, c1: 11, r2: 2, c2: 13 },
      defaultSelected: true,
      normal: { baseWait: 18, trendPerMin: -0.25 },
      rush: { baseWait: 28, trendPerMin: 0.85 }
    },
    {
      id: "ecg",
      name: "ECG",
      shortLabel: "ECG",
      wing: "Cardio",
      target: { r: 7, c: 2 },
      box: { r1: 6, c1: 1, r2: 7, c2: 3 },
      defaultSelected: true,
      normal: { baseWait: 7, trendPerMin: 0.20 },
      rush: { baseWait: 24, trendPerMin: -0.25 }
    },
    {
      id: "urine",
      name: "Urine Test",
      shortLabel: "Urine Test",
      wing: "Wing A",
      target: { r: 2, c: 6 },
      box: { r1: 1, c1: 5, r2: 2, c2: 7 },
      defaultSelected: true,
      normal: { baseWait: 13, trendPerMin: -0.20 },
      rush: { baseWait: 22, trendPerMin: 0.65 }
    },
    {
      id: "ultrasound",
      name: "Ultrasound",
      shortLabel: "Ultrasound",
      wing: "Imaging",
      target: { r: 6, c: 6 },
      box: { r1: 6, c1: 5, r2: 7, c2: 7 },
      defaultSelected: false,
      normal: { baseWait: 12, trendPerMin: -0.15 },
      rush: { baseWait: 27, trendPerMin: 0.55 }
    },
    {
      id: "pharmacy",
      name: "Pharmacy",
      shortLabel: "Pharmacy",
      wing: "East Lobby",
      target: { r: 11, c: 16 },
      box: { r1: 11, c1: 15, r2: 12, c2: 17 },
      defaultSelected: false,
      normal: { baseWait: 8, trendPerMin: 0.25 },
      rush: { baseWait: 24, trendPerMin: 0.50 }
    },
    {
      id: "doctor",
      name: "Doctor Consultation",
      shortLabel: "Doctor",
      wing: "Care Wing",
      target: { r: 11, c: 9 },
      box: { r1: 11, c1: 8, r2: 12, c2: 10 },
      defaultSelected: false,
      normal: { baseWait: 15, trendPerMin: -0.15 },
      rush: { baseWait: 32, trendPerMin: 0.40 }
    },
    {
      id: "mri",
      name: "MRI",
      shortLabel: "MRI",
      wing: "Imaging",
      target: { r: 2, c: 16 },
      box: { r1: 1, c1: 15, r2: 2, c2: 17 },
      defaultSelected: false,
      normal: { baseWait: 20, trendPerMin: -0.20 },
      rush: { baseWait: 36, trendPerMin: 0.75 }
    },
    {
      id: "ct",
      name: "CT Scan",
      shortLabel: "CT Scan",
      wing: "Imaging",
      target: { r: 6, c: 16 },
      box: { r1: 6, c1: 15, r2: 7, c2: 17 },
      defaultSelected: false,
      normal: { baseWait: 16, trendPerMin: 0.15 },
      rush: { baseWait: 30, trendPerMin: 0.60 }
    }
  ];

  const DEPT_BY_ID = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d]));

  // ---------------------------------------------------------------------------
  // 3. Real Min-Heap Priority Queue + A*, Dijkstra, and BFS Grid Pathfinding
  // ---------------------------------------------------------------------------
  class MinHeap {
    constructor(compareFn) {
      this.data = [];
      this.compare = compareFn;
    }
    size() {
      return this.data.length;
    }
    push(item) {
      this.data.push(item);
      this._bubbleUp(this.data.length - 1);
    }
    pop() {
      const top = this.data[0];
      const end = this.data.pop();
      if (this.data.length > 0) {
        this.data[0] = end;
        this._sinkDown(0);
      }
      return top;
    }
    _bubbleUp(idx) {
      const item = this.data[idx];
      while (idx > 0) {
        const parentIdx = (idx - 1) >> 1;
        const parent = this.data[parentIdx];
        if (this.compare(item, parent) >= 0) break;
        this.data[idx] = parent;
        idx = parentIdx;
      }
      this.data[idx] = item;
    }
    _sinkDown(idx) {
      const len = this.data.length;
      const item = this.data[idx];
      while (true) {
        const left = (idx << 1) + 1;
        const right = left + 1;
        let smallest = -1;
        let smallestItem = item;
        if (left < len && this.compare(this.data[left], smallestItem) < 0) {
          smallest = left;
          smallestItem = this.data[left];
        }
        if (right < len && this.compare(this.data[right], smallestItem) < 0) {
          smallest = right;
        }
        if (smallest === -1) break;
        this.data[idx] = this.data[smallest];
        idx = smallest;
      }
      this.data[idx] = item;
    }
  }

  function isWall(r, c) {
    if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) return true;
    return GRID_STRINGS[r][c] === "#";
  }

  function manhattan(r1, c1, r2, c2) {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2);
  }

  function cellKey(r, c) {
    return r * GRID_COLS + c;
  }

  const DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  function reconstructPath(cameFrom, endIdx) {
    const path = [];
    let curr = endIdx;
    while (curr !== -1) {
      const r = Math.floor(curr / GRID_COLS);
      const c = curr % GRID_COLS;
      path.push({ r, c });
      curr = cameFrom[curr];
    }
    path.reverse();
    return path;
  }

  /**
   * Real A* search on the 20x14 grid.
   * Uses Open Set (MinHeap ordered by f = g + h, tie-broken by h),
   * Closed Set, g-score, Manhattan h-score, and f-score.
   */
  function astarGrid(start, goal) {
    const totalCells = GRID_ROWS * GRID_COLS;
    const gScore = new Float64Array(totalCells).fill(Infinity);
    const fScore = new Float64Array(totalCells).fill(Infinity);
    const closed = new Uint8Array(totalCells);
    const cameFrom = new Int32Array(totalCells).fill(-1);
    const exploredOrder = [];

    const startIdx = cellKey(start.r, start.c);
    const goalIdx = cellKey(goal.r, goal.c);

    gScore[startIdx] = 0;
    const startH = manhattan(start.r, start.c, goal.r, goal.c) * WALK_MIN_PER_STEP;
    fScore[startIdx] = startH;

    let seq = 0;
    const openSet = new MinHeap((a, b) => {
      if (Math.abs(a.f - b.f) > 1e-9) return a.f - b.f;
      if (Math.abs(a.h - b.h) > 1e-9) return a.h - b.h;
      return a.seq - b.seq;
    });

    openSet.push({ idx: startIdx, f: startH, h: startH, g: 0, seq: seq++ });

    while (openSet.size() > 0) {
      const current = openSet.pop();
      const currIdx = current.idx;

      if (closed[currIdx]) continue;
      closed[currIdx] = 1;

      const cr = Math.floor(currIdx / GRID_COLS);
      const cc = currIdx % GRID_COLS;
      exploredOrder.push({ r: cr, c: cc });

      if (currIdx === goalIdx) {
        const path = reconstructPath(cameFrom, goalIdx);
        return {
          path,
          steps: path.length - 1,
          walkMinutes: (path.length - 1) * WALK_MIN_PER_STEP,
          explored: exploredOrder,
          nodesExplored: exploredOrder.length
        };
      }

      for (let i = 0; i < DIRS.length; i++) {
        const nr = cr + DIRS[i][0];
        const nc = cc + DIRS[i][1];
        if (isWall(nr, nc)) continue;
        const nIdx = cellKey(nr, nc);
        if (closed[nIdx]) continue;

        const tentativeG = gScore[currIdx] + WALK_MIN_PER_STEP;
        if (tentativeG < gScore[nIdx] - 1e-9) {
          cameFrom[nIdx] = currIdx;
          gScore[nIdx] = tentativeG;
          const h = manhattan(nr, nc, goal.r, goal.c) * WALK_MIN_PER_STEP;
          const f = tentativeG + h;
          fScore[nIdx] = f;
          openSet.push({ idx: nIdx, f, h, g: tentativeG, seq: seq++ });
        }
      }
    }

    return null;
  }

  /**
   * Real Dijkstra search on the 20x14 grid (h = 0).
   */
  function dijkstraGrid(start, goal) {
    const totalCells = GRID_ROWS * GRID_COLS;
    const dist = new Float64Array(totalCells).fill(Infinity);
    const closed = new Uint8Array(totalCells);
    const cameFrom = new Int32Array(totalCells).fill(-1);
    const exploredOrder = [];

    const startIdx = cellKey(start.r, start.c);
    const goalIdx = cellKey(goal.r, goal.c);
    dist[startIdx] = 0;

    let seq = 0;
    const openSet = new MinHeap((a, b) => {
      if (Math.abs(a.g - b.g) > 1e-9) return a.g - b.g;
      return a.seq - b.seq;
    });
    openSet.push({ idx: startIdx, g: 0, seq: seq++ });

    while (openSet.size() > 0) {
      const current = openSet.pop();
      const currIdx = current.idx;
      if (closed[currIdx]) continue;
      closed[currIdx] = 1;

      const cr = Math.floor(currIdx / GRID_COLS);
      const cc = currIdx % GRID_COLS;
      exploredOrder.push({ r: cr, c: cc });

      if (currIdx === goalIdx) {
        const path = reconstructPath(cameFrom, goalIdx);
        return {
          path,
          steps: path.length - 1,
          walkMinutes: (path.length - 1) * WALK_MIN_PER_STEP,
          nodesExplored: exploredOrder.length
        };
      }

      for (let i = 0; i < DIRS.length; i++) {
        const nr = cr + DIRS[i][0];
        const nc = cc + DIRS[i][1];
        if (isWall(nr, nc)) continue;
        const nIdx = cellKey(nr, nc);
        if (closed[nIdx]) continue;

        const alt = dist[currIdx] + WALK_MIN_PER_STEP;
        if (alt < dist[nIdx] - 1e-9) {
          dist[nIdx] = alt;
          cameFrom[nIdx] = currIdx;
          openSet.push({ idx: nIdx, g: alt, seq: seq++ });
        }
      }
    }
    return null;
  }

  /**
   * Real BFS search on the 20x14 grid.
   */
  function bfsGrid(start, goal) {
    const totalCells = GRID_ROWS * GRID_COLS;
    const visited = new Uint8Array(totalCells);
    const cameFrom = new Int32Array(totalCells).fill(-1);
    const exploredOrder = [];

    const startIdx = cellKey(start.r, start.c);
    const goalIdx = cellKey(goal.r, goal.c);

    const queue = [startIdx];
    let head = 0;
    visited[startIdx] = 1;

    while (head < queue.length) {
      const currIdx = queue[head++];
      const cr = Math.floor(currIdx / GRID_COLS);
      const cc = currIdx % GRID_COLS;
      exploredOrder.push({ r: cr, c: cc });

      if (currIdx === goalIdx) {
        const path = reconstructPath(cameFrom, goalIdx);
        return {
          path,
          steps: path.length - 1,
          walkMinutes: (path.length - 1) * WALK_MIN_PER_STEP,
          nodesExplored: exploredOrder.length
        };
      }

      for (let i = 0; i < DIRS.length; i++) {
        const nr = cr + DIRS[i][0];
        const nc = cc + DIRS[i][1];
        if (isWall(nr, nc)) continue;
        const nIdx = cellKey(nr, nc);
        if (visited[nIdx]) continue;

        visited[nIdx] = 1;
        cameFrom[nIdx] = currIdx;
        queue.push(nIdx);
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // 4. Application State & Queue Helpers
  // ---------------------------------------------------------------------------
  const SPEED_DELAYS_MS = {
    slow: 185,
    normal: 85,
    fast: 28
  };

  const state = {
    isRushHour: false,
    selectedIds: new Set(DEPARTMENTS.filter((d) => d.defaultSelected).map((d) => d.id)),
    // Live editable queue base waits & trends (initialized from normal mode)
    queues: {},
    lastOptimizedOrderIds: null,
    lastResult: null,
    pendingReplan: false,
    speed: "normal",
    anim: {
      running: false,
      paused: false,
      timerId: null,
      frames: [],
      frameIndex: 0
    }
  };

  function initQueuesFromMode(isRush) {
    state.isRushHour = isRush;
    for (const dept of DEPARTMENTS) {
      const profile = isRush ? dept.rush : dept.normal;
      state.queues[dept.id] = {
        baseWait: profile.baseWait,
        trendPerMin: profile.trendPerMin
      };
    }
  }

  function round1(val) {
    return Math.round(val * 10) / 10;
  }

  function getWaitAtArrival(deptId, arrivalMinutes) {
    const q = state.queues[deptId];
    return Math.max(1, round1(q.baseWait + q.trendPerMin * arrivalMinutes));
  }

  // ---------------------------------------------------------------------------
  // 5. Route Optimization Engine (All Permutations + Real A* Legs)
  // ---------------------------------------------------------------------------
  function getSelectedDepartmentsInSlipOrder() {
    return DEPARTMENTS.filter((d) => state.selectedIds.has(d.id));
  }

  /**
   * Precomputes real A* shortest paths between all pairs in [START, ...selected].
   */
  function buildPairwiseAStarCache(selectedDepts) {
    const nodes = [START_NODE, ...selectedDepts];
    const cache = new Map();
    for (let i = 0; i < nodes.length; i++) {
      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        // Start only needs outgoing legs, but caching all is tiny and fast
        if (j === 0) continue;
        const key = `${nodes[i].id}->${nodes[j].id}`;
        cache.set(key, astarGrid(nodes[i].target, nodes[j].target));
      }
    }
    return cache;
  }

  /**
   * Evaluates a specific ordering of departments using precomputed A* legs
   * and live queue wait at exact arrival time.
   */
  function evaluateOrdering(orderDepts, astarCache) {
    let currentTime = 0;
    let totalWalkMin = 0;
    let totalWaitMin = 0;
    let totalSteps = 0;
    let totalAStarExplored = 0;
    let prevNode = START_NODE;
    const legs = [];

    for (const dept of orderDepts) {
      const astarRes = astarCache.get(`${prevNode.id}->${dept.id}`);
      const walkMin = astarRes.walkMinutes;
      const arrivalTime = round1(currentTime + walkMin);
      const waitMin = getWaitAtArrival(dept.id, arrivalTime);
      const departTime = round1(arrivalTime + waitMin);

      totalWalkMin = round1(totalWalkMin + walkMin);
      totalWaitMin = round1(totalWaitMin + waitMin);
      totalSteps += astarRes.steps;
      totalAStarExplored += astarRes.nodesExplored;

      legs.push({
        from: prevNode,
        to: dept,
        astar: astarRes,
        walkMin,
        arrivalTime,
        waitMin,
        departTime
      });

      currentTime = departTime;
      prevNode = dept;
    }

    return {
      orderDepts,
      orderIds: orderDepts.map((d) => d.id),
      legs,
      totalWalkMin,
      totalWaitMin,
      totalTime: round1(totalWalkMin + totalWaitMin),
      totalSteps,
      totalAStarExplored
    };
  }

  /**
   * Evaluates EVERY possible permutation (k!) of selected departments using Heap's algorithm
   * and returns the minimum-total-time route along with comparison stats for Dijkstra and BFS.
   */
  function optimizeRoute() {
    const slipDepts = getSelectedDepartmentsInSlipOrder();
    if (slipDepts.length === 0) return null;

    const astarCache = buildPairwiseAStarCache(slipDepts);
    const slipEval = evaluateOrdering(slipDepts, astarCache);

    const k = slipDepts.length;
    let bestTime = Infinity;
    let bestOrderIndices = null;
    let permutationsCount = 0;

    // Precompute pairwise A* walk times in flat typed arrays
    const walkFromStart = new Float64Array(k);
    const walkMatrix = new Float64Array(k * k);
    for (let i = 0; i < k; i++) {
      walkFromStart[i] = astarCache.get(`${START_NODE.id}->${slipDepts[i].id}`).walkMinutes;
      for (let j = 0; j < k; j++) {
        if (i !== j) {
          walkMatrix[i * k + j] = astarCache.get(`${slipDepts[i].id}->${slipDepts[j].id}`).walkMinutes;
        }
      }
    }

    const baseWaits = new Float64Array(k);
    const trends = new Float64Array(k);
    for (let i = 0; i < k; i++) {
      const q = state.queues[slipDepts[i].id];
      baseWaits[i] = q.baseWait;
      trends[i] = q.trendPerMin;
    }

    const used = new Uint8Array(k);
    const currentOrder = new Int32Array(k);

    // Incremental prefix DFS evaluates every single permutation (k!) without redundant prefix work
    function searchPermutations(depth, prevIdx, currentTime) {
      if (depth === k) {
        permutationsCount++;
        if (currentTime < bestTime - 1e-9) {
          bestTime = currentTime;
          bestOrderIndices = currentOrder.slice();
        }
        return;
      }

      for (let idx = 0; idx < k; idx++) {
        if (used[idx]) continue;
        used[idx] = 1;
        currentOrder[depth] = idx;

        const walk = depth === 0 ? walkFromStart[idx] : walkMatrix[prevIdx * k + idx];
        const arrival = Math.round((currentTime + walk) * 10) / 10;
        const rawWait = baseWaits[idx] + trends[idx] * arrival;
        const wait = rawWait <= 1 ? 1 : Math.round(rawWait * 10) / 10;
        const depart = Math.round((arrival + wait) * 10) / 10;

        searchPermutations(depth + 1, idx, depart);
        used[idx] = 0;
      }
    }

    searchPermutations(0, -1, 0);
    const bestOrderIds = Array.from(bestOrderIndices, (idx) => slipDepts[idx].id);

    const bestDepts = bestOrderIds.map((id) => DEPT_BY_ID[id]);
    const bestEval = evaluateOrdering(bestDepts, astarCache);

    // Run real Dijkstra and real BFS along the exact same optimal leg sequence
    let dijkstraExplored = 0;
    let dijkstraSteps = 0;
    let dijkstraWalk = 0;
    let bfsExplored = 0;
    let bfsSteps = 0;
    let bfsWalk = 0;

    for (const leg of bestEval.legs) {
      const dRes = dijkstraGrid(leg.from.target, leg.to.target);
      dijkstraExplored += dRes.nodesExplored;
      dijkstraSteps += dRes.steps;
      dijkstraWalk = round1(dijkstraWalk + dRes.walkMinutes);

      const bRes = bfsGrid(leg.from.target, leg.to.target);
      bfsExplored += bRes.nodesExplored;
      bfsSteps += bRes.steps;
      bfsWalk = round1(bfsWalk + bRes.walkMinutes);
    }

    const timeSaved = round1(Math.max(0, slipEval.totalTime - bestEval.totalTime));

    return {
      best: bestEval,
      slip: slipEval,
      timeSaved,
      permutationsCount,
      comparison: {
        astar: {
          nodesExplored: bestEval.totalAStarExplored,
          steps: bestEval.totalSteps,
          walkMin: bestEval.totalWalkMin,
          totalTime: bestEval.totalTime
        },
        dijkstra: {
          nodesExplored: dijkstraExplored,
          steps: dijkstraSteps,
          walkMin: dijkstraWalk,
          totalTime: round1(dijkstraWalk + bestEval.totalWaitMin)
        },
        bfs: {
          nodesExplored: bfsExplored,
          steps: bfsSteps,
          walkMin: bfsWalk,
          totalTime: round1(bfsWalk + bestEval.totalWaitMin)
        }
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 6. DOM References
  // ---------------------------------------------------------------------------
  const dom = {
    modeBadge: document.getElementById("modeBadge"),
    statusBanner: document.getElementById("statusBanner"),
    departmentList: document.getElementById("departmentList"),
    selectedCountBadge: document.getElementById("selectedCountBadge"),
    selectDefaultBtn: document.getElementById("selectDefaultBtn"),
    clearTestsBtn: document.getElementById("clearTestsBtn"),

    hospitalMap: document.getElementById("hospitalMap"),
    findRouteBtn: document.getElementById("findRouteBtn"),
    rushHourBtn: document.getElementById("rushHourBtn"),
    resetBtn: document.getElementById("resetBtn"),
    playPauseBtn: document.getElementById("playPauseBtn"),
    speedBtns: Array.from(document.querySelectorAll(".speed-btn")),

    simStatusText: document.getElementById("simStatusText"),
    simTargetText: document.getElementById("simTargetText"),
    simClockText: document.getElementById("simClockText"),

    replannedPill: document.getElementById("replannedPill"),
    kpiTotalTime: document.getElementById("kpiTotalTime"),
    kpiBreakdown: document.getElementById("kpiBreakdown"),
    kpiTimeSaved: document.getElementById("kpiTimeSaved"),
    kpiSlipTime: document.getElementById("kpiSlipTime"),
    permsEvaluatedText: document.getElementById("permsEvaluatedText"),
    optimalOrderChips: document.getElementById("optimalOrderChips"),
    previousOrderCompare: document.getElementById("previousOrderCompare"),
    routeStepsList: document.getElementById("routeStepsList"),
    comparisonTableBody: document.getElementById("comparisonTableBody"),

    demoStep1: document.getElementById("demoStep1"),
    demoStep2: document.getElementById("demoStep2"),
    demoStep3: document.getElementById("demoStep3")
  };

  // Grid cell elements [r][c], room overlays, and patient marker
  const cellElements = [];
  const roomOverlays = {};
  let patientMarkerEl = null;

  // ---------------------------------------------------------------------------
  // 7. Rendering: Prescription Slip & Hospital Grid Map
  // ---------------------------------------------------------------------------
  function formatTrendText(trendPerMin) {
    const per10 = round1(trendPerMin * 10);
    if (per10 > 0) return `▲ +${per10}m/10m Rising`;
    if (per10 < 0) return `▼ ${per10}m/10m Falling`;
    return "— Steady";
  }

  function renderDepartmentList() {
    dom.departmentList.innerHTML = "";
    const selectedCount = state.selectedIds.size;
    dom.selectedCountBadge.textContent = `${selectedCount} selected`;

    for (const dept of DEPARTMENTS) {
      const isSelected = state.selectedIds.has(dept.id);
      const q = state.queues[dept.id];

      const item = document.createElement("div");
      item.className = `dept-item${isSelected ? " selected" : ""}`;
      item.dataset.deptId = dept.id;

      const topRow = document.createElement("div");
      topRow.className = "dept-top-row";

      const label = document.createElement("label");
      label.className = "dept-check-label";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = isSelected;
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          state.selectedIds.add(dept.id);
        } else {
          state.selectedIds.delete(dept.id);
        }
        onInputsChanged("Prescription slip updated");
      });

      const nameSpan = document.createElement("span");
      nameSpan.className = "dept-name";
      nameSpan.textContent = dept.name;

      label.appendChild(checkbox);
      label.appendChild(nameSpan);

      const wingSpan = document.createElement("span");
      wingSpan.className = "dept-wing";
      wingSpan.textContent = dept.wing;

      topRow.appendChild(label);
      topRow.appendChild(wingSpan);

      const queueRow = document.createElement("div");
      queueRow.className = "dept-queue-row";

      const queueInfo = document.createElement("div");
      queueInfo.className = "queue-info";

      const waitSpan = document.createElement("span");
      waitSpan.className = "queue-wait-val";
      waitSpan.textContent = `Wait: ${q.baseWait} min`;

      const trendSpan = document.createElement("span");
      const isUp = q.trendPerMin > 0;
      trendSpan.className = `trend-pill ${isUp ? "trend-up" : "trend-down"}`;
      trendSpan.textContent = formatTrendText(q.trendPerMin);

      queueInfo.appendChild(waitSpan);
      queueInfo.appendChild(trendSpan);

      const adjusters = document.createElement("div");
      adjusters.className = "queue-adjusters";

      const minusBtn = document.createElement("button");
      minusBtn.type = "button";
      minusBtn.className = "btn-stepper";
      minusBtn.title = `Decrease ${dept.name} queue by 3 min`;
      minusBtn.setAttribute("aria-label", `Decrease ${dept.name} queue`);
      minusBtn.textContent = "−";
      minusBtn.addEventListener("click", () => {
        adjustDepartmentQueue(dept.id, -3);
      });

      const plusBtn = document.createElement("button");
      plusBtn.type = "button";
      plusBtn.className = "btn-stepper";
      plusBtn.title = `Increase ${dept.name} queue by 3 min`;
      plusBtn.setAttribute("aria-label", `Increase ${dept.name} queue`);
      plusBtn.textContent = "+";
      plusBtn.addEventListener("click", () => {
        adjustDepartmentQueue(dept.id, 3);
      });

      adjusters.appendChild(minusBtn);
      adjusters.appendChild(plusBtn);

      queueRow.appendChild(queueInfo);
      queueRow.appendChild(adjusters);

      item.appendChild(topRow);
      item.appendChild(queueRow);

      // Include interactive live sliders on key departments (and all default 4)
      if (["blood", "xray", "ecg", "urine"].includes(dept.id)) {
        const sliderRow = document.createElement("div");
        sliderRow.className = "dept-slider-row";
        const slider = document.createElement("input");
        slider.type = "range";
        slider.min = "1";
        slider.max = "60";
        slider.step = "1";
        slider.value = String(q.baseWait);
        slider.className = "dept-slider";
        slider.setAttribute("aria-label", `${dept.name} queue minutes slider`);
        slider.addEventListener("input", () => {
          state.queues[dept.id].baseWait = Number(slider.value);
          waitSpan.textContent = `Wait: ${q.baseWait} min`;
        });
        slider.addEventListener("change", () => {
          onInputsChanged(`${dept.name} queue updated to ${q.baseWait} min`);
        });
        sliderRow.appendChild(slider);
        item.appendChild(sliderRow);
      }

      dom.departmentList.appendChild(item);
    }
  }

  function adjustDepartmentQueue(deptId, delta) {
    const next = Math.min(60, Math.max(1, state.queues[deptId].baseWait + delta));
    state.queues[deptId].baseWait = next;
    renderDepartmentList();
    onInputsChanged(`${DEPT_BY_ID[deptId].name} queue adjusted to ${next} min`);
  }

  function buildHospitalMap() {
    dom.hospitalMap.innerHTML = "";
    cellElements.length = 0;

    for (let r = 0; r < GRID_ROWS; r++) {
      const rowEls = [];
      for (let c = 0; c < GRID_COLS; c++) {
        const ch = GRID_STRINGS[r][c];
        const cell = document.createElement("div");
        cell.className = "map-cell";
        if (ch === "#") {
          cell.classList.add("wall");
        } else if (ch === "S") {
          cell.classList.add("start-tile");
        } else if (ch !== ".") {
          cell.classList.add("room-tile");
        }
        dom.hospitalMap.appendChild(cell);
        rowEls.push(cell);
      }
      cellElements.push(rowEls);
    }

    // Room label overlays
    const allRooms = [START_NODE, ...DEPARTMENTS];
    for (const room of allRooms) {
      const overlay = document.createElement("div");
      overlay.className = `room-overlay${room.id === "start" ? " start-overlay" : ""}`;
      const leftPct = (room.box.c1 / GRID_COLS) * 100;
      const topPct = (room.box.r1 / GRID_ROWS) * 100;
      const widthPct = ((room.box.c2 - room.box.c1 + 1) / GRID_COLS) * 100;
      const heightPct = ((room.box.r2 - room.box.r1 + 1) / GRID_ROWS) * 100;

      overlay.style.left = `${leftPct}%`;
      overlay.style.top = `${topPct}%`;
      overlay.style.width = `${widthPct}%`;
      overlay.style.height = `${heightPct}%`;

      const lbl = document.createElement("span");
      lbl.className = "room-badge-label";
      lbl.textContent = room.shortLabel;
      overlay.appendChild(lbl);

      const orderTag = document.createElement("span");
      orderTag.className = "room-order-tag";
      orderTag.style.display = "none";
      overlay.appendChild(orderTag);

      dom.hospitalMap.appendChild(overlay);
      roomOverlays[room.id] = { overlay, orderTag };
    }

    // Patient moving dot overlay
    patientMarkerEl = document.createElement("div");
    patientMarkerEl.className = "patient-marker";
    patientMarkerEl.style.width = `${100 / GRID_COLS}%`;
    patientMarkerEl.style.height = `${100 / GRID_ROWS}%`;
    const dot = document.createElement("div");
    dot.className = "patient-dot";
    patientMarkerEl.appendChild(dot);
    dom.hospitalMap.appendChild(patientMarkerEl);
    movePatientMarker(START_NODE.target.r, START_NODE.target.c);
    syncMapSelectionHighlights();
  }

  function movePatientMarker(r, c) {
    if (!patientMarkerEl) return;
    patientMarkerEl.style.left = `${(c / GRID_COLS) * 100}%`;
    patientMarkerEl.style.top = `${(r / GRID_ROWS) * 100}%`;
  }

  function syncMapSelectionHighlights() {
    for (const dept of DEPARTMENTS) {
      const isSelected = state.selectedIds.has(dept.id);
      const ov = roomOverlays[dept.id];
      if (ov) {
        ov.overlay.classList.toggle("selected", isSelected);
      }
      for (let r = dept.box.r1; r <= dept.box.r2; r++) {
        for (let c = dept.box.c1; c <= dept.box.c2; c++) {
          cellElements[r][c].classList.toggle("room-selected", isSelected);
        }
      }
    }
  }

  function clearMapOverlays() {
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        cellElements[r][c].classList.remove("explored", "path-cell", "target-stop", "visited-stop");
      }
    }
    for (const dept of DEPARTMENTS) {
      const ov = roomOverlays[dept.id];
      if (ov) {
        ov.orderTag.style.display = "none";
        ov.orderTag.textContent = "";
      }
    }
    movePatientMarker(START_NODE.target.r, START_NODE.target.c);
  }

  // ---------------------------------------------------------------------------
  // 8. Rendering: Results Panel & Comparison Table
  // ---------------------------------------------------------------------------
  function showBanner(message, type) {
    dom.statusBanner.textContent = message;
    dom.statusBanner.className = `status-banner banner-${type}`;
  }

  function hideBanner() {
    dom.statusBanner.className = "status-banner hidden";
    dom.statusBanner.textContent = "";
  }

  function renderResults(result, replannedInfo) {
    if (!result) {
      dom.kpiTotalTime.textContent = "—";
      dom.kpiBreakdown.textContent = "Walk + Queue Wait";
      dom.kpiTimeSaved.textContent = "—";
      dom.kpiSlipTime.textContent = "Slip order: —";
      dom.permsEvaluatedText.textContent = "";
      dom.optimalOrderChips.innerHTML =
        '<span class="placeholder-note">Run "Find My Best Route" to compute optimal sequence.</span>';
      dom.previousOrderCompare.classList.add("hidden");
      dom.replannedPill.classList.add("hidden");
      dom.routeStepsList.innerHTML =
        '<li class="empty-state">Select your tests and click <strong>Find My Best Route</strong> to see arrival times, queue waits, and walking steps.</li>';
      dom.comparisonTableBody.innerHTML = `
        <tr><td><strong>A* (MediPath)</strong></td><td>—</td><td>—</td><td>—</td></tr>
        <tr><td>Dijkstra</td><td>—</td><td>—</td><td>—</td></tr>
        <tr><td>BFS</td><td>—</td><td>—</td><td>—</td></tr>
      `;
      return;
    }

    const { best, slip, timeSaved, permutationsCount, comparison } = result;
    dom.kpiTotalTime.textContent = `${best.totalTime.toFixed(1)} min`;
    dom.kpiBreakdown.textContent = `Walk ${best.totalWalkMin.toFixed(1)}m + Wait ${best.totalWaitMin.toFixed(1)}m`;

    if (timeSaved > 0) {
      dom.kpiTimeSaved.textContent = `${timeSaved.toFixed(1)} min`;
    } else {
      dom.kpiTimeSaved.textContent = "0.0 min";
    }
    dom.kpiSlipTime.textContent = `Slip order: ${slip.totalTime.toFixed(1)} min`;
    dom.permsEvaluatedText.textContent = `${permutationsCount.toLocaleString()} orderings checked`;

    // Order chips
    const chipsHtml = [
      `<span class="order-chip start-chip">Entrance</span>`,
      ...best.orderDepts.map(
        (d, idx) => `<span class="order-arrow">→</span><span class="order-chip">${idx + 1}. ${d.shortLabel}</span>`
      )
    ].join("");
    dom.optimalOrderChips.innerHTML = chipsHtml;

    // Room order tags on map
    best.orderDepts.forEach((d, idx) => {
      const ov = roomOverlays[d.id];
      if (ov) {
        ov.orderTag.textContent = `#${idx + 1}`;
        ov.orderTag.style.display = "inline-block";
      }
    });

    // Replanned feedback
    if (replannedInfo && replannedInfo.changed) {
      dom.replannedPill.classList.remove("hidden");
      dom.previousOrderCompare.classList.remove("hidden");
      dom.previousOrderCompare.innerHTML = `<strong>Re-planned!</strong> Previous order (${replannedInfo.prevLabels.join(
        " → "
      )}) → New order (<strong>${best.orderDepts.map((d) => d.shortLabel).join(" → ")}</strong>)`;
    } else {
      dom.replannedPill.classList.add("hidden");
      dom.previousOrderCompare.classList.add("hidden");
    }

    // Step-by-step itinerary
    dom.routeStepsList.innerHTML = "";
    best.legs.forEach((leg, idx) => {
      const li = document.createElement("li");
      li.className = "route-step-card";
      li.dataset.legIndex = String(idx);
      li.innerHTML = `
        <div class="route-step-num">${idx + 1}</div>
        <div>
          <div class="route-step-title">
            <span>${leg.to.name}</span>
            <span>Done @ ${leg.departTime.toFixed(1)}m</span>
          </div>
          <div class="route-step-meta">
            <span>Walk: ${leg.walkMin.toFixed(1)}m (${leg.astar.steps} tiles)</span>
            <span>Arrive: ${leg.arrivalTime.toFixed(1)}m</span>
            <span>Queue Wait: <strong>${leg.waitMin.toFixed(1)}m</strong></span>
          </div>
        </div>
      `;
      dom.routeStepsList.appendChild(li);
    });

    // Algorithm Comparison Table (Real A* vs Dijkstra vs BFS counts)
    dom.comparisonTableBody.innerHTML = `
      <tr class="row-astar">
        <td><strong>A* (MediPath)</strong></td>
        <td><strong>${comparison.astar.nodesExplored}</strong></td>
        <td>${comparison.astar.steps} tiles (${comparison.astar.walkMin.toFixed(1)}m)</td>
        <td><strong>${comparison.astar.totalTime.toFixed(1)} min</strong></td>
      </tr>
      <tr>
        <td>Dijkstra</td>
        <td>${comparison.dijkstra.nodesExplored}</td>
        <td>${comparison.dijkstra.steps} tiles (${comparison.dijkstra.walkMin.toFixed(1)}m)</td>
        <td>${comparison.dijkstra.totalTime.toFixed(1)} min</td>
      </tr>
      <tr>
        <td>BFS</td>
        <td>${comparison.bfs.nodesExplored}</td>
        <td>${comparison.bfs.steps} tiles (${comparison.bfs.walkMin.toFixed(1)}m)</td>
        <td>${comparison.bfs.totalTime.toFixed(1)} min</td>
      </tr>
    `;
  }

  // ---------------------------------------------------------------------------
  // 9. Step-by-Step Animation Engine
  // ---------------------------------------------------------------------------
  function stopAnimation() {
    if (state.anim.timerId !== null) {
      clearTimeout(state.anim.timerId);
      state.anim.timerId = null;
    }
    state.anim.running = false;
    state.anim.paused = false;
    dom.playPauseBtn.disabled = true;
    dom.playPauseBtn.textContent = "Pause";
  }

  /**
   * Builds sequential animation frames:
   * For each leg, first reveal explored A* nodes in small batches,
   * then step the patient dot tile-by-tile along the final path.
   */
  function buildAnimationFrames(result) {
    const frames = [];
    const legs = result.best.legs;

    legs.forEach((leg, legIdx) => {
      // Reveal explored nodes in bursts so exploration is visible & brisk
      const explored = leg.astar.explored;
      const batchSize = 3;
      for (let i = 0; i < explored.length; i += batchSize) {
        frames.push({
          type: "explore",
          legIdx,
          targetName: leg.to.name,
          cells: explored.slice(i, i + batchSize),
          clock: legIdx === 0 ? 0 : legs[legIdx - 1].departTime
        });
      }

      // Walk step-by-step along the final A* path
      const path = leg.astar.path;
      const startClock = legIdx === 0 ? 0 : legs[legIdx - 1].departTime;
      for (let p = 0; p < path.length; p++) {
        const walkedSoFar = p * WALK_MIN_PER_STEP;
        frames.push({
          type: "walk",
          legIdx,
          targetName: leg.to.name,
          cell: path[p],
          isArrival: p === path.length - 1,
          arrivalTime: leg.arrivalTime,
          waitMin: leg.waitMin,
          departTime: leg.departTime,
          clock: round1(startClock + walkedSoFar)
        });
      }
    });

    return frames;
  }

  function highlightActiveItineraryStep(legIdx) {
    const items = dom.routeStepsList.querySelectorAll(".route-step-card");
    items.forEach((el, i) => {
      el.classList.toggle("active-step", i === legIdx);
    });
  }

  function scheduleNextFrame() {
    if (!state.anim.running || state.anim.paused) return;
    const delay = SPEED_DELAYS_MS[state.speed];
    state.anim.timerId = setTimeout(runAnimationTick, delay);
  }

  function runAnimationTick() {
    if (!state.anim.running || state.anim.paused) return;

    if (state.anim.frameIndex >= state.anim.frames.length) {
      state.anim.running = false;
      dom.playPauseBtn.disabled = true;
      dom.playPauseBtn.textContent = "Done";
      dom.simStatusText.textContent = "Route complete!";
      dom.simTargetText.textContent = "All tests finished";
      highlightActiveItineraryStep(-1);
      return;
    }

    const frame = state.anim.frames[state.anim.frameIndex++];
    highlightActiveItineraryStep(frame.legIdx);

    if (frame.type === "explore") {
      dom.simStatusText.textContent = `Exploring A* paths → ${frame.targetName}`;
      dom.simTargetText.textContent = frame.targetName;
      dom.simClockText.textContent = `${frame.clock.toFixed(1)} min`;
      for (const pt of frame.cells) {
        cellElements[pt.r][pt.c].classList.add("explored");
      }
    } else if (frame.type === "walk") {
      const { r, c } = frame.cell;
      cellElements[r][c].classList.add("path-cell");
      movePatientMarker(r, c);
      dom.simTargetText.textContent = frame.targetName;

      if (frame.isArrival) {
        cellElements[r][c].classList.add("visited-stop");
        dom.simStatusText.textContent = `Arrived at ${frame.targetName} (Wait ${frame.waitMin.toFixed(1)}m)`;
        dom.simClockText.textContent = `${frame.departTime.toFixed(1)} min`;
      } else {
        dom.simStatusText.textContent = `Walking to ${frame.targetName}…`;
        dom.simClockText.textContent = `${frame.clock.toFixed(1)} min`;
      }
    }

    scheduleNextFrame();
  }

  function startAnimation(result) {
    stopAnimation();
    clearMapOverlays();
    // Re-apply order tags after clearMapOverlays
    result.best.orderDepts.forEach((d, idx) => {
      const ov = roomOverlays[d.id];
      if (ov) {
        ov.orderTag.textContent = `#${idx + 1}`;
        ov.orderTag.style.display = "inline-block";
      }
      cellElements[d.target.r][d.target.c].classList.add("target-stop");
    });

    state.anim.frames = buildAnimationFrames(result);
    state.anim.frameIndex = 0;
    state.anim.running = true;
    state.anim.paused = false;

    dom.playPauseBtn.disabled = false;
    dom.playPauseBtn.textContent = "Pause";
    runAnimationTick();
  }

  // ---------------------------------------------------------------------------
  // 10. Event Handlers & Demo Flow
  // ---------------------------------------------------------------------------
  function setDemoStepActive(stepNum) {
    dom.demoStep1.classList.toggle("active", stepNum === 1);
    dom.demoStep2.classList.toggle("active", stepNum === 2);
    dom.demoStep3.classList.toggle("active", stepNum === 3);
  }

  function onInputsChanged(reasonText) {
    syncMapSelectionHighlights();
    renderDepartmentList();
    if (state.lastResult) {
      state.pendingReplan = true;
      showBanner(`${reasonText}. Click "Find My Best Route" to re-plan with updated inputs.`, "info");
    }
  }

  function handleFindBestRoute() {
    if (state.selectedIds.size === 0) {
      showBanner("Please select at least 1 department test on the Prescription Slip.", "rush");
      return;
    }

    const prevIds = state.lastOptimizedOrderIds ? state.lastOptimizedOrderIds.slice() : null;
    const result = optimizeRoute();
    const newIds = result.best.orderIds;

    const orderChanged =
      prevIds !== null &&
      (prevIds.length !== newIds.length || prevIds.some((id, idx) => id !== newIds[idx]));

    const replannedInfo = orderChanged
      ? {
          changed: true,
          prevLabels: prevIds.map((id) => DEPT_BY_ID[id].shortLabel)
        }
      : null;

    state.lastOptimizedOrderIds = newIds;
    state.lastResult = result;
    state.pendingReplan = false;

    renderResults(result, replannedInfo);
    startAnimation(result);

    if (orderChanged) {
      showBanner(
        `Re-planned! Optimal order changed to: ${result.best.orderDepts
          .map((d) => d.shortLabel)
          .join(" → ")} (${result.best.totalTime.toFixed(1)} min total)`,
        "replanned"
      );
      setDemoStepActive(3);
    } else {
      if (state.isRushHour) {
        showBanner(
          `Rush Hour route planned (${result.best.totalTime.toFixed(1)} min). Saved ${result.timeSaved.toFixed(
            1
          )} min vs prescription slip order.`,
          "info"
        );
      } else {
        hideBanner();
      }
      setDemoStepActive(2);
    }
  }

  function handleSimulateRushHour() {
    initQueuesFromMode(true);
    renderDepartmentList();

    dom.modeBadge.textContent = "Rush Hour Active";
    dom.modeBadge.className = "mode-badge mode-rush";
    dom.rushHourBtn.classList.add("active-rush");

    if (state.lastResult) {
      state.pendingReplan = true;
    }

    showBanner(
      'Rush Hour simulated! All department queues spiked sharply — click "Find My Best Route" to re-plan.',
      "rush"
    );
    setDemoStepActive(3);
  }

  function handleReset() {
    stopAnimation();
    initQueuesFromMode(false);
    state.lastOptimizedOrderIds = null;
    state.lastResult = null;
    state.pendingReplan = false;

    dom.modeBadge.textContent = "Normal Hours";
    dom.modeBadge.className = "mode-badge mode-normal";
    dom.rushHourBtn.classList.remove("active-rush");

    clearMapOverlays();
    renderDepartmentList();
    syncMapSelectionHighlights();
    renderResults(null, null);
    hideBanner();

    dom.simStatusText.textContent = 'Ready — Click "Find My Best Route"';
    dom.simTargetText.textContent = "—";
    dom.simClockText.textContent = "0.0 min";
    setDemoStepActive(1);
  }

  function handlePlayPause() {
    if (!state.anim.running) return;
    state.anim.paused = !state.anim.paused;
    if (state.anim.paused) {
      if (state.anim.timerId !== null) {
        clearTimeout(state.anim.timerId);
        state.anim.timerId = null;
      }
      dom.playPauseBtn.textContent = "Play";
      dom.simStatusText.textContent = "Paused";
    } else {
      dom.playPauseBtn.textContent = "Pause";
      runAnimationTick();
    }
  }

  // Wire listeners
  dom.findRouteBtn.addEventListener("click", handleFindBestRoute);
  dom.rushHourBtn.addEventListener("click", handleSimulateRushHour);
  dom.resetBtn.addEventListener("click", handleReset);
  dom.playPauseBtn.addEventListener("click", handlePlayPause);

  dom.speedBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.speed = btn.dataset.speed;
      dom.speedBtns.forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  dom.selectDefaultBtn.addEventListener("click", () => {
    state.selectedIds = new Set(DEPARTMENTS.filter((d) => d.defaultSelected).map((d) => d.id));
    onInputsChanged("Default 4 tests selected");
  });

  dom.clearTestsBtn.addEventListener("click", () => {
    state.selectedIds.clear();
    onInputsChanged("All tests cleared");
  });

  // Expose pure functions for automated verification if running in Node/test harness
  if (typeof window !== "undefined") {
    window.MediPath = {
      GRID_STRINGS,
      DEPARTMENTS,
      START_NODE,
      astarGrid,
      dijkstraGrid,
      bfsGrid,
      optimizeRoute,
      state
    };
  }

  // Initialize App
  initQueuesFromMode(false);
  buildHospitalMap();
  renderDepartmentList();
  setDemoStepActive(1);
})();

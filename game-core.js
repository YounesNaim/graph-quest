// Graph Quest 3D — cœur du jeu : règles, génération aléatoire garantie et solveur.
// Module pur (aucune dépendance Three.js/DOM) pour être testable sous Node.

export const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const nodeById = (level, id) => level.nodes.find(n => n.id === id);
export const edgeBetween = (level, a, b) =>
  level.edges.find(e => edgeKey(e.a, e.b) === edgeKey(a, b));
export const degreeOf = (level, id) =>
  level.edges.filter(e => e.a === id || e.b === id).length;
export const artefactCount = level =>
  level.nodes.filter(n => n.type === 'artefact').length;

// ---------------------------- Aléatoire reproductible ----------------------------
export function createRng(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

// ---------------------------- État et règles ----------------------------
export function initialState(level) {
  return {
    current: level.start,
    visited: new Set([level.start]),
    usedEdges: new Set(),
    energy: level.energy,
    artefacts: new Set(),
    lastWeight: null,
    lastBridge: false,
    moves: 0,
  };
}

// Vérifie une règle par règle, sans effet de bord. `target` est le nœud cliqué.
export function canMove(level, state, edge, target) {
  const k = edgeKey(edge.a, edge.b);
  const n = nodeById(level, target);
  const prev = nodeById(level, state.current);

  if (state.usedEdges.has(k))
    return { ok: false, msg: `Règle 2 (Unicité des arêtes) : l'arête ${prev.label} ↔ ${n.label} a déjà été empruntée.` };
  if (n.type === 'corrompu')
    return { ok: false, msg: 'Règle 7 (Corruption) : ce nœud est corrompu, visite interdite.' };
  if (state.visited.has(target))
    return { ok: false, msg: `Règles 3 & 13 (Unicité / Non-retour) : ${n.label} a déjà été visité.` };
  if (edge.directed && !(edge.a === state.current && edge.b === target))
    return { ok: false, msg: `Règle 5 (Sens unique) : l'arête ${prev.label} ↔ ${n.label} ne se parcourt que dans le sens de la flèche.` };
  if (prev.color && n.color && prev.color === n.color)
    return { ok: false, msg: `Règle 4 (Alternance) : ${prev.label} (${prev.color}) et ${n.label} (${n.color}) ont la même couleur.` };
  if (state.energy < edge.w)
    return { ok: false, msg: `Règle 6 (Énergie) : il faut ${edge.w} d'énergie, il n'en reste que ${state.energy}.` };
  if (level.bridges.has(k) && state.lastBridge)
    return { ok: false, msg: 'Règle 9 (Ponts) : deux ponts consécutifs sont interdits.' };
  if (state.lastWeight === edge.w)
    return { ok: false, msg: `Règle 15 (Poids contrastés) : deux arêtes de poids ${edge.w} consécutives sont interdites.` };
  if (n.type === 'sortie') {
    if (degreeOf(level, level.exit) % 2 !== 0)
      return { ok: false, msg: 'Règle 10 (Sortie paire) : la Sortie est de degré impair, inactivable.' };
    if (state.artefacts.size < artefactCount(level))
      return { ok: false, msg: `Règle 11 (Artefacts) : il reste ${artefactCount(level) - state.artefacts.size} artefact(s) à collecter.` };
  }
  if (n.type === 'portail' && state.visited.has(n.target)) {
    const t = nodeById(level, n.target);
    return { ok: false, msg: `Règles 8 & 13 : la destination du portail (${t.label}) a déjà été visitée — ne vous rendez pas sur ce portail.` };
  }
  return { ok: true };
}

// Applique un déplacement valide et renvoie le nouvel état + les étapes d'animation.
// Portail : le nœud porte d'entrée est visité, puis téléportation gratuite vers la
// cible ; la séquence poids/ponts est réinitialisée (la téléportation coupe la chaîne).
export function applyMove(level, state, edge, target) {
  const s = {
    ...state,
    visited: new Set(state.visited),
    usedEdges: new Set(state.usedEdges),
    artefacts: new Set(state.artefacts),
  };
  const k = edgeKey(edge.a, edge.b);
  s.usedEdges.add(k);
  s.energy -= edge.w;
  s.lastWeight = edge.w;
  s.lastBridge = level.bridges.has(k);
  s.moves += 1;

  const n = nodeById(level, target);
  const steps = [target];
  s.visited.add(target);

  const collect = id => {
    if (nodeById(level, id).type === 'artefact') s.artefacts.add(id);
  };

  if (n.type === 'portail') {
    steps.push(n.target);
    s.visited.add(n.target);
    s.current = n.target;
    s.lastWeight = null;
    s.lastBridge = false;
    collect(n.target);
    return { state: s, steps, portal: true };
  }
  s.current = target;
  collect(target);
  return { state: s, steps, portal: false };
}

export function isWin(level, state) {
  return state.current === level.exit
    && state.artefacts.size === artefactCount(level)
    && state.visited.size >= level.minVisits;
}

export function validMoves(level, state) {
  const out = [];
  for (const e of level.edges) {
    let target = null;
    if (e.a === state.current) target = e.b;
    else if (e.b === state.current) target = e.a;
    else continue;
    if (canMove(level, state, e, target).ok) out.push({ edge: e, target });
  }
  return out;
}

// ---------------------------- Solveur exhaustif ----------------------------
// Explore tous les chemins légaux (backtracking). `cap` limite le nombre de
// solutions mémorisées ; `maxIter` borne le travail pour rester interactif.
export function solve(level, startState = null, cap = 2, maxIter = 100000) {
  const solutions = [];
  let iter = 0;
  let completed = true;

  function dfs(state, moves) {
    if (solutions.length >= cap || !completed) return;
    if (++iter > maxIter) { completed = false; return; }
    if (isWin(level, state)) { solutions.push(moves); return; }
    if (state.current === level.exit) return; // entrée prématurée = impasse
    for (const e of level.edges) {
      let target = null;
      if (e.a === state.current) target = e.b;
      else if (e.b === state.current) target = e.a;
      else continue;
      if (!canMove(level, state, e, target).ok) continue;
      const res = applyMove(level, state, e, target);
      dfs(res.state, moves.concat([{ edge: e, target }]));
    }
  }
  dfs(startState || initialState(level), []);
  return { count: solutions.length, solutions, completed };
}

// ---------------------------- Ponts ----------------------------
export function computeBridges(level) {
  const bridges = new Set();
  for (const target of level.edges) {
    const adj = new Map();
    for (const e of level.edges) {
      if (e === target) continue;
      if (!adj.has(e.a)) adj.set(e.a, []);
      if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push(e.b);
      adj.get(e.b).push(e.a);
    }
    const seen = new Set([target.a]);
    const stack = [target.a];
    while (stack.length) {
      const n = stack.pop();
      for (const m of adj.get(n) || []) {
        if (!seen.has(m)) { seen.add(m); stack.push(m); }
      }
    }
    if (!seen.has(target.b)) bridges.add(edgeKey(target.a, target.b));
  }
  return bridges;
}

// ---------------------------- Génération aléatoire ----------------------------
const PARAMS = {
  facile:  { pathLen: [5, 6], extraNodes: 1, extraEdges: 1, directedP: 0.10, portalP: 0.0,  corruptP: 0.20, energyMargin: 4, minSlack: 2, unique: false, branchOnly: false },
  normal:  { pathLen: [6, 7], extraNodes: 2, extraEdges: 3, directedP: 0.25, portalP: 0.5,  corruptP: 0.30, energyMargin: 2, minSlack: 1, unique: false, branchOnly: false },
  expert:  { pathLen: [7, 8], extraNodes: 3, extraEdges: 3, directedP: 0.35, portalP: 0.3,  corruptP: 0.75, energyMargin: 0, minSlack: 0, unique: true,  branchOnly: true },
};

function labelFor(type, id, artefactIndex) {
  if (type === 'depart') return 'Départ';
  if (type === 'sortie') return 'Sortie';
  if (type === 'artefact') return artefactIndex === 0 ? 'Artefact A' : 'Artefact B';
  if (type === 'corrompu') return 'Corrompu';
  if (type === 'portail') return 'Portail';
  return 'N' + id;
}

function tryGenerate(difficulty, rng) {
  const P = PARAMS[difficulty];
  const pathLen = randInt(rng, P.pathLen[0], P.pathLen[1]);
  const nodes = [];
  const edges = [];
  const positions = [];

  function randomPos() {
    for (let t = 0; t < 60; t++) {
      const p = [rng() * 16 - 8, rng() * 6 - 3, rng() * 10 - 5];
      if (positions.every(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) > 2.1)) {
        positions.push(p);
        return p;
      }
    }
    const p = [rng() * 16 - 8, rng() * 6 - 3, rng() * 10 - 5];
    positions.push(p);
    return p;
  }

  const artefactIdx = new Set();
  while (artefactIdx.size < 2) artefactIdx.add(randInt(rng, 1, pathLen - 2));
  const artefactOrder = [...artefactIdx];

  for (let i = 0; i < pathLen; i++) {
    const type = i === 0 ? 'depart'
      : i === pathLen - 1 ? 'sortie'
      : artefactIdx.has(i) ? 'artefact' : 'normal';
    nodes.push({
      id: i,
      color: i % 2 === 0 ? 'bleu' : 'orange',
      type,
      label: labelFor(type, i, artefactOrder.indexOf(i)),
      pos: randomPos(),
    });
  }

  let prevW = 0;
  for (let i = 0; i < pathLen - 1; i++) {
    let w;
    do { w = randInt(rng, 1, 3); } while (w === prevW);
    prevW = w;
    edges.push({ a: i, b: i + 1, w, directed: rng() < P.directedP });
  }

  for (let j = 0; j < P.extraNodes; j++) {
    const id = nodes.length;
    const corrupt = rng() < P.corruptP;
    nodes.push({
      id,
      color: corrupt ? null : (rng() < 0.5 ? 'bleu' : 'orange'),
      type: corrupt ? 'corrompu' : 'normal',
      label: labelFor(corrupt ? 'corrompu' : 'normal', id, -1),
      pos: randomPos(),
    });
  }

  const edgeExists = (a, b) => edges.some(e => edgeKey(e.a, e.b) === edgeKey(a, b));
  const pathIds = new Set(Array.from({ length: pathLen }, (_, i) => i));

  let added = 0, tries = 0;
  while (added < P.extraEdges && tries < 60) {
    tries++;
    const a = randInt(rng, 0, nodes.length - 1);
    const b = randInt(rng, 0, nodes.length - 1);
    if (a === b || edgeExists(a, b)) continue;
    if (P.branchOnly && pathIds.has(a) && pathIds.has(b)) continue; // pas de raccourci sur le chemin
    edges.push({ a, b, w: randInt(rng, 1, 3), directed: rng() < P.directedP });
    added++;
  }

  if (rng() < P.portalP) {
    const hosts = nodes.filter(n => n.type === 'normal' || n.type === 'artefact');
    const targets = nodes.filter(n => n.type === 'normal');
    if (hosts.length && targets.length) {
      const pid = nodes.length;
      const target = targets[randInt(rng, 0, targets.length - 1)];
      nodes.push({ id: pid, color: null, type: 'portail', label: 'Portail', pos: randomPos(), target: target.id });
      const host = hosts[randInt(rng, 0, hosts.length - 1)];
      if (!edgeExists(pid, host.id)) {
        edges.push({ a: pid, b: host.id, w: randInt(rng, 1, 3), directed: false });
      }
    }
  }

  const exitId = pathLen - 1;
  let guard = 0;
  while (edges.filter(e => e.a === exitId || e.b === exitId).length % 2 === 1 && guard++ < 25) {
    const candidates = nodes.filter(n => n.id !== exitId && n.type !== 'portail' && !edgeExists(exitId, n.id));
    if (!candidates.length) break;
    const t = candidates[randInt(rng, 0, candidates.length - 1)];
    edges.push({ a: exitId, b: t.id, w: randInt(rng, 1, 3), directed: false });
  }
  if (edges.filter(e => e.a === exitId || e.b === exitId).length % 2 === 1) return null;

  let cost = 0;
  for (let i = 0; i < pathLen - 1; i++) {
    cost += edges.find(e => edgeKey(e.a, e.b) === edgeKey(i, i + 1)).w;
  }

  const level = {
    difficulty,
    nodes,
    edges,
    start: 0,
    exit: exitId,
    energy: cost + P.energyMargin,
    minVisits: pathLen - P.minSlack,
    solution: Array.from({ length: pathLen }, (_, i) => i),
  };
  level.bridges = computeBridges(level);
  return level;
}

// Simule le chemin construit à travers le vrai moteur de règles.
function simulateSolution(level) {
  let state = initialState(level);
  const path = level.solution;
  for (let i = 1; i < path.length; i++) {
    const e = edgeBetween(level, path[i - 1], path[i]);
    if (!e || !canMove(level, state, e, path[i]).ok) return false;
    state = applyMove(level, state, e, path[i]).state;
  }
  return isWin(level, state);
}

function fallbackLevel() {
  // Chaîne simple garantie : 5 nœuds, cycle pour une sortie de degré pair.
  const nodes = [
    { id: 0, color: 'bleu', type: 'depart', label: 'Départ', pos: [-6, 0, 0] },
    { id: 1, color: 'orange', type: 'artefact', label: 'Artefact A', pos: [-3, 1, -2] },
    { id: 2, color: 'bleu', type: 'normal', label: 'N2', pos: [0, 0, 1] },
    { id: 3, color: 'orange', type: 'artefact', label: 'Artefact B', pos: [3, -1, -1] },
    { id: 4, color: 'bleu', type: 'sortie', label: 'Sortie', pos: [6, 0, 0] },
  ];
  const edges = [
    { a: 0, b: 1, w: 1 }, { a: 1, b: 2, w: 2 }, { a: 2, b: 3, w: 1 },
    { a: 3, b: 4, w: 2 }, { a: 4, b: 0, w: 3 },
  ];
  const level = { difficulty: 'facile', nodes, edges, start: 0, exit: 4, energy: 11, minVisits: 4, solution: [0, 1, 2, 3, 4] };
  level.bridges = computeBridges(level);
  return level;
}

// Génère un niveau dont la solution est garantie par construction puis vérifiée
// par le solveur (unicité exigée en Expert). Renvoie aussi la graine pour rejouer.
export function generateLevel(difficulty, seed) {
  const P = PARAMS[difficulty] || PARAMS.normal;
  const rng = createRng(seed >>> 0);
  const maxAttempts = P.unique ? 120 : 60;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const level = tryGenerate(difficulty, rng);
    if (!level || !simulateSolution(level)) continue;
    if (P.unique) {
      const res = solve(level, null, 2, 60000);
      if (!res.completed || res.count !== 1) continue;
    }
    level.seed = seed >>> 0;
    return level;
  }
  const fb = fallbackLevel();
  fb.seed = seed >>> 0;
  fb.fallback = true;
  return fb;
}

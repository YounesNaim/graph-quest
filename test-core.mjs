// Tests du cœur du jeu : génération garantie, solveur, portail.
// Lancer avec : node test-core.mjs
import {
  generateLevel, solve, initialState, canMove, applyMove, isWin,
  validMoves, edgeBetween, nodeById, artefactCount, createRng,
} from './game-core.js';

let failures = 0;
function check(cond, label) {
  if (!cond) { failures++; console.error('ÉCHEC:', label); }
}

// 1. Génération : chaque niveau produit est soluble par son chemin construit,
//    et Expert n'a qu'une seule solution.
const NB = 20;
for (const diff of ['facile', 'normal', 'expert']) {
  let portals = 0, fallbacks = 0;
  const t0 = Date.now();
  for (let i = 0; i < NB; i++) {
    const seed = 1000 + i * 77;
    const level = generateLevel(diff, seed);
    check(!!level, `${diff} seed ${seed}: niveau généré`);
    if (level.fallback) { fallbacks++; continue; }
    if (level.nodes.some(n => n.type === 'portail')) portals++;

    // Chemin construit valide de bout en bout
    let state = initialState(level);
    for (let k = 1; k < level.solution.length; k++) {
      const e = edgeBetween(level, level.solution[k - 1], level.solution[k]);
      const c = canMove(level, state, e, level.solution[k]);
      check(c.ok, `${diff} seed ${seed}: pas ${k} du chemin construit (${c.msg || ''})`);
      if (!c.ok) break;
      state = applyMove(level, state, e, level.solution[k]).state;
    }
    check(isWin(level, state), `${diff} seed ${seed}: chemin construit = victoire`);

    const res = solve(level, null, 2, 60000);
    check(res.count >= 1, `${diff} seed ${seed}: au moins une solution`);
    if (diff === 'expert') {
      check(res.completed && res.count === 1, `${diff} seed ${seed}: solution unique (trouvé ${res.count}, completed ${res.completed})`);
    }
    // Sortie de degré pair (règle 10)
    const deg = level.edges.filter(e => e.a === level.exit || e.b === level.exit).length;
    check(deg % 2 === 0, `${diff} seed ${seed}: sortie de degré pair`);
  }
  console.log(`${diff}: ${NB} niveaux testés en ${Date.now() - t0} ms — portails: ${portals}, fallbacks: ${fallbacks}`);
}

// 2. Portail : téléportation, réinitialisation de la séquence, refus si cible visitée.
{
  const level = {
    nodes: [
      { id: 0, color: 'bleu', type: 'depart', label: 'Départ', pos: [0, 0, 0] },
      { id: 1, color: 'orange', type: 'normal', label: 'Alpha', pos: [1, 0, 0] },
      { id: 2, color: null, type: 'portail', label: 'Portail', pos: [2, 0, 0], target: 3 },
      { id: 3, color: 'bleu', type: 'normal', label: 'Delta', pos: [3, 0, 0] },
      { id: 4, color: 'orange', type: 'sortie', label: 'Sortie', pos: [4, 0, 0] },
    ],
    edges: [
      { a: 0, b: 1, w: 1 }, { a: 1, b: 2, w: 1 }, { a: 3, b: 4, w: 1 }, { a: 2, b: 4, w: 2 },
    ],
    start: 0, exit: 4, energy: 10, minVisits: 2,
  };
  level.bridges = new Set();

  let state = initialState(level);
  state = applyMove(level, state, edgeBetween(level, 0, 1), 1).state; // poids 1
  const ePortal = edgeBetween(level, 1, 2);
  // Règle 15 : deux poids 1 consécutifs -> le portail est bloqué ici (comportement règle)
  check(!canMove(level, state, ePortal, 2).ok, 'portail: règle 15 bloque deux poids 1 consécutifs');

  // Contournement : état où le dernier poids est 2
  state = initialState(level);
  state.lastWeight = 2;
  state.visited.add(1);
  state.current = 1;
  state.usedEdges.add('0-1');
  const c = canMove(level, state, ePortal, 2);
  check(c.ok, 'portail: entrée autorisée si la règle 15 est satisfaite');
  const res = applyMove(level, state, ePortal, 2);
  check(res.portal === true, 'portail: drapeau portal');
  check(res.steps.join(',') === '2,3', 'portail: étapes [portail, Delta]');
  check(res.state.current === 3, 'portail: état current = Delta');
  check(res.state.lastWeight === null && res.state.lastBridge === false, 'portail: séquence réinitialisée');
  check(res.state.visited.has(2) && res.state.visited.has(3), 'portail: les deux nœuds visités');

  // Cible déjà visitée (Delta), Portail lui-même non visité -> entrée refusée dès le clic
  const state2 = { ...res.state, visited: new Set([0, 1, 3]) };
  state2.current = 1;
  state2.usedEdges = new Set(['0-1']);
  state2.lastWeight = 2;
  const c2 = canMove(level, state2, ePortal, 2);
  check(!c2.ok && /destination du portail/.test(c2.msg), 'portail: refus si destination visitée, avec message clair');
}

// 3. Solveur depuis un état intermédiaire (utilisé par l'indice)
{
  const level = generateLevel('normal', 4242);
  if (!level.fallback) {
    let state = initialState(level);
    const first = validMoves(level, state)[0];
    if (first) {
      state = applyMove(level, state, first.edge, first.target).state;
      const res = solve(level, state, 1, 60000);
      check(typeof res.count === 'number', 'solveur depuis état intermédiaire répond');
    }
  }
}

// 4. Reproductibilité : même graine -> même niveau
{
  const a = generateLevel('normal', 999);
  const b = generateLevel('normal', 999);
  check(JSON.stringify(a.nodes) === JSON.stringify(b.nodes)
    && JSON.stringify(a.edges) === JSON.stringify(b.edges), 'même graine -> même niveau');
  const rng1 = createRng(42), rng2 = createRng(42);
  check(rng1() === rng2(), 'RNG reproductible');
}

console.log(failures === 0 ? '\nTOUS LES TESTS PASSENT' : `\n${failures} ÉCHEC(S)`);
process.exit(failures === 0 ? 0 : 1);

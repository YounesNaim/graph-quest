# ★ Graph Quest 3D

Jeu 3D de théorie des graphes construit avec **Three.js**. Chaque partie est un
**graphe aléatoire dont la solution est mathématiquement garantie**.

## Nouveautés (v2)

- **Niveaux aléatoires à solvabilité garantie** : le chemin solution est tiré
  d'abord, le graphe est construit autour, puis un **solveur par backtracking**
  vérifie que la solution existe (et qu'elle est **unique** en mode Expert).
- **3 difficultés** : Facile (plusieurs issues tolérées), Normal, Expert
  (solution unique, énergie au plus juste, leurres et pièges).
- **Graine reproductible** : chaque niveau affiche sa graine ; « Recommencer »
  rejoue exactement le même graphe.
- **Portail corrigé** : le pion est animé jusqu'à la destination, la séquence
  poids/ponts est réinitialisée après téléportation, et l'entrée sur un portail
  dont la destination est visitée est **refusée dès le clic** avec un message
  clair (plus de blocage en fin de course).
- **Indice intelligent** : le solveur calcule le prochain coup valide depuis
  la position courante et surligne la destination.
- **Défaite détectée précisément** : si le solveur prouve qu'il ne reste aucune
  solution, la partie s'arrête avec explication.

## But du jeu

Atteindre la **Sortie** (étoile dorée) après avoir collecté tous les artefacts
(anneaux verts), en visitant au moins le minimum indiqué dans le HUD, sans
enfreindre les **15 règles** (connexité, unicité des arêtes/nœuds, alternance
bleu/orange, sens unique, énergie, corruption, portails, ponts, sortie de degré
pair, artefacts, exploration minimale, non-retour, dernière arête, poids
contrastés). Le détail des règles est affiché dans le jeu.

## Lancer le jeu

Les modules ES et Three.js chargé via CDN nécessitent un petit serveur statique :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## Contrôles

- **Clic** sur un nœud voisin (surligné) : se déplacer le long de l'arête.
- **Glisser** : orbiter la caméra. **Molette** : zoom.
- **Facile / Normal / Expert** : change de difficulté et génère un nouveau niveau.
- **🎲 Nouveau niveau** : nouveau graphe aléatoire de la difficulté courante.
- **↻ Recommencer ce niveau** : rejoue le même graphe (même graine).
- **💡 Indice** : prochain coup d'une solution existant depuis la position courante.

## Architecture

- `game-core.js` — module **pur et sans dépendance** : moteur des 15 règles
  (`canMove`, `applyMove`), générateur (`generateLevel`), solveur exhaustif
  (`solve`), calcul des ponts. Partagé entre le jeu et les tests.
- `index.html` — rendu 3D Three.js et interface (HUD, animations, indices).
- `test-core.mjs` — tests du cœur.

### Garantie mathématique

1. **Construction** : le chemin solution est tiré aléatoirement (couleurs en
   alternance, poids non répétés consécutivement, artefacts sur le chemin,
   sortie de degré pair forcée), puis des leurres sont ajoutés.
2. **Vérification** : le chemin construit est rejoué à travers le vrai moteur
   de règles ; en Expert, le solveur impose en plus **une seule solution**.
3. Si aucune génération ne convient après plusieurs tentatives, un niveau de
   secours simple est utilisé (marqué `fallback`).

## Tests

```bash
node test-core.mjs
```

Les tests vérifient pour chaque difficulté : solvabilité du chemin construit,
existence d'au moins une solution, **unicité en Expert**, sortie de degré pair,
comportement du portail (téléportation, réinitialisation de séquence, refus si
destination visitée), solveur depuis un état intermédiaire et reproductibilité
par graine.

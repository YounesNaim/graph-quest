# ★ Graph Quest 3D

Un jeu 3D de théorie des graphes construit avec **Three.js** (JavaScript 3D).
Explorez un graphe exposé en 3D : nœuds colorés, arêtes pondérées, arêtes orientées,
ponts et portails. Chaque déplacement doit respecter **15 règles**.

## But du jeu

Atteindre la **Sortie** (étoile dorée) après avoir collecté les **2 artefacts**
(anneaux verts), en visitant **au moins 6 nœuds**, sans enfreindre les 15 règles.

## Les 15 règles

1. **Connexité** — on se déplace uniquement le long d'une arête reliant deux nœuds.
2. **Unicité des arêtes** — chaque arête ne peut être empruntée qu'une seule fois.
3. **Unicité des nœuds** — chaque nœud ne peut être visité qu'une seule fois.
4. **Alternance** — il faut alterner nœuds bleus / orange à chaque déplacement (portails exemptés).
5. **Sens unique** — une arête ornée d'une flèche ne se parcourt que dans le sens de la flèche.
6. **Énergie** — chaque arête coûte son poids en énergie ; la réserve de départ est de 13.
7. **Corruption** — les nœuds rouges (corrompus) sont interdits de visite.
8. **Portails** — le nœud violet téléporte gratuitement vers Delta : aucun coût, aucune arête empruntée ; la destination ne doit pas avoir été visitée.
9. **Ponts** — deux ponts (arêtes jaunes pointillées) ne peuvent pas être empruntés consécutivement.
10. **Sortie paire** — la Sortie n'est activable que si son degré (nombre d'arêtes) est pair.
11. **Artefacts** — les 2 artefacts doivent être collectés avant d'activer la Sortie.
12. **Exploration minimale** — il faut visiter au moins 6 nœuds avant de terminer.
13. **Non-retour** — impossible de revenir sur un nœud déjà quitté, même par un portail.
14. **Dernière arête** — la dernière arête empruntée doit mener directement à la Sortie.
15. **Poids contrastés** — deux arêtes de même poids consécutives sont interdites.

## Lancer le jeu

Les modules ES et Three.js chargé via CDN nécessitent un petit serveur statique :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Ou avec n'importe quel autre serveur statique (`npx serve`, `live-server`, etc.).

## Contrôles

- **Clic** sur un nœud voisin (surligné) : se déplacer le long de l'arête.
- **Glisser** : orbiter la caméra. **Molette** : zoom.
- **↻ Recommencer** : réinitialise la partie.
- **💡 Voir la solution** : affiche le chemin de référence.

## Solution de référence (spoiler)

`Départ → Alpha → Beta → Artefact A → Delta → Artefact B → Gamma → Sortie`

Coût total : 11 énergie (il en reste 2), 8 nœuds visités, 2 artefacts collectés.
La solution a été validée par simulation : les 15 règles sont respectées.

## Structure

- `index.html` — jeu complet (données du graphe, règles, rendu 3D Three.js, interaction).

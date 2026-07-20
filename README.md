# Multiple Window 3D Scene

Une scène 3D unique, partagée entre plusieurs fenêtres du navigateur. Chaque
fenêtre est un hublot ouvert sur le même espace : déplacez-les sur l'écran et
leurs contenus réagissent les uns aux autres, comme s'il n'y avait qu'un seul
monde derrière votre bureau.

Three.js en modules ES, servis tels quels. Aucun build, aucune dépendance à
installer.

## Lancer

Les modules ES ne fonctionnent pas depuis `file://`, il faut un serveur local :

```bash
python3 -m http.server 8080     # ou : npx serve
```

Ouvrez ensuite `http://localhost:8080` dans **plusieurs fenêtres séparées** du
même navigateur — de vraies fenêtres (Ctrl+N), pas des onglets — et faites-les
glisser les unes vers les autres.

En développement, préférez `dev-server.py` fourni ici : il désactive le cache.
Les modules ES sont chargés directement par le navigateur, et un module en
cache mélangé à un module frais produit des erreurs déroutantes.

## Ce qu'on peut faire

- **Rapprocher deux fenêtres.** Un pont de matière se tend entre les Objets.
  Leurs auras se penchent l'une vers l'autre et se condensent du côté du pont,
  qui prend le dessus à mesure qu'elles lui cèdent leur énergie.
- **Les faire se toucher.** Les Objets s'aplatissent comme deux cellules, puis
  leurs contours s'effacent dans la zone commune : ils se lisent comme une
  seule masse. Au chevauchement complet, une supernova s'allume.
- **Passer la souris sur un Objet.** La matière se creuse sous le curseur avec
  une réponse élastique, l'aura s'écarte, et l'Objet est bousculé dans le sens
  du geste — plus vous allez vite, plus il part loin.
- **Secouer une fenêtre.** Son Objet ballotte par inertie, son halo traîne.
- **Ouvrir le panneau** (engrenage) pour changer la Forme (sphère ↔ cube, morph
  animé), la Teinte, et lire les images par seconde. **R** remet le compteur à
  zéro sans rien ouvrir.

Le nombre de fenêtres n'est pas limité : chacune reçoit sa Teinte, et un pont
est créé pour **chaque paire**.

## Comment ça tient debout

**Un monde en pixels d'écran.** Il n'existe qu'une scène, dont les coordonnées
sont celles de l'écran physique. Chaque fenêtre la décale de
`(-screenX, -screenY)` et la regarde par une caméra orthographique calée au
pixel. Elle n'affiche donc que la portion située derrière elle — c'est toute
l'illusion.

**Aucun serveur.** Les fenêtres se parlent par `localStorage` : chacune y écrit
son enregistrement et lit celui des autres. L'événement `storage` ne se
déclenche que dans les *autres* fenêtres, ce qui en fait un canal de diffusion
gratuit. Un battement de cœur horodaté purge les fenêtres fermées brutalement.

**Une horloge sans synchronisation.** Toutes les animations sont fonction du
temps écoulé depuis minuit. Deux fenêtres ouvertes à dix minutes d'écart
calculent donc la même image, sans avoir jamais eu à s'accorder.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | `importmap` vers Three.js, markup statique du panneau. |
| `css/style.css` | Thème sombre. La Teinte courante est l'unique accent, injectée en variable CSS. |
| `js/main.js` | La scène, la boucle de rendu, toutes les interactions. |
| `js/WindowManager.js` | Le registre des fenêtres : inscription, battement de cœur, purge. |
| `js/shaders.js` | Tout le GLSL, en chaînes. Bruit simplex partagé, shaders du verre et de l'aura. |
| `js/materials.js` | Deux fabriques de matériaux : le verre, et l'aura sous ses trois modes. |
| `js/shapes.js` | Le registre de Formes et leur grille de sommets commune. |
| `js/controls.js` | Le panneau. Il ignore tout de Three.js et rappelle `main.js`. |

## Quelques partis pris

**Le verre est un shader sur mesure.** Un `MeshPhysicalMaterial` à transmission
est invisible sur fond noir, faute de quoi que ce soit à réfracter derrière.
L'opacité y sépare deux apports : le corps *occulte*, donc il est pondéré ; les
reflets *émettent*, et de la lumière ne cache rien, donc ils s'ajoutent sans
pondération. D'où un alpha prémultiplié — sinon rendre l'Objet transparent
éteindrait aussi ce qui le fait briller.

**Les auras sont des quads face à la caméra.** Celle-ci étant orthographique et
fixe, un billboard donne un volume crédible pour une fraction du coût d'une
géométrie, et le mélange additif rend le résultat indépendant de l'ordre de
rendu. Un seul shader, trois modes : halo, pont, noyau.

**Le morph de Forme est gratuit.** Toutes les Formes dérivent de la *même*
grille de sommets, donc le sommet *i* de l'une correspond au sommet *i* de
l'autre : le morph se réduit à une interpolation en vertex shader.

**Les déformations se mesurent en espace écran**, jamais en angle sur la
sphère. Projeter le curseur sur la surface place le creux à un angle `asin(r)`
du pôle — cette dérivée diverge au bord, et le creux s'emballerait près de la
silhouette.

**Les mouvements passent par des ressorts.** Une interpolation démarre à sa
vitesse maximale : aussi lente soit-elle réglée, elle réagit instantanément et
ne donne que de la mollesse. Un système du second ordre part d'une vitesse
nulle, d'où un vrai temps mort au début du geste comme au retour.

**La fusion ne calcule aucune surface implicite.** Chaque Objet éteint son
contour là où il est à l'intérieur de la silhouette du voisin. Le voisin en
faisant autant, il ne reste que le contour extérieur de leur réunion — l'effet
d'une metaball pour le prix d'un `smoothstep`.

## Réglages

Les constantes en tête de `js/main.js` portent leur unité et leur intention :
`FALLOFF`, `PALETTE`, `PONT_LOIN` / `PONT_PRES` (apparition et fusion du pont,
en multiples de la somme des rayons), et les familles `SOURIS_*`, `POUSSE_*`,
`AURA_*`, `SECOUSSE_*`. L'aspect de la matière se règle dans
`js/materials.js` : `uAlpha`, `uVeines`, `uLisere`, `uWobble`, `uRipple`.

## Limites connues

- Les fenêtres doivent partager **le même navigateur et le même profil** :
  `localStorage` n'est ni partagé entre profils, ni avec la navigation privée.
- `screenX` / `screenY` sont approximatifs selon l'habillage de fenêtre du
  système ; l'alignement exact reste au mieux de ce que le navigateur rapporte.
- Les réglages vivent en `sessionStorage`, que les navigateurs *recopient* dans
  une fenêtre ouverte depuis une autre : une fenêtre dupliquée hérite de la
  Teinte de sa parente. Ctrl+N pour une session vierge.

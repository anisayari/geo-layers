# Geo Layers

Éditeur de cartes animées pour le navigateur, construit avec React, TypeScript et Leaflet.

## Démarrage

Avec Node.js 24 et npm, exécutez à la racine du dépôt les commandes suivantes.

```sh
npm ci
npm run dev
```

Ouvrez l’adresse locale affichée par Vite. Les contours des pays sont embarqués dans le projet. Les fonds cartographiques sont chargés auprès du fournisseur sélectionné et demandent un accès à Internet.

## Créer une animation

1. Choisissez un pays et un modèle. Un changement de modèle régénère les plans.
2. En mode **Edit**, déplacez un repère ou cliquez sur la carte pour déplacer le plan sélectionné. Réglez le zoom, le cadrage et la durée de pause.
3. Déplacez le curseur de la chronologie ou utilisez **Play** pour vérifier la transition. Un nouveau plan prend la priorité sur la pause du précédent dès son heure de début.
4. Cliquez sur **Export JSON** pour garder une copie réutilisable avec **Import JSON**. Le navigateur conserve également le dernier projet dans son stockage local quand celui-ci est disponible.

Sur petit écran, passez de **Carte** à **Plans** pour sélectionner une étape et régler la caméra. Le panneau **Projet** regroupe les fonds, les modèles, les actions et les fichiers JSON. **Play** ramène la carte au premier plan.

Dans la chronologie, glissez un losange pour déplacer le début du plan ou la poignée droite d’un bloc pour régler sa pause. Au clavier, utilisez **Tab** pour atteindre la règle de lecture, une poignée ou un losange. Les flèches avancent ou reculent de 0,1 seconde, et de 1 seconde avec **Maj**. Sur la règle, **Début** et **Fin** rejoignent les deux extrémités de l’animation.

Un import contient une liste `keyframes`, éventuellement vide. Chaque plan a des coordonnées `lat` et `lng` numériques. Les identifiants doivent être uniques. Un fichier invalide laisse le projet courant intact.

Si un ancien projet local ne passe plus ces contrôles, la sauvegarde automatique est suspendue. Utilisez **Récupérer l’original** à côté d’**Export JSON** pour garder une copie du brouillon. Vous pouvez corriger le fichier puis le réimporter. **Remplacer la sauvegarde** demande confirmation avant de reprendre l’enregistrement du projet affiché.

## Vérification

```sh
npm test
npm run lint
npm run build
npm run preview
```

Après compilation, vérifiez que le fond reste visible pendant la lecture, après une pause et après le redimensionnement de la fenêtre. Exportez puis réimportez un projet vide pour vérifier qu’aucun plan de démonstration ne réapparaît.

Vérifiez aussi le montage à 320 pixels de largeur. Faites défiler les pistes, contrôlez l’alignement avec leurs noms puis réduisez la dernière pause. Un mouvement vertical sans changement de position horizontale doit conserver la nouvelle durée jusqu’au relâchement.

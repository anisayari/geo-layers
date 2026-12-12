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

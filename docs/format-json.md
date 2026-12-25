# Lutinfluence — Tous pour Noël, chacun pour soi !

Les fichiers UTF-8 du dossier data sont des données de confiance de l’éditeur. Utilisez des guillemets doubles, des nombres entiers sans guillemets et du texte simple. Évitez les commentaires, les virgules finales et les balises HTML.

- **config.json** pilote les joueurs, les manches, la jauge, les points et les quotas. La somme des quotas doit égaler nombreManches. La jauge commence au-dessus de zéro. Le seuil ne dépasse pas le maximum. impactSansMajorite fixe la variation de la jauge en cas d’égalité en tête (−1 par défaut). La V1 prend en charge un objectif par personnage et la victoire partagée.
- **personnages.json** contient les huit rôles. Modifiez nom, titre, description, icone, couleur hexadécimale et objectif.description. Conservez les identifiants uniques. Si objectif.id change, renommez aussi cette clé dans toutes les conséquences. Le nombre de personnages doit correspondre à nombrePersonnages et couvrir tous les joueurs.
- **evenements.json** contient 12 problèmes, 5 opportunités et 3 événements bénéfiques. Pour ajouter un événement, copiez un bloc, donnez-lui un nouvel id, adaptez titre, description, image, icone, categorie et impactInitial, puis augmentez nombreEvenements. Conservez une catégorie de selectionEvenements. Pour changer la fréquence, ajustez les quotas.
- Chaque décision A à D possède un titre, une description, un effet sauvegardeNoel de −1 à +4 et une entrée consequences par objectif entre −3 et +3, zéros compris. Un changement du nombre de décisions exige de modifier decisionsParEvenement et chaque événement. Les points s’appliquent à tous les rôles distribués.
- Pour remplacer une icône par une illustration, ajoutez le fichier au chemin indiqué par image, par exemple images/personnages/bricolin.webp ou images/evenements/evt-001.webp. Respectez la casse. Un autre chemin relatif local vers un PNG, JPG ou WebP est possible.

Après modification, vérifiez avec node --test. Le premier test contrôle aussi la banque initiale de 80 décisions et les sommes +48 et −32 par objectif. Adaptez ces références si le rééquilibrage est intentionnel. Redémarrez entre deux parties.

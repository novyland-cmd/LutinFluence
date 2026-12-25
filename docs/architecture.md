# Lutinfluence — Tous pour Noël, chacun pour soi !

## Référence et réutilisation

Analyse du README, de script.js et des ressources de #LeMeilleurHashtag 1.10. Le projet original reste inchangé. Sa connexion PeerJS relie les invités au navigateur hôte, qui reçoit et résout les votes. Un joueur ayant accès à ce navigateur pourrait consulter les données des autres joueurs. La version actuelle déplace donc l’autorité dans le moteur partagé par serveur.js et server/worker.js. Aucun service PeerJS requis.

Éléments repris ou adaptés du jeu original : qrcode.js et sa licence, meeple Novy fourni par l’auteur, invitation par paramètre p, partage Web Share et repli sur copie, confirmation des déductions et principe de conservation des places lors des déconnexions.

## Échanges

Le client charge les trois JSON et contrôle leur cohérence. Une empreinte de version détecte les écarts accidentels. Le serveur charge et valide ses propres fichiers. POST /api accepte create, join, poll, act et leave. Un code public identifie la partie. Un jeton aléatoire privé conservé localement identifie le joueur. Le téléphone interroge le serveur environ toutes les 1,1 seconde. Chaque réponse contient uniquement la vue publique et les données du demandeur, puis le classement à la fin. Les voix sont révélées sous forme de décompte par décision.

Le moteur traite chaque action de manière synchrone. Il vérifie le jeton via le serveur, la phase, le numéro de manche et la réponse déjà enregistrée. Seule la phase VOTING permet de remplacer une réponse. Le dernier vote déclenche la résolution immédiate. En phase ROUND_RESULT, seul l’hôte peut avancer, sans validation des autres joueurs. LOBBY → ROLE_REVEAL → VOTING → ROUND_RESULT. L’entrée en vote applique l’événement une fois et ouvre la discussion. Après la dernière validation, FINAL_DEDUCTION mène à GAME_OVER_SUCCESS. GAME_OVER_FAILURE intervient à zéro ou sous le seuil final. scoring.js calcule les deux bonus.

## Limites du prototype

- L’opérateur du serveur doit être digne de confiance. Le trafic HTTP local ne bénéficie pas du chiffrement HTTPS.
- Mémoire en mode Node. Sur Cloudflare, chaque salle conserve son état et son empreinte dans un Durable Object SQLite. Les données fixes sont réinjectées à la restauration. Les écritures sont sérialisées avec blockConcurrencyWhile. Après quatre heures sans contact de personne, la salle expire. Une seule session courante par navigateur et chemin. Effacer les données du site fait perdre sa place.
- Une déconnexion conserve la place. Un départ confirmé (leave) retire le joueur et sa réponse en cours. Les manches résolues restent acquises. Le premier joueur restant reprend la salle si l’hôte quitte. Sous le minimum en cours de jeu, CANCELLED termine la partie sans gagnant. Une déconnexion définitive sans départ explicite peut toujours bloquer le groupe.
- Les illustrations utilisent les icônes de remplacement en attendant les fichiers WebP. Le rendu des émojis dépend du téléphone.
- Les totaux théoriques sont identiques par objectif. La distribution des événements et les préférences de vote peuvent favoriser certains personnages. Les valeurs sont provisoires.

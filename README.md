# Lutinfluence • 0.1.2
**Tous pour Noël, chacun pour soi !**

© 2026 NovyLand Games – Yvon Landry

3 à 8 joueurs • 10 ans et plus • 20 à 30 minutes

## Première partie à la maison

1. Reliez le Mac et les téléphones au même réseau Wi-Fi privé, sans isolation des appareils.
2. Sur le Mac avec Node.js 22 ou plus récent, double-cliquez sur Lancer.command. Autre possibilité depuis le dossier du projet dans Terminal, exécutez `node serveur.js`. Aucune dépendance à installer.
3. Gardez le Terminal ouvert et le Mac éveillé. Autorisez les connexions entrantes si macOS le demande. Sur le téléphone hôte, ouvrez l’adresse Wi-Fi indiquée, par exemple `http://192.168.1.23:8080`. Si plusieurs adresses apparaissent, vérifiez l’adresse du Mac dans les détails du réseau Wi-Fi. Évitez localhost pour les invitations.
4. Choisissez **Créer une partie**, puis entrez votre nom. Les autres joueurs scannent le QR ou ouvrent la même adresse et saisissent le code. Chaque joueur utilise son propre navigateur. Sur le réseau local HTTP, le partage natif peut être indisponible. Utilisez alors le QR ou copiez le lien manuellement.
5. Commencez à trois ou plus. Consultez les règles au bas de la page. Pour reprendre après une fermeture, ouvrez la même adresse dans le même navigateur avec le stockage local activé.
6. À la fin, revenez à l’accueil. Ctrl+C arrête le serveur et efface les salles.

Si le port est occupé, lancez `PORT=8090 node serveur.js`. Si la connexion échoue, vérifiez le pare-feu, le Wi-Fi invité et le VPN.

## Déploiement

Le serveur Node peut servir le jeu entier. Sur Internet, utilisez un service Node persistant avec HTTPS, une seule instance, démarrage par `npm start`, port donné par PORT. Laissez le paramètre serveur vide pour une origine commune. Réservez le prototype aux tests privés. Prévoyez une limitation des requêtes et de la création de salles avant une ouverture publique.

Pour GitHub Pages, hébergez d’abord ce même serveur en HTTPS. Dans data/config.json des **deux** copies, donnez à serveur l’origine HTTPS du service sans /api. Définissez ORIGIN sur le serveur à l’origine exacte du site Pages, sans le chemin du dépôt. Publiez index.html, css, js, data, images et vendor dans la racine publiée. Une modification des données demande le redémarrage du serveur et le rechargement des téléphones. GitHub Pages seul ne peut pas arbitrer la partie.

## Vérifications

Exécutez `node --test` à la racine. [Résultats des 19 tests](docs/tests.txt). Les tests exercent le moteur, les vues, le QR et le gestionnaire HTTP en mémoire. L’ouverture du port a été refusée dans l’environnement de développement. La connexion réseau, la lecture du QR par caméra et le rendu sur Safari iOS et Chrome Android restent à valider.

Essai manuel conseillé sur trois appareils ou plus. Vérifiez la lisibilité en portrait, le maintien d’un choix avant confirmation, le rechargement après vote, le retour après veille, le blocage des votes en double et les déductions simultanées. Vérifiez aussi un abandon collectif à zéro et une fin à sept.

[Architecture et limites](docs/architecture.md) · [Modifier le jeu](docs/format-json.md)

## Changements de la version 0.1.2

Il faut plus de la moitié des voix pour retenir une décision. Sans majorité, les scores personnels restent inchangés et Noël perd un point en plus de l’impact initial de l’événement.

Le bouton Quitter la partie demande confirmation. Le joueur sort du classement et son vote en cours est retiré. La partie continue si au moins trois joueurs restent. Sinon elle s’arrête sans gagnant. Fermer simplement son navigateur conserve sa place.

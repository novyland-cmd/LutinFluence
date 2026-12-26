# Lutinfluence • 0.1.3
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

## Changements de la version 0.1.3

Le site statique communique avec un Worker Cloudflare. Chaque code à six chiffres désigne un Durable Object avec stockage SQLite. Le Worker et Node partagent le même traitement des joueurs et le même moteur. Les règles, les contenus et les écrans restent identiques. Le dernier départ supprime la salle. Le mode local reste en mémoire.

## Préparer Cloudflare

Depuis la racine du projet, avec Node.js 22.12+ ou 24 et npm, vérifiez la construction sans publier. Wrangler est un outil de développement, sans dépendance ajoutée au jeu.

```sh
npm test
npx wrangler@4.158.0 deploy --dry-run
npx wrangler@4.158.0 dev --local
```

La dernière commande lance une API locale de développement. Arrêtez-la avec Ctrl+C. Pour jouer directement sur le Wi-Fi, utilisez Lancer.command comme auparavant.

## Mise en production après autorisation

1. Vérifiez le compte, la disponibilité du nom `lutinfluence-api` et les identifiants des deux limites dans `wrangler.toml`. Conservez la migration SQLite v1 lors des mises à jour. Activez le sous-domaine workers.dev du compte au besoin.

   ```sh
   npx wrangler@4.158.0 login
   npx wrangler@4.158.0 whoami
   npx wrangler@4.158.0 deploy
   ```

2. Copiez l’origine HTTPS affichée par Wrangler dans le champ `serveur` du fichier `data/config.json` du site. Remplacez le sous-domaine de cet exemple par le vôtre.

   ```json
   "serveur": "https://lutinfluence-api.VOTRE-SOUS-DOMAINE.workers.dev"
   ```

   Le client ajoute `/api`. Une valeur vide appelle `/api` sur le site lui-même et nécessite donc un routage vers le Worker si le site est statique. Le serveur HTTP local ignore cette adresse distante. Seul le champ `serveur` est exclu de l’empreinte. Vous pouvez donc le modifier sans republier le Worker. Pour tout autre changement des données, terminez les parties avant de republier les deux côtés.

3. Publiez `index.html` et les dossiers `css`, `js`, `data`, `images` et `vendor` sous [novyland.ca/LutinFluence/](https://novyland.ca/LutinFluence/). Le Worker accepte les requêtes du navigateur depuis `https://novyland.ca` sans chemin ni www. Le QR renvoie au site avec `?p=123456`, sans jeton privé.
4. Rechargez le site sur trois téléphones. Créez une salle, rejoignez-la par QR et par lien, votez, puis rechargez un téléphone après son vote. Comparez les résultats et quittez tous la salle. L’ancien lien doit ensuite signaler une partie introuvable.

## Limites et conservation

- Les actions sont sauvegardées immédiatement. Les consultations authentifiées prolongent la salle avec une précision d’une minute. Une alarme nettoie les salles après environ quatre heures sans activité. Un navigateur qui continue à interroger la salle la maintient active.
- Limites Cloudflare par adresse IP et par centre de données, approximatives sur 60 secondes, de 720 requêtes POST et 6 créations. Les téléphones sur un même Wi-Fi peuvent partager une IP. Les corps sont limités à 8 192 octets. CORS ne remplace pas les jetons de session.
- SQLite est prévu pour le [forfait gratuit](https://developers.cloudflare.com/durable-objects/platform/pricing/). À huit joueurs pendant 30 minutes, comptez environ 13 100 consultations à 1,1 seconde d’intervalle, en plus des actions et prérequêtes. Surveillez les quotas du compte.

## Vérifications

`npm test` exécute les [tests automatisés](docs/tests.txt) sans réseau. Les tests du Worker simulent les liaisons Cloudflare et recréent le Durable Object entre les requêtes. Le test de reprise a aussi été effectué avec deux processus successifs de workerd et une base SQLite locale. Les limites réelles du compte et les essais sur téléphones restent à vérifier.

Essai manuel conseillé sur trois appareils ou plus. Vérifiez la lisibilité en portrait, le changement de réponse sans confirmation, le rechargement après vote, le retour après veille, le décompte d’un seul vote par joueur et les déductions simultanées. Vérifiez aussi un abandon collectif à zéro et une fin à sept.

[Architecture et limites](docs/architecture.md) · [Modifier le jeu](docs/format-json.md)

## Changements de la version 0.1.2

Votre choix reste surligné jusqu’à ce que vous le changiez ou que tout le monde ait voté. Les résultats s’affichent alors sur tous les écrans. Seul l’hôte peut poursuivre la partie. Chaque sélection enregistre immédiatement un vote secret et remplace le choix précédent. Le vote se termine dès que tous les joueurs ont répondu. La décision qui reçoit le plus de voix s’applique à tous. À quatre joueurs, un vote de 2–1–1 suffit pour l’emporter. Si plusieurs décisions arrivent à égalité en tête, Noël perd 1 point et les scores personnels restent inchangés. Cette pénalité s’ajoute à l’impact initial de l’événement.

Le bouton Quitter la partie demande confirmation. Le joueur sort du classement et son vote en cours est retiré. La partie continue si au moins trois joueurs restent. Sinon elle s’arrête sans gagnant. Fermer simplement son navigateur conserve sa place.

## Vérifier les parties avant un déploiement

Ouvrir directement `parties.html`. Aucun lien dans le jeu. Toute personne qui connaît l’adresse peut consulter les statistiques anonymes sans mot de passe.

Le suivi distingue les parties commencées des salles en attente. Il compte les joueurs inscrits, y compris ceux temporairement déconnectés. Les parties terminées, annulées ou inactives depuis quatre heures sont exclues. La page se rafraîchit toutes les 10 secondes. Sur Cloudflare, chaque action actualise le registre, et les simples consultations des joueurs le font environ une fois par minute.

Publier les fichiers du site et déployer le Worker avec la migration v2. Après la première installation, les salles existantes apparaissent à leur prochaine sauvegarde. Le suivi est indicatif et ne bloque aucune création de partie.

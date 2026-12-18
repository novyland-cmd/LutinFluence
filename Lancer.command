#!/bin/zsh
cd "${0:A:h}"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null; then
 echo "Installez Node.js 22 ou plus récent sur le Mac."
 exit 1
fi
echo "Sur chaque téléphone, ouvrez l’adresse du réseau Wi-Fi affichée ci-dessous."
echo "Gardez cette fenêtre ouverte. Pour arrêter le serveur, appuyez sur Ctrl+C."
node serveur.js

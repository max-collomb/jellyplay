# jellyplay
Media Library :
* serveur en NodeJS
* UI en ReactBootstrap
* [Client Electron Windows et Linux](client-electron/README.md) et [publication des mises à jour](client-electron/RELEASES.md)
* [Client C# utilisant MPV](client-dotnet/client.sln)

## Module partagé

Avec Node 26, conserver les dossiers api, frontend et shared côte à côte, y compris au déploiement.
Exécuter `npm ci` dans chaque application après mise à jour des dépendances.
Les scripts build et typecheck des applications compilent automatiquement shared avec leur propre TypeScript.
Conserver shared/dist et le lien npm vers shared sur le serveur pour PM2 (api/dist/index.js).

Pour travailler sur shared, lancer dans ce dossier `npm ci`, puis `npm run check`, `npm run typecheck` et `npm test`.
Pendant le développement, lancer `npm run watch` dans shared et `npm run dev` dans frontend dans deux terminaux.
Redémarrer le processus API après modification des services partagés.

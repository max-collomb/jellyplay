# Modernisation de Jellyplay API

Audit et migration du 30 décembre 2026 sous Windows avec Node 26.15.1.
Le périmètre couvre uniquement API, sans migration des bases LokiJS.
Les dépendances directes passent de 28 à 19, dont 14 en production.

## Plan et état des travaux

1. **Node 26 et ESM** — Terminé. Utiliser fetch, FormData et Blob natifs. Retirer Undici, Cheerio et extensionless. Les imports locaux en .js permettent de démarrer avec node dist/index.js. Les types Node 26 sont en développement.
2. **TypeScript 6.0.3** — Compilation et tests réussis au commit 3a326da. NodeNext et ES2025 remplacent la résolution bundler. Les migrations des bibliothèques ont été regroupées avec cette étape car les anciens imports de MediaInfo et check-disk-space bloquaient la compilation NodeNext.
3. **Biome 2.6.12** — Remplace ESLint, Airbnb et leurs plugins dès le passage à TypeScript 6. Le formatage et les corrections automatiques sûres sont isolés dans 9a5e9b7. Le nouveau profil recommandé avec noShadow ne reproduit pas toutes les règles Airbnb. Le contrôle des types reste assuré par tsc.
4. **TypeScript 7.1.2** — Terminé au commit 8a53f82 après retrait de typescript-eslint 8.79 dont la contrainte exigeait TypeScript < 6.1. Vérifier les binaires natifs sur le NAS.
5. **HTTP** — Fastify 5.12.10, basic-auth 6.3.1, static 11.0.0, multipart 10.1.10 et favicon 5.0.0. Conserver les hooks et les préfixes. Attendre la fin du transfert et répondre 413 en cas de dépassement des 50 Mio. Le troisième argument facultatif de startHttp permet de tester sans ouvrir le port 3000.
6. **Services** — basic-ftp 6.2.8, check-disk-space 4.0.0, geoip-lite 2.0.3, moviedb-promise 4.0.8 et node-cron 4.7.0 avec ses propres types. Conserver LokiJS 1.5.12 et la cadence de cinq minutes.
7. **Médias** — mediainfo.js 0.3.9 conserve la sortie JSON. video-filename-parser 5.14.11 conserve les tableaux de saisons et épisodes. Comparaison sur médias réels à faire.
8. **Exploitation** — PM2 7.1.4 chargé localement. Le script de démarrage abandonne le chargeur ESM. Une dérogation npm limitée à PM2 remplace semver 7.7.2 par 7.8.6 pour corriger les deux dernières alertes modérées. Retirer cette dérogation dès que PM2 intègre une version corrigée et revérifier les audits.

## Validation reproductible depuis api

~~~sh
npm ci
npm run typecheck
npm run lint
npm run check
npm test
npm outdated
npm audit
npm audit --omit=dev
~~~

npm test compile puis exécute node:test. Les deux tests passent sous Windows. Ils couvrent les noms de film et série, les réponses 401 et 403, les fichiers statiques et le favicon, la lecture partielle, un envoi multipart avec fetch simulé et le chargement WASM sur un fichier factice. Le catalogue est simulé.

Aucune dépendance directe obsolète. Les deux audits indiquent zéro vulnérabilité contre 57 signalements initiaux en production. Biome signale 30 avertissements et 14 informations sans erreur. Traiter progressivement les any explicites, les paramètres inutilisés et les assertions non nulles.

## Avant déploiement Synology

- [ ] Sauvegarder les bases et conserver la révision déployée et son lockfile. Utiliser une copie isolée pour les essais.
- [ ] Rejouer les commandes sur le NAS. Vérifier les permissions, le Node utilisé par PM2, le chargement WASM et la disponibilité des binaires TypeScript et Biome.
- [ ] Comparer les fiches avant et après sur MKV et MP4 multilingues avec sous-titres. Contrôler titres, années, épisodes, codecs, langues, résolutions et durées.
- [ ] Tester les fichiers absents, les plages invalides, les envois dépassant 50 Mio et les échecs du service distant.
- [ ] Vérifier les quotas, FTP, TMDB, les adresses françaises et étrangères et deux cycles cron sur les services de test.
- [ ] Vérifier démarrage, arrêt, redémarrage, journaux PM2 et sauvegarde automatique sur le NAS avant bascule.

## Retour arrière

Si seul le compilateur pose problème, rétablir TypeScript 6.0.3 avec npm install -D --save-exact typescript@6.0.3 et rejouer les contrôles. Pour un retour complet, redéployer la révision précédente avec son lockfile, ses scripts et npm ci, puis reconstruire et redémarrer. Restaurer la sauvegarde uniquement si les données ont été altérées.

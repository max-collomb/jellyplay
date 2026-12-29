# Builds et migration Electron

## Préparer GitHub

1. Dans max-collomb/jellyplay, ouvrir Settings → Actions → General. Autoriser les actions GitHub utilisées par le workflow Electron et vérifier que les règles du dépôt permettent au job de publication de créer une release avec contents: write. GitHub fournit automatiquement GITHUB_TOKEN.
2. La version Windows 1.0.28 est non signée. Pour signer les prochaines versions, renseigner WINDOWS_CERTS (P12 encodé en base64) et WINDOWS_CERTS_PASSWORD dans Settings → Secrets and variables → Actions. Utiliser les originaux du certificat et du mot de passe. Les secrets ne sont pas transférés par Git.
3. Pousser v2 et vérifier les artefacts Windows et Linux dans Actions → Electron. Fusionner dans main avant la première publication. Les changements Electron sur main, v2 et les pull requests déclenchent un build. Run workflow permet aussi de tester sans publier.
4. Réserver les tags vX.Y.Z et les releases stables de jellyplay à Electron. Les clients consultent la dernière release stable. Conserver les deux dépôts publics.

## Publier depuis main

Depuis client-electron avec Node 24, une branche main propre synchronisée et les droits de pousser sur main et de créer les tags, exécuter

    npm ci
    npm run release

La commande incrémente le patch, crée un commit et un tag puis pousse les deux ensemble. Le premier lancement passe de 1.0.28 à 1.0.29. Le workflow attend les deux builds et publie les cinq fichiers. Ne pas lancer une seconde publication locale. Si le push échoue, vérifier le commit et le tag locaux avant de réessayer le push avec git push --atomic origin main refs/tags/v1.0.29 (adapter la version).

## Passerelle unique vers jellyplay

Avant de commencer, vérifier que la dernière version de jellyplay-client est toujours v1.0.28. Si elle a changé, réévaluer les versions avant publication.

1. Publier v1.0.29 dans jellyplay comme indiqué ci-dessus. Tester les deux installateurs et vérifier que resources/app-update.yml indique owner max-collomb et repo jellyplay.
2. Dans **jellyplay-client**, ouvrir Actions → Build and Release Electron App → menu … → Disable workflow. Cette étape évite que le tag de transition ne reconstruise les anciens binaires. Laisser ce workflow désactivé.
3. Avec GitHub CLI authentifié en écriture sur l’ancien dépôt, exécuter dans PowerShell les commandes suivantes. Le tag de l’ancien dépôt pointe sur son dernier code historique. Les binaires proviennent du nouveau dépôt.

~~~powershell
$old = 'max-collomb/jellyplay-client'
$new = 'max-collomb/jellyplay'
$tag = 'v1.0.29'
$dir = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))
gh release download $tag --repo $new --dir $dir.FullName
if ($LASTEXITCODE) { throw 'Téléchargement interrompu' }
$files = @(Get-ChildItem -LiteralPath $dir.FullName -File)
if ($files.Count -ne 5) { throw 'Vérifier les cinq fichiers de la release' }
$paths = $files.FullName
gh release create $tag @paths --repo $old --target master --latest --title $tag --notes "Migration vers https://github.com/$new/releases/tag/$tag"
~~~

4. Vérifier depuis 1.0.28 que la mise à jour est proposée au démarrage ou sous une heure. Accepter le redémarrage et, sous Windows, la demande administrateur. Vérifier la connexion, les préférences et la lecture MPV. Comparer les empreintes des fichiers publiés dans les deux dépôts.
5. Relancer npm run release uniquement dans jellyplay pour publier 1.0.30. Vérifier que 1.0.29 la détecte sur Windows et Linux, puis tester le parcours complet depuis 1.0.28. Conserver la passerelle comme dernière release de jellyplay-client, même après archivage.

## Linux et dépannage

Si le répertoire de l’AppImage est accessible en écriture, la mise à jour intégrée peut remplacer le fichier. Pour les anciennes installations dans /opt, fermer Jellyplay puis exécuter une seule fois sans sudo après publication de la passerelle

~~~bash
bash <(curl -fsSL https://raw.githubusercontent.com/max-collomb/jellyplay/main/client-electron/scripts/install-linux.sh)
~~~

Le raccourci utilisateur pointera vers ~/.local/opt/jellyplay/. L’ancienne copie système reste intacte. Relancer depuis le nouveau raccourci.

Si un build échoue avant publication, corriger la cause et relancer les jobs en échec pour une panne temporaire. Si une version publiée est défectueuse, publier une version corrective supérieure. Si la passerelle elle-même est inutilisable, publier aussi cette correction sur l’ancien dépôt en adaptant le tag. En dernier recours, réinstaller depuis https://github.com/max-collomb/jellyplay/releases/latest sans supprimer les données utilisateur.

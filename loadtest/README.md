# loadtest/ — tests de charge

Envoie beaucoup de requêtes au serveur à rythme fixe et produit un rapport HTML (résumé + graphes)
dans `loadtest/results/` (ignoré par Git). Node 24 seul, aucune dépendance.

```sh
node loadtest/run.mjs                    # liste des scénarios
node loadtest/run.mjs health             # 500 requêtes en 1 minute, sans connexion
TOKEN="..." node loadtest/run.mjs events # scénarios qui demandent d'être connecté
start loadtest/results/<fichier>.html    # ouvrir un rapport (Windows)
```

`TOKEN` : ta session sur le site (F12 → Application → Local storage → `session-token`).
Ne le mets jamais dans Git, un chat ou une capture.

## Mesurer le serveur, pas ta connexion

Depuis un PC (box, Wi-Fi), c'est le réseau qui lâche en premier : fin 2026, les requêtes
bloquaient vers 120 req/s alors que la VM était inoccupée à plus de 80 %. Pour connaître
la limite du **serveur**, lance le test sur la VM elle-même, directement contre l'API :

```sh
scp loadtest/run.mjs loadtest/report.mjs debian@weildweeks.cs-campus.fr:~/loadtest/
ssh debian@weildweeks.cs-campus.fr
cd ~/loadtest
docker run --rm --network host --user "$(id -u):$(id -g)" -v "$PWD:/t" -w /t \
  -e BASE_URL=http://127.0.0.1:3000 node:24-slim node run.mjs stress
```

Le générateur de charge tourne alors sur la même machine et lui prend du processeur :
le résultat est un minimum, la vraie limite est un peu plus haut.

## Résultats de référence (28/12/2026, VM 2 vCPU / 2 Go, `/api/health`)

| Depuis | Résultat |
|---|---|
| PC de dev (connexion maison) | 500 req/min : 100 % OK. Décroche à 120 req/s (réseau, pas serveur) |
| La VM elle-même | 2 560 req/s tenues, 0 erreur, 95 % sous 53 ms au dernier palier |

Sois raisonnable avec le serveur de prod : il est sur le réseau de ViaRézo. Le scénario
`stress` s'arrête tout seul dès que le serveur décroche.

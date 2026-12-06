# D01 Image, docker compose s aplikací, manifesty a runbook

**Zadání:** NFR-02, NFR-07, AK-23, AK-25, `docs/plan.md` (Nasazení)
**Závisí na:** B09, F05

## Rozsah

- `Dockerfile` multi-stage: build FE a BE, jeden runtime image (Node LTS), běží jako ne-root,
  při startu `prisma migrate deploy`.
- `docker compose --profile app`: celá aplikace v kontejneru proti lokálním službám, přihlášení přes
  Keycloak funguje na `http://portal.proto.localhost:3000` (issuer stejný pro prohlížeč i aplikaci).
- `deploy/k8s/`: Namespace, ConfigMap, `secret.example.yaml` jen s klíči, ServiceAccount
  s `automountServiceAccountToken: false` a bez RBAC, Deployment (1 replika, sondy na `/healthz`,
  zdroje, `emptyDir` pro `TMP_DIR` s limitem, `readOnlyRootFilesystem`), Service, HTTPRoute na Gateway
  `web` v `envoy-gateway-system` s hostname `*.<doména>` a timeoutem požadavku pro 1 GB upload.
  Doména se mění na jednom zdokumentovaném místě.
- `deploy/RUNBOOK.md`: sestavení, `docker save` a `ctr -n k8s.io images import` na workery, tag podle
  commitu; co musí existovat mimo cluster (DB a uživatel, bucket a klíč v Garage, realm `prototypy` z
  `deploy/keycloak/realm-prototypy.json` bez účtů, redirect URI a secret klienta,
  heslo aplikace Gmailu, Slack webhook); `kubectl create secret` ze souboru mimo repo; apply; ověření
  AK-25 (`kubectl auth can-i --list --as=system:serviceaccount:<ns>:<sa>`); smoke test. Upozornění
  na timeouty a velikost těla v NPM pro 1 GB upload.

## Mimo rozsah

Jakýkoli zásah do infrastruktury. Nic se neaplikuje, jen se připraví a ověří lokálně.

## Akceptační kritéria ticketu

1. `docker compose --profile app up` rozjede appku, přihlášení přes Keycloak a UC-01 projde v prohlížeči.
2. AK-23 v kontejneru: `test` přidaný do `RESERVED_SUBDOMAINS` a restart, subdoména odmítnuta S2.
3. Manifesty projdou `kubectl apply --dry-run=client` (kubectl v dockeru) a nemají tajemství.

## Doplněno z review B02a

Se `NODE_ENV=production` aplikace bere každé spojení jako HTTPS (cookie `__Host-`, https redirect_uri).
Compose profil `app` běží lokálně po HTTP, proto tam `NODE_ENV` nesmí být `production` (nebo musí jít
lokálně přes HTTPS). Doplnit test, že login cookie drží nejvýš 3 rozpracovaná přihlášení (mutace
limitu v B02a přežila). Harness: když selže založení bucketu, uklidit už založenou DB.

## Doplněno z review B04

Deployment `replicas: 1`: FaultService drží simulaci v paměti procesu a test dostupnosti jde v produkci
přes veřejnou adresu, takže při více replikách by NEDOSTUPNOST trefila jiný pod.
- Runbook: doporučit limit souběžných spojení na IP na Gateway nebo v NPM (review B04: 200 pomalých
  čtení vyřadí obsluhu prototypů i nasazení, z aplikace se to plně opravit nedá).
- Runbook: ověřit `db_engine` Garage na homelabu (LMDB omezuje klíč na 511 B, viz B07).
- ConfigMap: `SERVING_IDLE_TIMEOUT_MS` (B04a) a ostatní nové proměnné z `.env.example`.

## Odchylka od AK 3

`kubectl apply --dry-run=client` bez API serveru neprojde (kubectl i tak čte discovery). Lokální
apiserver je mimo pravidla projektu a schéma přes kubeconform se neověřovalo (stažení cizího image
nepovoleno). Ověřeno jen `kubectl kustomize`; `--dry-run=server` proti `k8s-unstable` spustí Jan
podle runbooku před prvním apply.

## Review

- Kolo 1: SCHVALENO. Doporučení řeší doladění D01a (po opravě B07, která mění main.ts a .env.example):
  kopírování manifestů na CP při aktualizaci (rsync, jedno místo pro úpravy), label
  `pod-security.kubernetes.io/warn`, šetrné ukončení na SIGTERM (`enableShutdownHooks`,
  `terminationGracePeriodSeconds`, runbook: nerestartovat během nasazení), `ephemeral-storage` a
  souběžná nahrání vs. `sizeLimit`, `io.cri-containerd.pinned` po importu, `ssh -i`, heslo uživatele
  v Keycloaku, postup při selhané migraci (P3009), image bez npm/corepack/yarn a cache vrstvy migrací,
  `**/.env*` v .dockerignore, `NO_COLOR=1`, náhrada za WEDOS plugin, ConfigMap `UPLOAD_REQUEST_TIMEOUT_MS`.

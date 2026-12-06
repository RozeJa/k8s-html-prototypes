# Runbook: Portál prototypů na `k8s-unstable`

Postup pro Jana. Nic z toho nespouštějí agenti, soubory v `deploy/` se jen připravují. Fakta
o homelabu jsou převzatá z repa `ski-net` (`docs/kubernetes.md`, `docs/services.md`), stav k 2026-12-06.
Co je jen předpoklad, je označené **ověřit**.

Cesta požadavku:

```
prohlížeč -> NPM (docker VM, .61, TLS Let's Encrypt) -> https://192.168.0.90:443 (Envoy, Gateway web)
  -> HTTPRoute portal (*.<doména>) -> Service portal -> pod portal :3000
```

Portál obsluhuje sám sebe na `portal.<doména>` a všechny prototypy na `<subdoména>.<doména>` podle
hlavičky Host. Stav nedrží: databáze je v Postgresu na `data` VM, soubory v Garage.

SSH všude jako `john` s klíčem desktopu `~/.ssh/local-net` (`ski-net`, `docs/network.md`).

**Jedno místo pro úpravy: `deploy/k8s/` v tomto repu.** Tag image, ConfigMap i doména se mění jen
tady, commitnou se a celý adresář se zkopíruje na control plane (kap. 3.1), vždy před `apply`.
Na control planu se nic needituje, další kopie by to přepsala a v gitu by změna chyběla.

## 0. Doména

Doména prototypů je na jediném místě: `PROTOTYPE_DOMAIN` v `deploy/k8s/configmap.yaml`
(navrženo `proto.rozekja.cz`). Hostname HTTPRoute (`*.<doména>`) z ní doplní `kustomization.yaml`.
Při změně domény je potřeba upravit i věci mimo cluster: proxy host a certifikát v NPM (kap. 2.6),
redirect URI v Keycloaku (kap. 2.3).

Níže se píše `proto.rozekja.cz`, při jiné doméně ji nahraď.

## 1. Sestavení a import image (desktop)

Registry není, image se nahraje přímo do containerd na workerech (`imagePullPolicy: Never`). Tag je
commit, nikdy `latest`: se stále stejným jménem image by se Deployment nezměnil a pod by nový image
nespustil.

```sh
cd ~/Documents/uni/omo/prototyp
git status --short                      # musí být čisto, jinak tag neodpovídá obsahu
TAG=$(git rev-parse --short HEAD)
docker build --provenance=false -t prototypy-portal:$TAG .
docker save prototypy-portal:$TAG | gzip > /tmp/portal-$TAG.tar.gz
for w in 192.168.0.225 192.168.0.226; do
  scp -i ~/.ssh/local-net /tmp/portal-$TAG.tar.gz john@$w:
done
```

`--provenance=false`: bez attestation manifestu je v archivu jen jedna platforma a `ctr` ho importuje
bez dohledávání chybějícího obsahu.

Na každém workeru (`ssh -i ~/.ssh/local-net john@192.168.0.225`, pak `.226`):

```sh
TAG=<tag>
IMG=docker.io/library/prototypy-portal:$TAG
gunzip -c portal-$TAG.tar.gz | sudo ctr -n k8s.io images import -
sudo ctr -n k8s.io images label $IMG io.cri-containerd.pinned=pinned
sudo crictl inspecti $IMG | grep '"pinned"'               # "pinned": true
rm portal-$TAG.tar.gz
```

**Proč pinned.** Když disk uzlu přeleze 85 %, kubelet maže nepoužívané image. Image portálu není
v žádném registry, takže by pod po přesunu nebo restartu na tom uzlu skončil `ErrImageNeverPull`.
Připnutý image kubelet nemaže. Mazat se proto musí ručně: disky uzlů mají 20 GB, nechat aktuální
a předchozí tag (návrat), starší `sudo ctr -n k8s.io images rm docker.io/library/prototypy-portal:<starý>`.

Tag do `deploy/k8s/kustomization.yaml` (desktop, v repu):

```sh
sed -i "s/newTag: .*/newTag: $TAG/" deploy/k8s/kustomization.yaml
git commit -m "deploy: portal $TAG" deploy/k8s/kustomization.yaml
```

Commit s tagem je až po commitu, ze kterého je image. Obsah image to nemění, `deploy/` do image nejde
(`.dockerignore`).

## 2. Co musí existovat mimo cluster

Hodnoty tajemství z této kapitoly se zapisují jen do souboru pro Secret (kap. 3), nikdy do repa.

### 2.1 Databáze a uživatel (VM `data`, 192.168.0.67)

```sh
ssh -i ~/.ssh/local-net john@192.168.0.67
cd ~/databases && docker compose exec postgres psql -U postgres
```

```sql
CREATE ROLE portal LOGIN;
\password portal
CREATE DATABASE portal OWNER portal;
```

Firewall `data` VM už pouští `5432` z rozsahu uzlů `192.168.0.224/27`. Tabulky založí aplikace sama
při startu (`prisma migrate deploy`), uživatel `portal` jako vlastník databáze na to práva má.

`DATABASE_URL=postgresql://portal:<heslo>@192.168.0.67:5432/portal`, heslo URL-enkódované
(`node -p 'encodeURIComponent(process.argv[1])' '<heslo>'`).

### 2.2 Bucket a klíč v Garage (VM `docker`, 192.168.0.61)

```sh
ssh -i ~/.ssh/local-net john@192.168.0.61
docker exec garage /garage bucket create prototypy
docker exec garage /garage key create portal
docker exec garage /garage bucket allow --read --write --owner prototypy --key portal
docker exec garage /garage key info portal --show-secret    # S3_ACCESS_KEY_ID a S3_SECRET_ACCESS_KEY
```

Syntaxe je podle Garage v2, **ověřit** proti `docker exec garage /garage bucket --help`.

**Ověřit `db_engine`:** `grep db_engine ~/garage/garage.toml`. Kopie v `ski-net` říká `sqlite`.
Kdyby tam bylo `lmdb` nebo nic (výchozí je LMDB): LMDB omezuje klíč objektu na 511 B. Portál proto
pouští klíče jen do 400 B včetně prefixu `<id>/v<n>/` (B07), delší cesty odmítne kontrola archivu.
Fungovat to tedy bude, ale LMDB se podle dokumentace Garage může poškodit při nečistém vypnutí.

Portál jde na Garage přes `https://s3.rozekja.cz` (NPM, access list `jen-doma`). Pod odchází přes
uzel a router ho na hairpinu přepíše na veřejnou adresu, kterou `jen-doma` pouští. **Ověřit** to
smoke testem (kap. 5), jinak uložení verze skončí chybou spojení.

Proxy host `s3.rozekja.cz` musí pustit i velké soubory prototypu, portál nahrává každý soubor
archivu zvlášť (jeden může mít až 1 GB). Do Advanced přidat totéž co u portálu v kap. 2.6
(`client_max_body_size`, `proxy_request_buffering off`, timeouty).

### 2.3 Keycloak a realm `prototypy`

**TODO:** Keycloak v homelabu zatím neběží (`ski-net`, `notes/discussions/target-architecture.md`).
Až poběží, jeho veřejná adresa jde do `OIDC_ISSUER` v `configmap.yaml`. Musí být stejná pro
prohlížeč i pro pod (pod ji volá přes veřejné DNS a NPM).

1. Administrace -> Create realm -> Resource file: `deploy/keycloak/realm-prototypy.json`.
   Realm nemá účty ani tajemství, lokální testovací účty do produkce nejdou.
2. Clients -> `portal` -> Settings:
   - Valid redirect URIs: `https://portal.proto.rozekja.cz/auth/callback`
   - Valid post logout redirect URIs: `https://portal.proto.rozekja.cz/*`
   - Web origins: `https://portal.proto.rozekja.cz`
3. Clients -> `portal` -> Credentials -> Regenerate. Hodnota je `OIDC_CLIENT_SECRET`.
4. Users -> Add user, pro každého člena týmu: Username, Email, First name, Last name a **Email
   verified** zapnout. Realm nemá SMTP, ověřovací e-mail by Keycloak neposlal; na adresu chodí
   notifikace portálu o neúspěchu nasazení, takže musí být správná. Pak Credentials -> Set password,
   **Temporary** zapnuté: uživatel si heslo změní při prvním přihlášení. Dočasné heslo předat mimo
   e-mail (osobně, Vaultwarden Send).

### 2.4 Gmail

Účet Gmail se zapnutým dvoufázovým ověřením -> Zabezpečení -> Hesla aplikací -> nové heslo.
Adresa účtu jde do `SMTP_USER` a `SMTP_FROM` v `configmap.yaml` (Gmail jinou adresu odesílatele
přepíše), heslo aplikace do `SMTP_PASSWORD`.

### 2.5 Slack

Slack app s Incoming Webhook do kanálu týmu. URL je `SLACK_WEBHOOK_URL`, je to tajemství.

### 2.6 NPM: proxy host pro portál a prototypy

DNS: wildcard `*` u WEDOS pokrývá i `*.proto.rozekja.cz`, pokud neexistuje záznam
`proto.rozekja.cz` (**ověřit** `dig +short demo.proto.rozekja.cz`).

`https://proxy.rozekja.cz` -> Proxy Hosts -> Add:

- Domain Names: `*.proto.rozekja.cz`
- Scheme `https`, Forward `192.168.0.90`, port `443` (NPM zachová Host, certifikát Gateway neověřuje)
- Access List: žádný. Prototypy jsou veřejné bez přihlášení (FR-09), portál chrání přihlášení.
- SSL: wildcard certifikát `*.proto.rozekja.cz`. Force SSL zapnout, HTTP/2 vypnout jako u ostatních
  hostů.

**Certifikát.** Wildcard vydá Let's Encrypt jen přes DNS challenge (TXT `_acme-challenge.proto`),
HTTP challenge ho neumí. Pokud NPM 2.17.1 v nabídce DNS providerů WEDOS nemá nebo s WAPI nefunguje
(WAPI chce povolenou IP klienta), jsou dvě cesty:

1. **Ruční certifikát (doporučeno pro dobu předmětu).** Na desktopu
   `certbot certonly --manual --preferred-challenges dns -d '*.proto.rozekja.cz' --config-dir ... --work-dir ... --logs-dir ...`
   (adresáře mimo repo), TXT záznam, který certbot vypíše, vložit ručně v administraci WEDOS, počkat
   na `dig +short TXT _acme-challenge.proto.rozekja.cz`, dokončit. V NPM SSL Certificates -> Add ->
   Custom: `fullchain.pem` a `privkey.pem`, pak ho vybrat u proxy hostu. Platí 90 dní a sám se
   neobnoví, termín do kalendáře; obnova je tentýž postup. Klíč po nahrání z desktopu smazat.
2. **Delegovat `proto.rozekja.cz` k providerovi, kterého NPM umí** (např. Cloudflare nebo deSEC):
   u WEDOS NS záznamy `proto` na jeho servery, u něj wildcard `*.proto` A na veřejnou adresu bytu
   a API token pro NPM. Obnova pak běží sama, ale přibývá účet a zóna mimo WEDOS.

Samostatný certifikát přes HTTP challenge pro každou subdoménu nejde: prototyp vzniká samoobslužně
v portálu (UC-01) a NPM by o nové subdoméně nevěděl.

**Nahrání 1 GB a timeouty.** Nasazení je jeden synchronní požadavek: nahrání archivu, rozbalení do S3
a test dostupnosti. Během zpracování po nahrání neteče žádná data. Výchozí `proxy_read_timeout` nginx
je 60 s, větší archiv by skončil 504, i když se nasazení dokončí. Celý řetěz má proto stejnou
hodinu: NPM níže, HTTPRoute (`timeouts.request: 1h`, kap. 2.7) a aplikace
(`UPLOAD_REQUEST_TIMEOUT_MS=3600000` v `configmap.yaml`, jinak by Node požadavek ukončil po 300 s).
Do Advanced proxy hostu:

```nginx
client_max_body_size 1100m;
proxy_request_buffering off;
proxy_send_timeout 3600s;
proxy_read_timeout 3600s;
limit_conn perip 50;
```

`1100m` je 1 GiB archivu plus multipart a popis. `proxy_request_buffering off` posílá nahrávání
rovnou dál, jinak by ho NPM nejdřív celé zapsal na disk docker VM. `proxy_send_timeout` a
`proxy_read_timeout` hlídají pauzu mezi dvěma zápisy nebo čteními, ne celý požadavek; hodina tedy
pokryje i nejdelší zpracování po nahrání, kdy portál nic neposílá. `client_body_timeout` (60 s mezi
dvěma čteními od prohlížeče) zůstává výchozí, při běžícím nahrávání data tečou.

**Limit spojení na IP** (review B04). Návštěvník, který otevře stovky pomalých spojení na prototypy,
vyčerpá S3 spojení portálu a zastaví obsluhu prototypů i nasazení. Aplikace to plně nevyřeší
(`SERVING_IDLE_TIMEOUT_MS` odpojí jen spojení, která nic nečtou). Zónu pro `limit_conn` výše založit
v `~/nginx-proxi/data/nginx/custom/http_top.conf` na docker VM (NPM ho vkládá do bloku `http`):

```nginx
limit_conn_zone $binary_remote_addr zone=perip:10m;
```

a `docker restart npm`. Limit nesmí být malý: všichni z bytu (hairpin) a test dostupnosti z podu
přicházejí z jedné veřejné adresy. Na Envoy Gateway (ClientTrafficPolicy) je jen limit spojení
celkem, ne na IP, proto NPM.

### 2.7 Envoy Gateway

- Timeout požadavku: `timeouts.request: 1h` je v `httproute.yaml` (aplikace, ne Gateway). Envoy má
  výchozí route timeout 15 s a bez explicitní hodnoty v route by ho Envoy Gateway podle všeho nechal
  (**ověřit**), nasazení většího archivu by pak nikdy nedoběhlo. `timeouts.backendRequest` není
  nastavené, platí tedy stejná hodina.
- Velikost těla: Envoy při proxování tělo nebufferuje a limit velikosti nemá (**ověřit**
  na 1 GB uploadu v kap. 5).
- Stream idle timeout: Envoy má výchozí 5 min bez dat na streamu. Po nahrání velkého archivu portál
  rozbaluje do S3 a testuje dostupnost a do odpovědi nic neposílá, to může trvat déle. Kdyby
  nasazení velkého archivu končilo po 5 min chybou 504 nebo 408, je potřeba ClientTrafficPolicy
  na Gateway `web` s idle timeoutem streamu aspoň 1 h (`timeout.http`, **ověřit** název pole
  v dokumentaci Envoy Gateway v1.10). To je změna Gateway (repo `ski-net`), ne aplikace.

## 3. Manifesty a Secret (control plane)

### 3.1 Kopie manifestů

Z desktopu, z kořene repa, **při každé změně** v `deploy/k8s/` (nový tag, ConfigMap) před `apply`:

```sh
rsync -av --delete -e 'ssh -i ~/.ssh/local-net' deploy/k8s/ john@192.168.0.224:portal-k8s/
```

`--delete` smaže i soubory, které z repa zmizely. Kdyby na control planu `rsync` nebyl
(**ověřit** `ssh -i ~/.ssh/local-net john@192.168.0.224 which rsync`):
`ssh -i ~/.ssh/local-net john@192.168.0.224 rm -rf portal-k8s && scp -r -i ~/.ssh/local-net deploy/k8s john@192.168.0.224:portal-k8s`.

### 3.2 Secret

Na `k8s-unstable-cp` (`ssh -i ~/.ssh/local-net john@192.168.0.224`):

```sh
cd ~/portal-k8s
kubectl apply -f namespace.yaml
umask 077 && nano ~/portal-secret.env
```

Obsah podle klíčů v `secret.example.yaml`, jeden `KLÍČ=hodnota` na řádek, **bez uvozovek**
(`--from-env-file` je bere doslova):

```
DATABASE_URL=postgresql://portal:...@192.168.0.67:5432/portal
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
OIDC_CLIENT_SECRET=...
SESSION_SECRET=<openssl rand -hex 32>
SMTP_PASSWORD=...
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...
```

```sh
kubectl create secret generic portal -n prototypy --from-env-file=$HOME/portal-secret.env
rm ~/portal-secret.env     # hodnoty patří do Vaultwardenu, ne na disk control plane
```

Změna později: `kubectl create secret generic portal -n prototypy --from-env-file=... --dry-run=client -o yaml | kubectl apply -f -`
a `kubectl rollout restart deployment/portal -n prototypy` (jen když nikdo nenasazuje, kap. 4).

`secret.example.yaml` nikdy neaplikovat, prázdné hodnoty by přepsaly skutečný Secret. Proto není
v `kustomization.yaml`.

## 4. Nasazení

**Nikdy během nasazení prototypu.** Každý `apply` s novým tagem nebo ConfigMap a každý `rollout
restart` ukončí běžící pod. Ten dostane SIGTERM, nové a na zámek čekající změny odmítne (`503`
„Změnu teď nelze provést, zkuste to znovu.“), rozběhnuté změny dokončí a pak skončí, ale nejvýš
za 120 s (`terminationGracePeriodSeconds`), pak ho kubelet zabije. Nahrání
a zpracování velkého archivu trvá déle a skončilo by uprostřed, bez úklidu (SVC-06). Proto předem
v kanálu týmu ohlásit, že se portál aktualizuje, a počkat, až nikdo nenasazuje.

Předem: image naimportovaný (kap. 1), tag commitnutý a manifesty zkopírované (kap. 3.1). Když nový
tag přináší migraci (`git diff --stat <starý>..<nový> -- backend/prisma/migrations`), nejdřív
záloha databáze (kap. 4.1). Na control planu:

```sh
cd ~/portal-k8s
grep newTag kustomization.yaml                # nový tag
kubectl diff -k .
kubectl apply -k .
kubectl rollout status deployment/portal -n prototypy
kubectl get pods,svc,httproute -n prototypy
kubectl get httproute portal -n prototypy -o jsonpath='{range .status.parents[*].conditions[*]}{.type}={.status} {end}{"\n"}'
```

Route musí mít `Accepted=True ResolvedRefs=True`. Namespace má Pod Security `restricted` (enforce,
warn i audit), pod ji splňuje (ne-root, read-only root FS, bez capabilities). Díky `warn` se porušení
ukáže už při `apply` Deploymentu jako `Warning: would violate PodSecurity`, jinak by ho bylo vidět jen
v událostech ReplicaSetu; varování znamená chybu v manifestu.

Proč takhle:

- **`replicas: 1`.** Simulace nedostupnosti (`DEMO_FAULTS`, AK-12) žije v paměti jednoho procesu
  a test dostupnosti jde přes veřejnou adresu. S více pody by test mohl trefit jiný pod, než který
  simulaci drží. Při rolloutu běží krátce dva pody, to nevadí.
- **`NODE_ENV=production` a HTTPS.** TLS končí v NPM a Envoy, do podu jde HTTP. S `production`
  portál bere každé spojení jako HTTPS: cookie `__Host-portal_session` se `Secure` a `redirect_uri`
  `https://...`. Envoy navíc posílá `X-Forwarded-Proto: https`. Portál proto musí jít jen přes
  `https://`; přes holé `http://` (např. přímo na `.90:80`) se přihlášení zacyklí, protože prohlížeč
  `Secure` cookie po HTTP nepošle. `AUTH_DEV_LOGIN=true` spolu s `production` aplikace odmítne.
- **Migrace** běží při startu kontejneru (`prisma migrate deploy`), proto má Deployment startupProbe
  s rezervou 2 min. Starý pod běží, dokud nový není ready, takže selhaná migrace provoz nezastaví
  (kap. 4.2).
- **`/tmp`** je `emptyDir` s limitem 3 GiB (`TMP_DIR`), root FS je jen ke čtení. Nahraný archiv tam
  leží po dobu požadavku, každý nejvýš 1 GiB a 1 B. Přes limit kubelet pod vystěhuje okamžitě i se
  všemi rozběhnutými požadavky, 3 GiB stačí na dvě souběžná nahrání v plné velikosti. Pod si
  `ephemeral-storage` 3 GiB i rezervuje, takže ho plánovač nedá na uzel bez místa a při nedostatku
  disku uzlu kubelet vystěhuje nejdřív jiné pody.
- **Ukončení.** `preStop` 5 s nechá pod obsluhovat, než ho Envoy vyřadí z endpointů, pak SIGTERM
  a nejvýš 120 s na dokončení rozběhnutých změn (viz začátek kapitoly).

Aktualizace: kap. 1 s novým tagem, kap. 3.1, pak kap. 4. Návrat: `newTag` na předchozí tag v repu,
commit, kap. 3.1 a `kubectl apply -k .` Migrace se nevracejí; starší kód nad novějším schématem
funguje jen u přidávajících migrací, jinak obnova ze zálohy (kap. 4.1).

Logy: `kubectl logs -n prototypy deploy/portal -f`.

### 4.1 Záloha databáze

```sh
ssh -i ~/.ssh/local-net john@192.168.0.67
cd ~/databases && docker compose exec -T postgres pg_dump -U postgres -Fc portal > ~/portal-$(date +%F-%H%M).dump
```

Obnova (portál zastavený, `kubectl scale deployment/portal -n prototypy --replicas=0`):
`docker compose exec -T postgres pg_restore -U postgres -d portal --clean --if-exists < ~/portal-<čas>.dump`,
pak `kubectl apply -k .` vrátí `replicas: 1`. Soubory v Garage se nevracejí; verze, které vznikly po záloze, v nich zůstanou bez záznamu.

### 4.2 Selhaná migrace (P3009)

Příznak: nový pod je v `CrashLoopBackOff`, starý dál obsluhuje (`kubectl rollout status` nedoběhne).
`kubectl logs -n prototypy <nový pod> --previous` ukáže při prvním pokusu chybu SQL, při dalších:

```
Error: P3009
migrate found failed migrations in the target database, new migrations will not be applied.
The `<migrace>` migration started at ... failed
```

Prisma migraci **nevrací**: co z ní proběhlo před chybou, v databázi zůstane (ověřeno lokálně:
tabulka z prvního příkazu migrace zůstala po chybě druhého). Do vyřešení se nespustí žádný pod
s tímto ani novějším image.

1. Zastavit pokusy: v repu `newTag` zpět na předchozí tag, commit, kap. 3.1, `kubectl apply -k .`
   Předchozí verze běží dál (pokud ji částečná migrace nerozbila; jinak obnova ze zálohy, kap. 4.1).
2. Pomocný pod s novým image, bez aplikace, se stejným Secretem:

   ```sh
   TAG=<nový tag>
   kubectl apply -f - <<EOF
   apiVersion: v1
   kind: Pod
   metadata:
     name: portal-prisma
     namespace: prototypy
   spec:
     serviceAccountName: portal
     automountServiceAccountToken: false
     restartPolicy: Never
     securityContext:
       runAsNonRoot: true
       seccompProfile:
         type: RuntimeDefault
     containers:
       - name: prisma
         image: prototypy-portal:$TAG
         imagePullPolicy: Never
         command: [sleep, '3600']
         envFrom:
           - secretRef:
               name: portal
         securityContext:
           allowPrivilegeEscalation: false
           readOnlyRootFilesystem: true
           capabilities:
             drop: [ALL]
   EOF
   kubectl wait -n prototypy pod/portal-prisma --for=condition=Ready
   alias prisma='kubectl exec -n prototypy portal-prisma -- node ../node_modules/prisma/build/index.js'
   prisma migrate status
   ```

3. Podle `migration.sql` té migrace (`backend/prisma/migrations/<migrace>/`) a `\d` v `psql`
   (kap. 2.1, `\c portal`) zjistit, které příkazy proběhly. Pak jedno z:
   - **vrátit** ručně to, co proběhlo, opravit migraci v repu (nový commit a image) a
     `prisma migrate resolve --rolled-back <migrace>`; další start ji použije znovu,
   - **dokončit** ručně zbytek migrace a `prisma migrate resolve --applied <migrace>`.
4. `prisma migrate status` musí hlásit `Database schema is up to date!` (nebo jen čekající migrace
   nového image). Pak `kubectl delete pod portal-prisma -n prototypy --now` a znovu kap. 4 s opraveným
   tagem.

Postup `resolve --rolled-back` po selhání a nové nasazení je lokálně ověřený s tímto image
(`--read-only`, bez capabilities).

## 5. Ověření

### AK-25: servisní účet bez práv (NFR-02)

```sh
kubectl auth can-i --list --as=system:serviceaccount:prototypy:portal -n prototypy
kubectl auth can-i get secrets --as=system:serviceaccount:prototypy:portal -n prototypy       # no
kubectl auth can-i create deployments --as=system:serviceaccount:prototypy:portal -n prototypy  # no
kubectl get rolebindings,clusterrolebindings -A -o wide | grep 'prototypy:portal'              # nic
kubectl exec -n prototypy deploy/portal -- ls /var/run/secrets/kubernetes.io/serviceaccount  # No such file
```

`--list` ukáže jen to, co má každý přihlášený subjekt (`selfsubjectreviews`, `selfsubjectaccessreviews`,
`selfsubjectrulesreviews` a nonResourceURLs jako `/api`, `/version`), žádný zdroj typu pods, secrets,
deployments ani httproutes. Pod navíc token vůbec nemá. Potom AK-02 níže.

### Smoke test

1. `curl -s https://portal.proto.rozekja.cz/healthz` vrátí `{"status":"ok"}`.
2. `https://portal.proto.rozekja.cz` v prohlížeči přesměruje na Keycloak, po přihlášení je seznam
   prototypů. V DevTools je cookie `__Host-portal_session` se `Secure`.
3. AK-02: nový prototyp `demo-klient` s archivem s `index.html` v kořeni. Výsledek „Nasazeno“, všechny
   kroky ok, `https://demo-klient.proto.rozekja.cz/` vrací nahraný soubor a do Slacku přišla zpráva
   (e-mail chodí jen při neúspěchu). Tím je ověřená i cesta pod -> NPM -> Garage a test dostupnosti
   přes veřejnou adresu.
4. AK-19: `curl -s -o /dev/null -w '%{http_code}\n' https://a.demo-klient.proto.rozekja.cz/` vrátí 404.
5. Velký upload: archiv kolem 900 MB (např. `index.html` a `head -c 900M /dev/urandom > video.mp4`)
   jako nová verze. Musí skončit „Nasazeno“, ne 413 (NPM), 504 (timeouty) ani vystěhováním podu.
6. Smazat `demo-klient` (AK-15).

### AK-23: změna rezervovaných jmen bez změny kódu

V repu do `RESERVED_SUBDOMAINS` v `deploy/k8s/configmap.yaml` přidat `test` a commitnout, kap. 3.1.
Na control planu (nikdo nenasazuje, kap. 4):

```sh
cd ~/portal-k8s
grep RESERVED_SUBDOMAINS configmap.yaml       # ... mail test
kubectl apply -k .
kubectl rollout restart deployment/portal -n prototypy
kubectl rollout status deployment/portal -n prototypy
```

Restart je nutný, proměnné z ConfigMap pod čte jen při startu.

Nový prototyp se subdoménou `test` portál odmítne chybou S2 „Subdoména test je rezervovaná.“.
Image (tag) se nezměnil.

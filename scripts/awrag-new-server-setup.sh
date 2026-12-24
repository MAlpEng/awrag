#!/usr/bin/env bash
#
# awrag-new-server-setup.sh — Setup für den NEUEN UpCloud-Server (FI-HEL1, 2 CPU / 8 GB / 40 GB)
#
# Migriert das KOMPLETTE Portfolio vom Alt-Server (85.9.221.202):
#   awrag.io, laiers.ai, app.laiers.ai, qal3a.app, 1grain.tech, flow.1grain.tech,
#   n8n.1grain.tech, onegrain.tech, demo-1grain.de, demo-energieberater, nuvaya-technologies.de
#   + PM2 (awrag, laiers-landing-page) + systemd-Services + n8n (Docker) + Let's Encrypt
#
# Ablauf:
#   1) sudo bash awrag-new-server-setup.sh stage1            <- System bootstrap
#   2) Transfer vom Alt-Server (Kommandos werden von stage1 ausgegeben)
#   3) sudo bash awrag-new-server-setup.sh stage2 <bundle>   <- Services wiederherstellen
#      <bundle> = kopierter Ordner awrag-migration-<ts>/ vom Alt-Server (enthält files/)
#
# Behebt beim Aufsetzen automatisch die Alt-Server-Probleme:
#   - PM2 startet beim Boot (pm2 startup + save)  [alt: fehlte]
#   - UFW aktiv (nur 22/80/443)                   [alt: inactive, Port 8081 öffentlich]
#   - 2 GB Swap                                   [alt: keiner]
#
set -euo pipefail
export LC_ALL=C
export DEBIAN_FRONTEND=noninteractive

NODE_VERSION="20.20.2"   # exakt wie auf Alt-Server (pm2 env: node_version 20.20.2)
DEPLOY_USER="deploy-ragbox"
EMBED_USER="awrag-embed"

if [[ $EUID -ne 0 ]]; then echo "❌ Als root ausführen (sudo)"; exit 1; fi

step() { echo ""; echo "━━━ $* ━━━"; }

# ═════════════════════════════════════════════════════════════════════════════
# STAGE 1 — SYSTEM BOOTSTRAP
# ═════════════════════════════════════════════════════════════════════════════
stage1() {

step "1.1 Basis-Pakete"
apt-get update -y
apt-get install -y git nginx curl ufw build-essential rsync jq \
  python3 python3-venv python3-pip \
  docker.io docker-compose-v2 \
  certbot python3-certbot-nginx

step "1.2 Swap 2GB (alt: keiner)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "vm.swappiness=10" > /etc/sysctl.d/99-swap.conf && sysctl -p /etc/sysctl.d/99-swap.conf
fi

step "1.3 Firewall (alt: inactive — 8081 war öffentlich!)"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable   # --force beantwortet die SSH-Warnung selbst (kein yes-Pipe — SIGPIPE-trap unter pipefail!)
ufw status verbose

step "1.4 Zeitzone UTC (wie Alt-Server)"
timedatectl set-timezone Etc/UTC

step "1.5 System-Node 20 (für systemd-Units: /usr/bin/node — gpu-controller, ausweis-api)"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs
node -v

step "1.6 User anlegen (deploy-ragbox mit sudo, awrag-embed ohne Login)"
if ! id "$DEPLOY_USER" &>/dev/null; then
  useradd -m -s /bin/bash "$DEPLOY_USER"
  usermod -aG sudo "$DEPLOY_USER"
  echo "$DEPLOY_USER ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/"$DEPLOY_USER"
  chmod 440 /etc/sudoers.d/"$DEPLOY_USER"
fi
if ! id "$EMBED_USER" &>/dev/null; then
  useradd -m -s /usr/sbin/nologin "$EMBED_USER"
fi
usermod -aG docker "$DEPLOY_USER"

step "1.7 nvm + Node $NODE_VERSION + PM2 (für deploy-ragbox / pm2-User)"
# Installation via sudo -u (funktioniert) — Daemon-Check danach via su - (sudo -u gibt EACCES!)
sudo -u "$DEPLOY_USER" bash -c "
  set -e
  export NVM_DIR=\$HOME/.nvm
  if [ ! -s \"\$NVM_DIR/nvm.sh\" ]; then
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
  fi
  . \"\$NVM_DIR/nvm.sh\"
  nvm install $NODE_VERSION
  nvm alias default $NODE_VERSION
  npm i -g pm2@6.0.14   # exakt die Alt-Server-Version (dump.pm2-Kompatibilität)
  pm2 --version
"

# nvm auch für nicht-interaktive Login-Shells (su - -c, cron) — .bashrc hat einen
# nicht-interaktiv-Guard und lädt dort nicht
if ! grep -q "NVM_DIR" /home/"$DEPLOY_USER"/.profile; then
  cat >> /home/"$DEPLOY_USER"/.profile <<'EOF'
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
EOF
fi

# Daemon-Verifikation in sauberer Login-Shell (.profile lädt nvm jetzt in su -)
su - "$DEPLOY_USER" -c 'pm2 ping >/dev/null 2>&1 && echo "PM2-Daemon OK" || echo "⚠️ PM2-Daemon-Spawn fehlgeschlagen in Login-Shell!"'

step "1.8 Fertig — TRANSFER-SETUP (PULL vom NEUEN Server):"
cat <<'TRANSFER'

# ═════════════════════════════════════════════════════════════════════════
# Empfohlener Flow: PULL — rsync läuft auf DIESEM (neuen) Server
# Geschätzter Transfer: ~1,5-2 GB (ohne node_modules, venvs, caches, logs)
# ═════════════════════════════════════════════════════════════════════════

# 1) Server-Keypair erzeugen (MIT Guard — nie ohne test -f ausführen!):
test -f /root/.ssh/id_ed25519.pub || ssh-keygen -t ed25519 -N '' -f /root/.ssh/id_ed25519

# 2) Pub-Key zum ALT-Server bringen (vom MAC aus, mit dortigem Key):
#    ssh ubuntu-<neuer-server> 'cat /root/.ssh/id_ed25519.pub' | ssh ragbox-serve-2 'cat >> /root/.ssh/authorized_keys'

# 3) Verbindung testen (auf DIESEM Server):
#    ssh -o StrictHostKeyChecking=accept-new root@ALT hostname

# 4) Die 4 Pulls (ALT-IP = 85.9.221.202):
rsync -avz --exclude 'node_modules' --exclude '.cache' root@85.9.221.202:/var/www/ /var/www/
rsync -avz --exclude 'venv' --exclude '.cache' root@85.9.221.202:/opt/embedding-service/ /opt/embedding-service/
rsync -avz root@85.9.221.202:/var/n8n/ /var/n8n/
rsync -avz root@85.9.221.202:/etc/letsencrypt/ /etc/letsencrypt/

# PM2-Dump, SSH-Keys und nginx/systemd-Configs kommen aus dem Bundle (stage2)

TRANSFER
}

# ═════════════════════════════════════════════════════════════════════════════
# STAGE 2 — SERVICES WIEDERHERSTELLEN (nach Transfer)
# ═════════════════════════════════════════════════════════════════════════════
stage2() {
  local BUNDLE="${1:-}"
  if [[ -z "$BUNDLE" || ! -d "$BUNDLE/files" ]]; then
    echo "Usage: sudo bash $0 stage2 <pfad/zu/awrag-migration-<ts>>"
    exit 1
  fi
  local F="$BUNDLE/files"

step "2.1 Ownership korrigieren"
chown -R "$DEPLOY_USER:$DEPLOY_USER" /var/www/
chown -R "$EMBED_USER:$EMBED_USER" /opt/embedding-service/
chown -R 1000:1000 /var/n8n/                       # Docker-Container-User (node) = uid 1000

step "2.2 SSH-Keys übernehmen"
if [[ -f "$F/home/$DEPLOY_USER/.ssh/authorized_keys" ]]; then
  mkdir -p /home/"$DEPLOY_USER"/.ssh
  cp "$F/home/$DEPLOY_USER/.ssh/authorized_keys" /home/"$DEPLOY_USER"/.ssh/
  chmod 700 /home/"$DEPLOY_USER"/.ssh && chmod 600 /home/"$DEPLOY_USER"/.ssh/authorized_keys
  chown -R "$DEPLOY_USER:$DEPLOY_USER" /home/"$DEPLOY_USER"/.ssh
fi

step "2.3 nginx-Config (alle 11 Sites)"
cp "$F/etc/nginx/nginx.conf" /etc/nginx/nginx.conf
cp "$F/etc/nginx/sites-available/"* /etc/nginx/sites-available/
mkdir -p /etc/nginx/sites-enabled
for site in 1grain.tech app.laiers.ai awrag.io demo-1grain.de flow.1grain.tech \
            laiers.ai n8n.1grain.tech nuvaya-technologies.de qal3a.app; do
  ln -sf "/etc/nginx/sites-available/$site" "/etc/nginx/sites-enabled/$site"
done
nginx -t

step "2.4 systemd-Units (8 Custom-Units, docling übersprungen — alt & disabled)"
for unit in ragbox-gpu-controller ragbox-worker-cpu ragbox-worker-gpu \
            embedding-service pdf-converter ausweis-api onegrain-contact-api; do
  [[ -f "$F/etc/systemd/system/$unit.service" ]] && cp "$F/etc/systemd/system/$unit.service" /etc/systemd/system/
done
systemctl daemon-reload

step "2.5 Node-Dependencies je Projekt (npm ci)"
# awrag.io: --omit=dev exakt wie der GitHub-Actions-Deploy (tsx ist Production-Dep ✓)
sudo -u "$DEPLOY_USER" bash -c "cd /var/www/awrag.io && npm ci --omit=dev --prefer-offline --no-audit" || \
  echo "⚠️ npm ci fehlgeschlagen für awrag.io — manuell prüfen!"
# ALLE anderen Projekte: FULL deps (tsx der Workers/onegrain-contact-api könnte devDep sein;
# find fängt auch nested package.json, z.B. demo-energieberater/anfrage-ausweis/server)
for pkgjson in $(find /var/www -maxdepth 4 -name package.json -not -path '*node_modules*' -not -path '/var/www/awrag.io/*' 2>/dev/null); do
  projdir="$(dirname "$pkgjson")"
  sudo -u "$DEPLOY_USER" bash -c "cd '$projdir' && npm ci --prefer-offline --no-audit" || \
    echo "⚠️ npm ci fehlgeschlagen für $projdir — manuell prüfen!"
done

step "2.6 Python-Sidecars: venvs NEU bauen"
# Embedding-Service (/opt/embedding-service, Port 8000)
sudo -u "$EMBED_USER" bash -c "cd /opt/embedding-service && python3 -m venv venv && venv/bin/pip install -q -r requirements.txt" || \
  echo "⚠️ embedding-service venv fehlgeschlagen — manuell prüfen!"
# PDF-Converter (/var/www/awrag.io/services/pdf_converter, Port 8001)
sudo -u "$DEPLOY_USER" bash -c "cd /var/www/awrag.io/services/pdf_converter && python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt" || \
  echo "⚠️ pdf-converter venv fehlgeschlagen — manuell prüfen!"

step "2.7 systemd-Services aktivieren"
systemctl enable --now embedding-service pdf-converter ragbox-worker-cpu \
  ragbox-gpu-controller ausweis-api onegrain-contact-api
# ragbox-worker-gpu ist 'static' — wird vom gpu-controller getriggert, nicht enable

step "2.8 PM2 wiederherstellen (Boot-Fix: startup + save!)"
mkdir -p /home/"$DEPLOY_USER"/.pm2
cp "$F/home/$DEPLOY_USER/.pm2/dump.pm2" /home/"$DEPLOY_USER"/.pm2/
chown -R "$DEPLOY_USER:$DEPLOY_USER" /home/"$DEPLOY_USER"/.pm2
su - "$DEPLOY_USER" -c 'export NVM_DIR=$HOME/.nvm; . "$NVM_DIR/nvm.sh"; pm2 resurrect && pm2 list'

# pm2 startup systemd-Unit DETERMINISTISCH schreiben
# (pm2 startup-Output-Parsing via grep ist fragil — Unit-Format ist fix bekannt)
NVM_BIN="/home/$DEPLOY_USER/.nvm/versions/node/$NODE_VERSION/bin"
cat > /etc/systemd/system/pm2-"$DEPLOY_USER".service <<EOF
[Unit]
Description=PM2 process manager (awrag.io Migration Boot-Fix)
After=network.target

[Service]
Type=forking
User=$DEPLOY_USER
LimitNOFILE=infinity
LimitNPROC=infinity
LimitCORE=infinity
Environment=PATH=$NVM_BIN:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Environment=PM2_HOME=/home/$DEPLOY_USER/.pm2
ExecStart=$NVM_BIN/pm2 resurrect
ExecReload=$NVM_BIN/pm2 reload all
ExecStop=$NVM_BIN/pm2 kill

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable pm2-"$DEPLOY_USER"

# pm2 save — der Boot-Fix: damit dump.pm2 beim Boot immer aktuell ist
su - "$DEPLOY_USER" -c 'export NVM_DIR=$HOME/.nvm; . "$NVM_DIR/nvm.sh"; pm2 save'

# Boot-Spawn-Test: Daemon killen, dann per systemd-Unit neu spawnen (beweist Reboot-Fähigkeit)
# WICHTIG: kein 'su - pm2 list' als Check — das würde den Daemon selbst nachspawnen und maskieren.
su - "$DEPLOY_USER" -c 'export NVM_DIR=$HOME/.nvm; . "$NVM_DIR/nvm.sh"; pm2 kill' 2>/dev/null || true
rm -f /home/"$DEPLOY_USER"/.pm2/rpc.sock /home/"$DEPLOY_USER"/.pm2/pub.sock /home/"$DEPLOY_USER"/.pm2/pm2.pid
systemctl restart pm2-"$DEPLOY_USER" && sleep 3
if [[ -S /home/"$DEPLOY_USER"/.pm2/rpc.sock ]]; then
  echo "✅ PM2-Boot-Spawn via systemd OK (Reboot-sicher)"
else
  echo "⚠️ PM2-Spawn via systemd fehlgeschlagen — prüfen: journalctl -u pm2-$DEPLOY_USER -n 30"
fi

step "2.9 nginx scharf schalten"
nginx -t && systemctl enable nginx && systemctl reload nginx

step "2.10 n8n (Docker) — gleicher Container wie auf Alt-Server"
docker pull docker.n8n.io/n8nio/n8n:latest
docker rm -f n8n 2>/dev/null || true
docker run -d --name n8n \
  --restart unless-stopped \
  -p 127.0.0.1:5678:5678 \
  -v /var/n8n/data:/home/node/.n8n \
  -e GENERIC_TIMEZONE=Europe/Berlin \
  -e TZ=Europe/Berlin \
  -e NODE_ENV=production \
  -e N8N_HOST=n8n.1grain.tech \
  -e N8N_PROTOCOL=https \
  -e N8N_PORT=5678 \
  -e N8N_PROXY_HOPS=1 \
  -e N8N_WEBHOOK_URL=https://n8n.1grain.tech/ \
  -e N8N_RUNNERS_TASK_TIMEOUT=300 \
  -e N8N_UNVERIFIED_PACKAGES_ENABLED=true \
  -e N8N_RELEASE_TYPE=stable \
  docker.n8n.io/n8nio/n8n:latest

step "2.11 Verifikation"
sleep 3
echo "--- systemd ---"
for unit in embedding-service pdf-converter ragbox-worker-cpu ragbox-gpu-controller ausweis-api onegrain-contact-api pm2-deploy-ragbox; do
  printf "%-28s %s\n" "$unit" "$(systemctl is-active $unit)"
done
echo "--- ports ---"
ss -tlnp | grep -E ':3000|:8000|:8001|:5678|:8081|:3001' || echo "(noch keine Ports offen?)"
echo "--- health checks ---"
curl -s -o /dev/null -w "embedding-service :8000 → %{http_code}\n" http://127.0.0.1:8000/health || true
curl -s -o /dev/null -w "pdf-converter    :8001 → %{http_code}\n" http://127.0.0.1:8001/ || true
curl -s -o /dev/null -w "awrag (next)     :3000 → %{http_code}\n" http://127.0.0.1:3000/ || true
curl -s -o /dev/null -w "n8n              :5678 → %{http_code}\n" http://127.0.0.1:5678/ || true
echo ""
echo "⚠️ Zertifikate: kopiert & gültig. certbot renew --dry-run ERST nach DNS-Umstellung laufen lassen"
echo "   (HTTP-01-Validation braucht DNS, das auf DIESEN Server zeigt)."
echo ""
echo "➡️ Nächster Schritt: DNS A-Records auf die IP DIESES Servers umstellen, dann:"
echo "   certbot renew --dry-run && curl -I https://awrag.io"
}

# ═════════════════════════════════════════════════════════════════════════════
case "${1:-}" in
  stage1) stage1 ;;
  stage2) stage2 "${2:-}" ;;
  *) echo "Usage: sudo bash $0 stage1 | stage2 <bundle-pfad>" ; exit 1 ;;
esac

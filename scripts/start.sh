#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

docker compose version >/dev/null
docker info >/dev/null
umask 077

if [[ ! -f .env ]]; then
  touch .env
fi

has_setting() {
  grep -Eq "^[[:space:]]*(export[[:space:]]+)?$1[[:space:]]*=" .env
}

if ! has_setting COFRAME_LAN_IP; then
  lan_ip="${1:-${COFRAME_LAN_IP:-}}"
  if [[ -z "$lan_ip" ]]; then
    case "$(uname -s)" in
      Darwin)
        lan_interface="$(route -n get default 2>/dev/null | awk '/interface:/ {print $2; exit}')"
        lan_ip="$(ipconfig getifaddr "$lan_interface" 2>/dev/null || true)"
        ;;
      Linux)
        lan_ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i=1;i<NF;i++) if ($i=="src") {print $(i+1); exit}}' || true)"
        ;;
    esac
  fi
  if [[ ! "$lan_ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; then
    printf 'Indica la IPv4 local del anfitrión. Ejemplo: ./scripts/start.sh 192.168.1.50\n' >&2
    exit 1
  fi
  printf '\nCOFRAME_LAN_IP=%s\n' "$lan_ip" >> .env
fi

for setting in JICOFO_AUTH_PASSWORD JVB_AUTH_PASSWORD; do
  if ! has_setting "$setting"; then
    generated_password="$(openssl rand -hex 32)"
    printf '\n%s=%s\n' "$setting" "$generated_password" >> .env
  fi
done

compose=(docker compose -f docker-compose.yml -f compose.jitsi.yaml)
# Ask Compose for the values it actually uses, including shell overrides.
lan_ip="$("${compose[@]}" config --environment | sed -n 's/^COFRAME_LAN_IP=//p')"
tls_dir="$("${compose[@]}" config --environment | sed -n 's/^COFRAME_TLS_DIR=//p')"
tls_dir="${tls_dir:-./tls}"

if [[ ! -f "$tls_dir/cert.pem" || ! -f "$tls_dir/cert.key" ]]; then
  if [[ -e "$tls_dir/cert.pem" || -e "$tls_dir/cert.key" ]]; then
    printf 'El certificado existente está incompleto. Revisa %s antes de continuar.\n' "$tls_dir" >&2
    exit 1
  fi
  if ! command -v mkcert >/dev/null; then
    printf 'Instala mkcert desde https://github.com/FiloSottile/mkcert y vuelve a ejecutar el script.\n' >&2
    exit 1
  fi
  mkdir -p "$tls_dir"
  mkcert -install
  mkcert -cert-file "$tls_dir/cert.pem" -key-file "$tls_dir/cert.key" "$lan_ip" localhost 127.0.0.1
  printf 'Para otros dispositivos, instala como raíz de confianza: %s/rootCA.pem\n' "$(mkcert -CAROOT)"
fi

"${compose[@]}" up -d
printf '\nSala: https://%s:3443/sala/\n' "$lan_ip"

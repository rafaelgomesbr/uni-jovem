#!/usr/bin/env bash
# Publica a página https://unijovem.solerte.com.br/como-funciona: monta os arquivos a partir de
# docs/apresentacao/uni-jovem-para-a-igreja.html, envia ao Mac e atualiza as regras do Caddy. Não
# toca na API nem no banco.
#
#   UJ_CONFIRMO_PRODUCAO=sim bash infra/prod/publicar-como-funciona.sh
#
# O Caddy é compartilhado com outros sites: a regra nova é validada antes de recarregar e, se a
# validação falhar, a anterior volta.
set -euo pipefail
if [ "${UJ_CONFIRMO_PRODUCAO:-}" != "sim" ]; then
  echo "Produção: rode com UJ_CONFIRMO_PRODUCAO=sim, só com aprovação do dono." >&2
  exit 1
fi
SERVIDOR="${UJ_SERVIDOR:-mac-cityhall}"
cd "$(git rev-parse --show-toplevel)"
if [ "$(git branch --show-current)" != "release" ]; then
  echo "Publique a partir da branch release." >&2
  exit 1
fi
if [ -n "$(git status --porcelain -- docs/apresentacao scripts/apresentacao infra/prod)" ]; then
  echo "Há mudanças não commitadas na apresentação ou em infra/prod; publique só código commitado." >&2
  exit 1
fi

rm -rf tmp/como-funciona
node --import tsx scripts/apresentacao/como-funciona.ts tmp/como-funciona

tar -cf - -C tmp/como-funciona . | ssh -o BatchMode=yes "$SERVIDOR" '
  set -e
  PASTA=~/srv/sites/unijovem-prod-como-funciona
  rm -rf $PASTA.novo && mkdir -p $PASTA.novo
  tar -xf - -C $PASTA.novo
  rm -rf $PASTA.antiga
  [ -d $PASTA ] && mv $PASTA $PASTA.antiga
  mv $PASTA.novo $PASTA
  rm -rf $PASTA.antiga'

# O .env não é lido: só a regra do Caddy vai para o servidor.
ssh -o BatchMode=yes "$SERVIDOR" "zsh -lc 'set -e
  REGRA=~/srv/config/caddy/sites/extras/unijovem-prod/uni-jovem.conf
  ANTERIOR=~/srv/apps/unijovem-prod/caddy-regra-anterior.txt
  cp \$REGRA \$ANTERIOR
  cat > \$REGRA
  if ! docker exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
    cp \$ANTERIOR \$REGRA
    echo \"Regra do Caddy recusada; a anterior foi mantida.\" >&2
    exit 1
  fi
  docker exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
'" < <(git show HEAD:infra/prod/caddy-extras.conf)

rm -rf tmp/como-funciona
echo "Publicada: https://unijovem.solerte.com.br/como-funciona"

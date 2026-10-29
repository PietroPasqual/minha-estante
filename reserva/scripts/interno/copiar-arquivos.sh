#!/usr/bin/env bash
# Roda DENTRO do contêiner `ferramentas`: /backups/arquivos → volume da API.
set -euo pipefail
mkdir -p /dados/arquivos
cp -a /backups/arquivos/. /dados/arquivos/
chown -R 1000:1000 /dados/arquivos # o usuário `node` da API
echo "Arquivos copiados: $(find /dados/arquivos -type f | wc -l)"

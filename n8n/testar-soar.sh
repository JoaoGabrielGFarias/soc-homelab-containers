#!/usr/bin/env bash
# Teste do mini-SOAR: manda 3 alertas e confere a severidade devolvida pelo n8n.
# Requer: curl, jq, workflow publicado com o nó "Respond to Webhook" no fim.
# Uso: ./testar-soar.sh            (sai com código 1 se algum caso falhar)
set -euo pipefail
cd "$(dirname "$0")"

TOKEN=$(<.wazuh-token)
URL="${SOAR_URL:-http://localhost:5678/webhook/wazuh-alerta}"

# Obs.: o caso do nó Tor depende da reputação atual no AbuseIPDB, que pode mudar.
declare -A ESPERADO=(
  [185.220.101.1]=ALTA      # nó de saída Tor, reputação máxima
  [10.10.10.50]=MÉDIA       # IP interno do lab
  [999.1.1.1]=MÉDIA         # IP inválido: simula falha da API
)

falhas=0
for IP in "${!ESPERADO[@]}"; do
  corpo=$(jq -nc --arg ip "$IP" '{
    rule:  {id:"100110", level:10, description:("Teste " + $ip), mitre:{id:["T1046"]}},
    agent: {name:"LNX02", ip:"10.10.10.30"},
    data:  {srcip:$ip}
  }')
  sev=$(curl -s -X POST "$URL" -H "Content-Type: application/json" \
          -H "X-Wazuh-Token: $TOKEN" -d "$corpo" | jq -r '.severidade // "sem resposta"')
  if [[ $sev == "${ESPERADO[$IP]}" ]]; then
    echo "OK     $IP -> $sev"
  else
    echo "FALHA  $IP -> $sev (esperado ${ESPERADO[$IP]})"
    falhas=1
  fi
done
exit $falhas

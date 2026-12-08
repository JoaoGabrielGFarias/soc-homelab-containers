#!/usr/bin/env bash
# Manda alertas de teste para o SOAR. Uso: ./testar-soar.sh [IP ...]
TOKEN=$(cat ~/containers/n8n/.wazuh-token)
URL=http://localhost:5678/webhook/wazuh-alerta
IPS=("${@:-185.220.101.1 10.10.10.50 999.1.1.1}")
for IP in ${IPS[@]}; do
  curl -s -o /dev/null -w "$IP -> %{http_code}\n" -X POST "$URL" \
    -H "Content-Type: application/json" -H "X-Wazuh-Token: $TOKEN" \
    -d "{\"rule\":{\"id\":\"100110\",\"level\":10,\"description\":\"Teste $IP\",\"mitre\":{\"id\":[\"T1046\"]}},\"agent\":{\"name\":\"LNX02\",\"ip\":\"10.10.10.30\"},\"data\":{\"srcip\":\"$IP\"}}"
done

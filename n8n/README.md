# Mini-SOAR com n8n

Automação de triagem de alertas: o Wazuh manda o alerta, o n8n consulta a reputação do IP,
classifica a severidade e avisa no Discord.

```
Wazuh ──POST──▶ Webhook (token) ──▶ AbuseIPDB (retry + tolera falha) ──▶ Classificar severidade ──▶ Discord
```

## Como subir
```bash
cp .env.example .env && sed -i "s/^N8N_ENCRYPTION_KEY=.*/N8N_ENCRYPTION_KEY=$(openssl rand -hex 32)/" .env && chmod 600 .env
openssl rand -hex 24 > .wazuh-token && chmod 600 .wazuh-token
docker compose up -d
```
Depois, em `http://localhost:5678`:
1. Importe `workflow-soar.json`.
2. Crie as três credenciais: **Header Auth** `Key` (API do AbuseIPDB), **Discord Webhook** e **Header Auth** `X-Wazuh-Token` (com o conteúdo de `.wazuh-token`).
3. Publique o workflow.

## Lógica de triagem
"A pior evidência manda":

| Severidade | Condição |
|---|---|
| 🔴 ALTA | score AbuseIPDB ≥ 75 **ou** nível da regra Wazuh ≥ 12 |
| 🟠 MÉDIA | score ≥ 25 **ou** nível ≥ 8 |
| 🟢 BAIXA | demais casos |

Casos especiais:
- **IP privado** (ex.: atacante dentro do lab): o AbuseIPDB não tem reputação para ele. O alerta diz
  "IP interno: investigar o host de origem", em vez de um score 0 que parece "seguro".
- **Quantidade de denúncias não é prova.** O `8.8.8.8` tem centenas de denúncias e score 0. A triagem usa o score, não a contagem.

## Resiliência
- O nó HTTP do AbuseIPDB tem **Retry On Fail** (2 tentativas) e **On Error: Continue**.
- Se a API cair, a cota acabar ou o IP vier malformado, **o alerta chega mesmo assim**,
  marcado como "reputação indisponível". Um SOAR que descarta alertas quando um serviço externo
  falha é pior do que não ter SOAR.
- Campos ausentes no alerta viram `n/d` em vez de quebrar o fluxo.

## Segurança
- O webhook exige o cabeçalho `X-Wazuh-Token`. Sem ele, a resposta é **403** e o fluxo não roda.
- A porta do n8n é publicada só em `127.0.0.1`.
- As credenciais ficam criptografadas com `N8N_ENCRYPTION_KEY`, e o workflow exportado não as contém.
- A telemetria do n8n está desligada (`N8N_DIAGNOSTICS_ENABLED=false`).
- Ponto de atenção: o histórico de execuções do n8n guarda os cabeçalhos dos pedidos, inclusive o token.
  Tokens que apareceram em capturas de tela durante o desenvolvimento foram trocados.

## Testes
`./testar-soar.sh` manda três alertas e confere o código HTTP de cada um:

| IP | Cenário | Resultado esperado |
|---|---|---|
| `185.220.101.1` | Nó de saída Tor, reputação máxima | 🔴 ALTA |
| `10.10.10.50` | IP interno do lab | 🟠 MÉDIA + "IP interno" |
| `999.1.1.1` | IP inválido (simula falha da API) | 🟠 MÉDIA + "reputação indisponível" |

## Bugs que encontrei e corrigi
1. **Parâmetro fixo em vez de expressão.** O primeiro teste passou, mas um segundo alerta com outro IP
   mostrou que o fluxo consultava sempre o mesmo IP. O campo `ipAddress` estava em modo *Fixed*.
   Lição: testar sempre com mais de uma entrada.
2. **Rascunho x versão publicada.** Correções salvas não valiam em produção até o *Publish*.
3. **Falha da API derrubava o alerta.** Resolvido com retry e tolerância a erro.

## Limitações e próximos passos
- Por enquanto testado com alertas simulados no formato do Wazuh. O próximo passo é ligar o
  `integratord` do Wazuh real ao webhook.
- Plano gratuito do AbuseIPDB, com limite diário de consultas.
- Ideias: deduplicar alertas repetidos do mesmo IP, consultar também o VirusTotal e abrir caso no TheHive.

MITRE ATT&CK usado nos testes: T1046 (Network Service Discovery).

# Mini-SOAR com n8n

Automação de triagem de alertas: o Wazuh manda o alerta, o n8n consulta a reputação do IP,
classifica a severidade, avisa no Discord e devolve a severidade para quem chamou.

```
Wazuh ──POST──▶ Webhook (token) ──▶ IF tem srcip?
                                     ├─ sim ─▶ AbuseIPDB (retry + tolera falha) ─┐
                                     └─ não ─────────────────────────────────────┤
                                                                                 ▼
                         Respond to Webhook ◀── Discord ◀── Classificar severidade
```

## Como subir
```bash
cp .env.example .env && sed -i "s/^N8N_ENCRYPTION_KEY=.*/N8N_ENCRYPTION_KEY=$(openssl rand -hex 32)/" .env && chmod 600 .env
openssl rand -hex 24 > .wazuh-token && chmod 600 .wazuh-token
docker compose up -d
```
Depois, em `http://localhost:5678`:
1. Importe `workflow-soar.json`.
2. Crie as três credenciais e associe aos nós:
   - **AbuseIPDB API**: Header Auth, nome `Key`, valor = sua chave do AbuseIPDB;
   - **Discord alertas**: Discord Webhook, com a URL do webhook do canal;
   - **Wazuh webhook token**: Header Auth, nome `X-Wazuh-Token`, valor = conteúdo de `.wazuh-token`.
3. Publique o workflow.

O código do nó de triagem também está em [`classificar-severidade.js`](classificar-severidade.js), para revisão.

## Lógica de triagem
"A pior evidência manda":

| Severidade | Condição |
|---|---|
| 🔴 ALTA | score AbuseIPDB ≥ 75 **ou** nível da regra Wazuh ≥ 12 |
| 🟠 MÉDIA | score ≥ 25 **ou** nível ≥ 8 |
| 🟢 BAIXA | demais casos |

Casos especiais:
- **Alerta sem IP de origem** (muitos alertas do Wazuh não têm): a consulta é pulada para não gastar cota
  à toa, e o alerta segue só com o nível da regra.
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
- O histórico de execuções guarda os cabeçalhos dos pedidos, inclusive o token. Mitigação:
  limpeza automática após 7 dias (`EXECUTIONS_DATA_PRUNE`, `EXECUTIONS_DATA_MAX_AGE=168`).
  Tokens que apareceram em capturas de tela durante o desenvolvimento foram trocados.
- Campos do alerta são higienizados antes de ir ao Discord: um `@everyone` dentro de uma descrição
  não notifica o servidor.
- Imagem com versão fixa (`n8n:3.4.5`), para o lab ser reproduzível e uma atualização não mudar o comportamento sem aviso.

## Testes
`./testar-soar.sh` manda três alertas, lê a severidade devolvida pelo n8n e compara com o esperado.
Sai com código 1 se algum caso falhar. Requer `curl` e `jq`.

| IP | Cenário | Esperado |
|---|---|---|
| `185.220.101.1` | Nó de saída Tor, reputação máxima | ALTA |
| `10.10.10.50` | IP interno do lab | MÉDIA + "IP interno" |
| `999.1.1.1` | IP inválido (simula falha da API) | MÉDIA + "reputação indisponível" |

Observação: o caso do nó Tor depende da reputação atual no AbuseIPDB, que pode mudar com o tempo.

## Bugs que encontrei e corrigi
1. **Parâmetro fixo em vez de expressão.** O primeiro teste passou, mas um segundo alerta com outro IP
   mostrou que o fluxo consultava sempre o mesmo IP. O campo `ipAddress` estava em modo *Fixed*.
   Lição: testar sempre com mais de uma entrada.
2. **Rascunho x versão publicada.** Correções salvas não valiam em produção até o *Publish*.
3. **Falha da API derrubava o alerta.** Resolvido com retry e tolerância a erro.

## Exposição para o Wazuh real (próximo passo, planejado)
Hoje o n8n escuta só em `127.0.0.1`, e o Wazuh roda numa VM, então o webhook ainda não é alcançável por ele. O plano:
1. Publicar a porta só no IP do host na rede virtual das VMs (ex.: `virbr0`, `192.168.122.1:5678:5678`), não em `0.0.0.0`.
2. No firewalld, liberar a porta 5678 só para o IP do manager do Wazuh.
3. No manager, um script `custom-n8n` para o `integratord`, enviando o alerta com o cabeçalho `X-Wazuh-Token`.

## Limitações e próximos passos
- Por enquanto testado com alertas simulados no formato do Wazuh.
- Plano gratuito do AbuseIPDB, com limite diário de consultas.
- Ideias: deduplicar alertas repetidos do mesmo IP, consultar também o VirusTotal e abrir caso no TheHive.

MITRE ATT&CK usado nos testes: T1046 (Network Service Discovery).

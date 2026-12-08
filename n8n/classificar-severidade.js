// Código do nó "Classificar severidade" (n8n, Code node, JavaScript).
// Mantido aqui também para revisão e versionamento.

const alerta = $('Webhook').first().json.body || {};
const ip     = alerta.data?.srcip || null;
const nivel  = alerta.rule?.level ?? 0;

// Sem IP de origem, o fluxo pula a consulta (nó IF) e chega aqui com os dados do Webhook.
const resp  = ip ? $input.first().json : {};
const intel = resp.data || null;           // null = AbuseIPDB falhou ou não foi consultado

// Evita que um "@everyone" vindo de um campo do alerta notifique o servidor do Discord.
const limpa = (v) => String(v ?? 'n/d').replace(/@/g, '@​');

let score = null, contexto;
if (!ip) {
  contexto = 'ℹ️ Alerta sem IP de origem: reputação não consultada';
} else if (!intel) {
  const codigo = (resp.error?.message || '').match(/^\d{3}/)?.[0] || '?';
  contexto = `⚠️ Reputação indisponível (AbuseIPDB falhou: HTTP ${codigo}, ver aba Executions)`;
} else if (intel.isPublic === false) {
  contexto = '🏠 IP interno, sem reputação pública: investigar o host de origem';
} else {
  score = intel.abuseConfidenceScore;
  const tor = intel.isTor ? ' (nó de saída Tor)' : '';
  contexto = `${limpa(intel.countryCode)}, ${limpa(intel.isp)}${tor} | AbuseIPDB ${score}/100, ${intel.totalReports} denúncias`;
}

// Severidade: a pior evidência manda. Sem score, decide só pelo nível da regra.
let sev = 'BAIXA', emoji = '🟢';
if ((score ?? 0) >= 75 || nivel >= 12)      { sev = 'ALTA';  emoji = '🔴'; }
else if ((score ?? 0) >= 25 || nivel >= 8)  { sev = 'MÉDIA'; emoji = '🟠'; }

const mitre   = (alerta.rule?.mitre?.id || []).join(', ') || 'n/d';
const horario = new Date(alerta.timestamp || Date.now())
  .toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

const msg =
`${emoji} **Alerta ${sev}**: ${limpa(alerta.rule?.description)}
**Regra:** ${limpa(alerta.rule?.id)} (nível ${nivel}) | **MITRE:** ${limpa(mitre)}
**Agente:** ${limpa(alerta.agent?.name)} (${limpa(alerta.agent?.ip)})
**IP de origem:** ${limpa(ip)}
**Contexto:** ${contexto}
**Horário:** ${horario}`;

return [{ json: { severidade: sev, score, mensagem: msg } }];

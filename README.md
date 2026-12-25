# SOC Homelab — containers

![gitleaks](https://github.com/JoaoGabrielGFarias/soc-homelab-containers/actions/workflows/gitleaks.yml/badge.svg)

> **EN —** Personal blue-team lab running on Docker (Fedora). Two projects: a **mini-SOAR** built with n8n
> (Wazuh alert → AbuseIPDB enrichment → severity triage → Discord, fault-tolerant, token-protected webhook)
> and a **Pi-hole DNS sinkhole**. Study/portfolio environment, not production. Docs below are in Portuguese.

Serviços do meu laboratório pessoal de segurança, rodando em Docker no Fedora KDE.
É ambiente de **estudo e portfólio**, não produção.

| Projeto | O que faz | Conceitos praticados |
|---|---|---|
| [pihole/](pihole/) | DNS sinkhole para a rede de casa | DNS, filtragem por domínio, SELinux, systemd-resolved, IPv6 |
| [n8n/](n8n/) | Mini-SOAR: recebe alertas do Wazuh, enriquece o IP no AbuseIPDB, classifica a severidade e avisa no Discord | Automação de resposta, threat intel, triagem, resiliência, gestão de segredos |

## Como os segredos são tratados

- Senhas, chaves e o IP do host ficam em arquivos `.env` e `.wazuh-token`, fora do Git (`.gitignore`).
- Cada projeto tem um `.env.example` mostrando quais variáveis são necessárias, sem valores reais.
- As credenciais do n8n (API do AbuseIPDB, webhook do Discord, token do webhook) ficam no cofre
  criptografado do próprio n8n e não aparecem no workflow exportado.
- Todo push passa pelo [gitleaks](https://github.com/gitleaks/gitleaks) no GitHub Actions (selo acima).

## Estrutura

```
.
├── .github/workflows/gitleaks.yml   # varredura de segredos a cada push
├── pihole/
│   ├── docker-compose.yml
│   ├── .env.example
│   └── README.md
└── n8n/
    ├── docker-compose.yml
    ├── workflow-soar.json           # fluxo exportado do n8n
    ├── classificar-severidade.js    # código do nó de triagem
    ├── testar-soar.sh               # testes dos 3 cenários
    ├── .env.example
    └── README.md
```

Relacionado: [lab de detecção com Wazuh, Sysmon e Suricata](https://github.com/JoaoGabrielGFarias/soc-lab-wazuh).

Licença: [MIT](LICENSE).

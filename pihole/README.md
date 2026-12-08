# Pi-hole — DNS sinkhole

## Objetivo
Responder `0.0.0.0` para domínios de propaganda e rastreamento, usando a técnica de **DNS sinkhole**:
o domínio "existe", mas aponta para lugar nenhum. É a mesma ideia usada em defesa para cortar a
comunicação de malware com o servidor de comando e controle (C2).

## Como subir
```bash
cp .env.example .env && chmod 600 .env   # defina senha, IP do host e versão da imagem
docker compose up -d
dig @IP_DO_HOST doubleclick.net +short    # esperado: 0.0.0.0
```
Painel: `http://IP_DO_HOST:8080/admin`

## Decisões técnicas

| Decisão | Por quê |
|---|---|
| Porta 53 presa ao IP da placa (`PIHOLE_IP` no `.env`), não em `0.0.0.0` | No Fedora, o `systemd-resolved` já ocupa a porta 53 em `127.0.0.53` e `127.0.0.54`. Como uma porta pertence a um par IP:porta, os dois convivem sem desligar nada. |
| Volume com `:Z` | O SELinux bloqueia o container de escrever em pastas do host. O `:Z` aplica o rótulo certo. |
| `dns:` próprio no container | Evita dependência circular: o host usa o Pi-hole, e o Pi-hole não pode depender do host para resolver nomes no boot. |
| `FTLCONF_dns_listeningMode: all` | Na rede bridge do Docker, as consultas chegam de um IP que o Pi-hole não considera local. |
| Senha em `.env` | O compose pode ser publicado sem expor a credencial. |

## Problemas encontrados e como resolvi

1. **O Pi-hole não subia após reboot** (`Exited (128)`).
   Causa: o Docker tentava ocupar `IP_DO_HOST:53` antes de a placa receber esse IP.
   Solução: `net.ipv4.ip_nonlocal_bind = 1` em `/etc/sysctl.d/`, que permite ocupar a porta antes de o IP existir.

2. **O DNS "escapava" do Pi-hole pelo IPv6.**
   Com o Pi-hole fora do ar, o host continuou resolvendo nomes pelo DNS IPv6 anunciado pelo roteador (`fe80::1`),
   porque o `ignore-auto-dns` estava configurado só para IPv4.
   Solução: `nmcli con mod <conexão> ipv6.ignore-auto-dns yes`.
   Lição: controles de DNS configurados só no IPv4 podem ser contornados pelo IPv6.

3. **Permissão no socket do Docker.** O usuário foi adicionado ao grupo `docker`, mas a sessão
   só carrega grupos novos no próximo login. Observação de segurança: pertencer ao grupo `docker`
   equivale a ter acesso root.

## Limitações conhecidas
- Bloqueio por DNS não remove anúncios servidos pelo mesmo domínio do conteúdo (YouTube, Instagram)
  e deixa o espaço do anúncio vazio na página.
- Rodando num PC pessoal, o Pi-hole é ponto único de falha: se a máquina desligar, quem usa ele como DNS fica sem resolução.
  Por isso, hoje só o próprio host usa o Pi-hole.

## Próximos passos
- Listas de domínios de phishing e malware, além das de propaganda.
- Enviar o log de consultas DNS ao Wazuh e alertar quando um host consultar um domínio de lista de ameaças.

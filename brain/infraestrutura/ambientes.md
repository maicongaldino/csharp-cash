# Ambientes

Local em localhost:4300; integração e homologação Cloudflare pela develop; versão estável na branch padrão master, produção Cloudflare mediante release autorizada. Sem backend ou recursos pagos. Dados de teste fictícios, separados dos dados de uso real. Não criar main ou renomear master sem decisão explícita.

- [Homologação](https://csharp-cash-homologacao.baseweb.workers.dev/): CD automático de develop.
- [Produção](https://csharp-cash.baseweb.workers.dev/): promoção controlada do candidato homologado.
- [Guia de publicação](publicacao.md): passos, variáveis, evidências e recuperação.

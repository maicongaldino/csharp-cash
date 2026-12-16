# Ambientes

Local em localhost:4300; homologação e produção Cloudflare Workers Static Assets. Sem backend, staging ou infraestrutura paga. Dados de teste fictícios, separados dos dados de uso real. Branches permanentes develop e master; release/vX.Y.Z temporária. Não criar main ou renomear master sem decisão explícita.

- [Homologação](https://csharp-cash-homologacao.baseweb.workers.dev/): CD automático de develop quando elegível; Worker reservado à release ativa. Sem GitHub Environment homologacao por decisão de 2026-12-16.
- [Produção](https://csharp-cash.baseweb.workers.dev/): CD automático após merge de release em master, aprovação do GitHub Environment producao, deploy do mesmo candidato e GitHub Release.
- [Guia de publicação](publicacao.md): passos, variáveis, evidências e recuperação.
- [Environment de homologação — melhoria futura](publicacao.md#melhoria-futura--github-environment-de-homologação): adiado, sem impacto no funcionamento atual.

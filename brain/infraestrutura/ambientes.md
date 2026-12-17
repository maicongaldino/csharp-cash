# Ambientes

Local em localhost:4300; homologação e produção Cloudflare Workers Static Assets. Sem backend, staging ou infraestrutura paga. Dados de teste fictícios, separados dos dados de uso real. Branches permanentes develop e master; release/vX.Y.Z temporária. Não criar main ou renomear master sem decisão explícita.

- [Homologação](https://csharp-cash-homologacao.baseweb.workers.dev/): CD automático de develop quando elegível; Worker reservado à release ativa. GitHub Environment homologacao configurado, CD automático e migração da credencial em validação.
- [Produção](https://csharp-cash.baseweb.workers.dev/): CD automático após merge de release em master, aprovação do GitHub Environment producao, deploy do mesmo candidato e GitHub Release.
- [Guia de publicação](publicacao.md): passos, variáveis, evidências e recuperação.
- [Environment de homologação](publicacao.md#github-environment-de-homologação): regras e credencial exclusiva, validação operacional e retirada do token legado pendentes.

# Contribuindo com o C#ASH

Contribuições são bem-vindas! O projeto é local-first, offline-first e exclusivamente frontend. Antes de propor uma mudança, consulte o [Project Brain](brain/INDEX.md) e os [padrões](brain/padroes/INDEX.md).

## Fluxo

1. Abra uma issue para alinhar mudanças relevantes ou consulte a tarefa existente.
2. Faça um fork e crie uma branch temporária a partir de `develop`.
3. Instale as dependências com os comandos do [README](README.md).
4. Implemente uma mudança coesa, com testes e documentação; siga [AGENTS.md](AGENTS.md) e [Git](brain/padroes/git.md).
5. Abra uma PR para `develop`, descreva o problema, a solução, os testes realizados e limitações. Não abra PR diretamente para produção.
6. Aguarde a revisão e os checks obrigatórios. O mantenedor integra por squash e remove a branch temporária após confirmar a integração.

## Qualidade e segurança

- Use português brasileiro natural no código de negócio, preservando termos técnicos consolidados.
- Preserve a compatibilidade do banco, backups, acessibilidade e uso offline.
- Utilize apenas dados fictícios em testes, screenshots, issues e logs. Nunca envie arquivos de backup reais, senhas, credenciais ou dados pessoais.
- Não execute deploys em contribuições externas nem solicite secrets para validar uma PR.
- Não contorne checks, não faça force push nas branches permanentes e não misture atualização de versão com uma correção não relacionada.
- Consulte [SECURITY.md](SECURITY.md) para reportar vulnerabilidades em privado.

## Licença

Ao contribuir, você concorda em disponibilizar a contribuição sob a [licença MIT](LICENSE) e declara ter direito de submetê-la. Dependências e materiais de terceiros mantêm suas respectivas licenças.

## Formatação

Use `npm --prefix frontend run format` antes de abrir a PR e `npm --prefix frontend run format:check` para conferir. A configuração central é `frontend/.prettierrc.json`; atributos de templates Angular ficam um por linha. O editor pode formatar ao salvar. Não use formatação global de evidências históricas nem altere lockfiles manualmente.

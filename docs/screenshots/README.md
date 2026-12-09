# Capturas de tela

Imagens reais da aplicação compilada, geradas em perfil de navegador descartável com dados exclusivamente fictícios.

Capturas selecionadas para o README principal: `dashboard-1440.png`, `transacoes-1440.png` e `dashboard-390.png`.

Para reproduzir, execute `npm run build -- --configuration production` e `npm run demo:capturas`. Não inclua imagens com dados financeiros reais.

## Geração local e atualização

Use as versões de Node/npm indicadas no README principal. O runner tenta localizar um navegador Chromium compatível no sistema; CHROME_BIN permite indicar o executável explicitamente (sem aspas dentro do valor). No PowerShell, por exemplo:

```powershell
$env:CHROME_BIN = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run demo:capturas
```

O runner atual cobre as seis rotas em 320, 390, 768, 1440 e 3440 px nos dois temas (60 combinações principais), além de diálogos, filtros, seletores, calendário e estados de gráficos. A quantidade de PNGs adicionais varia conforme as jornadas; não confundir quantidade de imagens com número de combinações de rota. Elas ficam no diretório `.test-build/demo-*` informado ao final da execução. Após conferir os dados fictícios, substitua os três PNGs selecionados pelos arquivos com o sufixo do tema escolhido, mantendo os nomes das três imagens incorporadas. Não substitua imagens por mockups. Retire do README principal o aviso de versão anterior somente após conferir os novos PNGs.

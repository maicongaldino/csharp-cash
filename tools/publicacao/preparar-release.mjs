import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { sugerirIncremento, incrementarVersao } from './sugerir-versao.mjs';
import { validarVersao } from './validar-versao.mjs';

function textoSeguro(texto) {
  return texto
    .trim()
    .replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c])
    .replace(/([\\[\]_*`])/g, '\\$1');
}

const categorias = new Map([
  ['feat', 'Novidades'],
  ['fix', 'Correções'],
  ['hotfix', 'Correções'],
  ['perf', 'Melhorias'],
  ['style', 'Melhorias'],
  ['security', 'Segurança e confiabilidade'],
  ['test', 'Segurança e confiabilidade'],
  ['refactor', 'Manutenção e qualidade'],
  ['build', 'Manutenção e qualidade'],
  ['ci', 'Manutenção e qualidade'],
  ['docs', 'Documentação'],
  ['chore', 'Manutenção e qualidade'],
]);

export function organizarNotas(mensagens) {
  const grupos = new Map(
    [
      'Novidades',
      'Melhorias',
      'Correções',
      'Segurança e confiabilidade',
      'Compatibilidade e atualização',
      'Manutenção e qualidade',
      'Documentação',
      'Outras alterações',
    ].map((nome) => [nome, new Set()]),
  );
  for (const mensagem of mensagens) {
    const titulo = mensagem.split(/\r?\n/, 1)[0];
    const formato = titulo.match(
      /^(?:\p{Extended_Pictographic}\uFE0F? )?([a-z]+)(?:\([a-z0-9-]+\))?(!)?: (\S.*)$/u,
    );
    const descricao = textoSeguro(formato?.[3] ?? titulo);
    if (!descricao) continue;
    const incompatibilidade = formato?.[2] || /^BREAKING[ -]CHANGE: \S/m.test(mensagem);
    const categoria = incompatibilidade
      ? 'Compatibilidade e atualização'
      : (categorias.get(formato?.[1]) ?? 'Outras alterações');
    grupos.get(categoria).add(descricao);
  }
  return [...grupos]
    .filter(([, itens]) => itens.size)
    .map(([nome, itens]) => {
      const lista = [...itens].map((item) => '- ' + item).join('\n');
      return '### ' + nome + '\n\n' + lista;
    })
    .join('\n\n');
}

export function prepararRelease({
  pacote,
  lock,
  versaoBase,
  mensagens,
  incremento = 'auto',
  changelog = '',
  data,
}) {
  validarVersao(pacote.version, undefined, lock.version, lock.packages[''].version);
  if (pacote.version !== versaoBase)
    throw new Error(
      'Já existe uma versão candidata ou a versão-base diverge. Revisar antes de preparar outra.',
    );
  if (!Array.isArray(mensagens) || mensagens.length === 0)
    throw new Error('Não há alterações para preparar a release.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Data da release inválida.');
  const escolha = incremento === 'auto' ? sugerirIncremento(mensagens) : incremento;
  if (!['patch', 'minor', 'major'].includes(escolha))
    throw new Error(
      'Nenhum incremento sugerido; escolha explicitamente a versão quando houver mudanças publicáveis.',
    );
  const versao = incrementarVersao(versaoBase, escolha);
  if (
    changelog
      .split('\n')
      .some((linha) => linha.startsWith('## v' + versao + ' ') || linha === '## v' + versao)
  )
    throw new Error('Versão já existe no changelog.');
  const notas = organizarNotas(mensagens);
  if (!notas) throw new Error('Changelog sem alterações revisáveis.');
  const anterior = changelog.replace(/^# Changelog\s*\n*/, '').trim();
  const cabecalho = '# Changelog\n\n## v' + versao + ' — ' + data + '\n\n';
  const texto = cabecalho + notas + '\n' + (anterior ? '\n' + anterior + '\n' : '');
  const novoPacote = { ...pacote, version: versao };
  const novoLock = {
    ...lock,
    version: versao,
    packages: { ...lock.packages, '': { ...lock.packages[''], version: versao } },
  };
  validarVersao(novoPacote.version, versaoBase, novoLock.version, novoLock.packages[''].version);
  return { versao, incremento: escolha, pacote: novoPacote, lock: novoLock, changelog: texto };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base, incremento = 'auto', ...opcoes] = process.argv.slice(2);
  if (!/^[a-f0-9]{40}$/.test(base ?? '') || opcoes.some((opcao) => opcao !== '--aplicar')) {
    throw new Error(
      'Uso: node tools/publicacao/preparar-release.mjs SHA_BASE auto|patch|minor|major [--aplicar]',
    );
  }
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  git('merge-base', '--is-ancestor', base, 'HEAD');
  if (git('status', '--porcelain').trim()) throw new Error('Working tree precisa estar limpa.');
  const pacote = JSON.parse(readFileSync('package.json', 'utf8'));
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const versaoBase = JSON.parse(git('show', base + ':package.json')).version;
  const mensagens = git('log', '--no-merges', '--format=%B%x00', base + '..HEAD')
    .split('\0')
    .map((m) => m.trim())
    .filter(Boolean);
  const changelog = existsSync('CHANGELOG.md') ? readFileSync('CHANGELOG.md', 'utf8') : '';
  const resultado = prepararRelease({
    pacote,
    lock,
    versaoBase,
    mensagens,
    incremento,
    changelog,
    data: new Date().toISOString().slice(0, 10),
  });
  if (opcoes.includes('--aplicar')) {
    writeFileSync('package.json', JSON.stringify(resultado.pacote, null, 2) + '\n');
    writeFileSync('package-lock.json', JSON.stringify(resultado.lock, null, 2) + '\n');
    writeFileSync('CHANGELOG.md', resultado.changelog);
  }
  console.log('Versão proposta: ' + resultado.versao + ' (' + resultado.incremento + ').');
  console.log(resultado.changelog);
}

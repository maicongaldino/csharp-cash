import { Injectable, inject } from '@angular/core';
import {
  ErroAutenticacao,
  type AdaptadorSessao,
  type ConfiguracaoAutenticacao,
  type DadosSessao,
  type OpcoesAtualizarPerfil,
  type PerfilSessao,
} from '../../core/auth/sessao.model';
import { ClienteHttpWebService, ErroHttpApi } from '../../core/http/cliente-http';
import type {
  ConfiguracaoAuthDto,
  PerfilRespostaDto,
  SessaoRespostaDto,
} from '../../core/http/contratos-api';

@Injectable({ providedIn: 'root' })
export class AdaptadorSessaoWebService implements AdaptadorSessao {
  private readonly http = inject(ClienteHttpWebService);

  async consultar(): Promise<DadosSessao | null> {
    try {
      const resposta = await this.http.requisitar<
        SessaoRespostaDto & { readonly fotoUrl?: string | null }
      >('/api/sessao/');
      if (!resposta.dados?.usuario) return null;
      this.http.definirAntiforgery(resposta.dados.antiforgery);
      return {
        usuario: resposta.dados.usuario,
        nome: resposta.dados.nome ?? null,
        ...(resposta.dados.fotoUrl !== undefined ? { fotoUrl: resposta.dados.fotoUrl } : {}),
      };
    } catch (erro) {
      if (erro instanceof ErroHttpApi && erro.tipo === 'nao_autenticado') {
        this.http.limparAntiforgery();
        return null;
      }
      throw this.traduzirErro(erro, 'Não foi possível verificar sua sessão no momento.');
    }
  }

  async consultarConfiguracao(): Promise<ConfiguracaoAutenticacao> {
    try {
      const resposta = await this.http.requisitar<ConfiguracaoAuthDto>('/auth/config');
      return {
        googleHabilitado: Boolean(resposta.dados?.googleHabilitado),
        turnstileSiteKey: resposta.dados?.turnstileSiteKey ?? null,
      };
    } catch {
      return { googleHabilitado: false, turnstileSiteKey: null };
    }
  }

  async entrar(email: string, senha: string, captchaToken?: string | null): Promise<DadosSessao> {
    try {
      await this.http.obterAntiforgeryPreLogin();
      const corpo = captchaToken ? { email, senha, captchaToken } : { email, senha };
      await this.http.requisitar('/auth/entrar', {
        metodo: 'POST',
        corpo,
        exigeAntiforgery: true,
        preLogin: true,
      });

      // Reemite o token antiforgery vinculado à nova identidade autenticada (ADR-0010).
      const sessao = await this.consultar();
      if (!sessao) {
        throw new ErroAutenticacao(
          'nao_autenticado',
          'Sessão não confirmada após a entrada. Verifique se os cookies estão habilitados.',
        );
      }
      return sessao;
    } catch (erro) {
      if (erro instanceof ErroAutenticacao) throw erro;
      if (erro instanceof ErroHttpApi) {
        const captchaObrigatorio = erro.detalhes?.['captchaObrigatorio'] === true;
        const codigo = erro.detalhes?.['codigo'];
        if (erro.status === 400 && codigo === 'captcha_obrigatorio') {
          throw new ErroAutenticacao(
            'captcha_obrigatorio',
            'Confirme a verificação de segurança para continuar.',
            true,
          );
        }
        if (erro.status === 400 && codigo === 'captcha_invalido') {
          throw new ErroAutenticacao(
            'captcha_invalido',
            'Não foi possível confirmar a verificação de segurança. Tente novamente.',
            true,
          );
        }
        if (erro.tipo === 'nao_autenticado') {
          throw new ErroAutenticacao(
            'credenciais_invalidas',
            'E-mail ou senha inválidos.',
            captchaObrigatorio,
          );
        }
      }
      throw this.traduzirErro(erro, 'Não foi possível entrar na sua conta agora.');
    }
  }

  async atualizarPerfil(
    nome: string | null,
    opcoes?: OpcoesAtualizarPerfil,
  ): Promise<PerfilSessao> {
    try {
      const corpo = opcoes?.removerFoto
        ? { nome, removerFoto: true }
        : opcoes?.fotoUrl !== undefined
          ? { nome, fotoUrl: opcoes.fotoUrl }
          : { nome };
      const resposta = await this.http.requisitar<
        PerfilRespostaDto & { readonly fotoUrl?: string | null }
      >('/api/sessao/perfil', {
        metodo: 'PUT',
        corpo,
        exigeAntiforgery: true,
      });
      return {
        nome: resposta.dados?.nome ?? null,
        fotoUrl: resposta.dados?.fotoUrl ?? null,
      };
    } catch (erro) {
      if (erro instanceof ErroHttpApi && erro.status === 400) {
        throw new ErroAutenticacao(
          'validacao',
          opcoes?.fotoUrl !== undefined
            ? 'A imagem escolhida não pôde ser aceita. Tente outra foto.'
            : 'Informe um nome ou apelido entre 2 e 60 caracteres, ou deixe em branco.',
        );
      }
      throw this.traduzirErro(
        erro,
        opcoes?.removerFoto
          ? 'Não foi possível remover sua foto de perfil agora.'
          : opcoes?.fotoUrl !== undefined
            ? 'Não foi possível atualizar sua foto de perfil agora.'
            : 'Não foi possível salvar seu nome agora.',
      );
    }
  }

  async atualizarNome(nome: string | null): Promise<string | null> {
    const perfil = await this.atualizarPerfil(nome);
    return perfil.nome;
  }

  async renovar(): Promise<boolean> {
    try {
      await this.http.requisitar('/auth/renovar', {
        metodo: 'POST',
        exigeAntiforgery: true,
      });
      return true;
    } catch (erro) {
      if (erro instanceof ErroHttpApi && erro.tipo === 'nao_autenticado') {
        this.http.limparAntiforgery();
        return false;
      }
      throw this.traduzirErro(erro, 'Não foi possível renovar a sessão.');
    }
  }

  async sair(todas: boolean): Promise<void> {
    try {
      await this.http.requisitar('/api/sessao/sair', {
        metodo: 'POST',
        corpo: { todas },
        exigeAntiforgery: true,
      });
    } catch (erro) {
      if (erro instanceof ErroHttpApi && erro.tipo === 'nao_autenticado') {
        return;
      }
      throw this.traduzirErro(erro, 'Não foi possível encerrar sua sessão no servidor.');
    } finally {
      this.http.limparAntiforgery();
    }
  }

  async solicitarExclusaoConta(): Promise<void> {
    try {
      await this.http.requisitar('/api/sessao/excluir-conta/solicitar', {
        metodo: 'POST',
        exigeAntiforgery: true,
      });
    } catch (erro) {
      if (erro instanceof ErroHttpApi && erro.status === 429) {
        throw new ErroAutenticacao(
          'limite_excedido',
          'Aguarde um minuto antes de solicitar outro código.',
        );
      }
      throw this.traduzirErro(erro, 'Não foi possível enviar o código de confirmação agora.');
    }
  }

  async confirmarExclusaoConta(codigo: string): Promise<void> {
    try {
      await this.http.requisitar('/api/sessao/excluir-conta/confirmar', {
        metodo: 'POST',
        corpo: { codigo },
        exigeAntiforgery: true,
      });
      this.http.limparAntiforgery();
    } catch (erro) {
      if (erro instanceof ErroHttpApi && erro.status === 400) {
        throw new ErroAutenticacao(
          'codigo_invalido',
          'Código inválido ou expirado. Confira o código recebido ou solicite um novo.',
        );
      }
      if (erro instanceof ErroHttpApi && erro.status === 429) {
        throw new ErroAutenticacao(
          'limite_excedido',
          'Muitas tentativas. Aguarde dez minutos e tente novamente.',
        );
      }
      throw this.traduzirErro(erro, 'Não foi possível concluir a exclusão da conta agora.');
    }
  }

  private traduzirErro(erro: unknown, padrao: string): ErroAutenticacao {
    if (erro instanceof ErroAutenticacao) return erro;
    if (erro instanceof ErroHttpApi) {
      if (erro.tipo === 'offline') return new ErroAutenticacao('offline', erro.message);
      if (erro.tipo === 'proibido') return new ErroAutenticacao('antiforgery', erro.message);
      if (erro.tipo === 'nao_autenticado') {
        return new ErroAutenticacao('nao_autenticado', erro.message);
      }
      return new ErroAutenticacao('indisponivel', erro.message);
    }
    return new ErroAutenticacao('indisponivel', padrao);
  }
}

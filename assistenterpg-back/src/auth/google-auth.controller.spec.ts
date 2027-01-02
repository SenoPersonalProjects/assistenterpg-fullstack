import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { GoogleOAuthService } from 'src/google/google-oauth.service';
import { AuthSessionService } from './auth-session.service';
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  GoogleAuthController,
} from './google-auth.controller';

describe('GoogleAuthController: conclusao dos fluxos', () => {
  const processarCallback = jest.fn();
  const exigeConfirmacao = jest.fn();
  const criarUrlVinculo = jest
    .fn()
    .mockResolvedValue('https://accounts.example/auth?state=abc');
  const controller = new GoogleAuthController(
    {
      processarCallback,
      criarUrlPublica: criarUrlVinculo,
      exigeConfirmacao,
    } as unknown as GoogleOAuthService,
    { criarSessao: jest.fn() } as unknown as AuthSessionService,
    { get: jest.fn() } as unknown as ConfigService,
  );
  const novaResposta = () => ({
    cookie: jest.fn(),
    clearCookie: jest.fn(),
    redirect: jest.fn(),
  });
  const pedido = (cookies: Record<string, string>) =>
    ({ cookies }) as unknown as Request;

  beforeEach(() => {
    processarCallback.mockReset().mockResolvedValue({
      redirectPath: '/configuracoes',
      modo: 'LINK',
    });
    exigeConfirmacao.mockReset().mockResolvedValue(false);
  });

  it('grava o state em cookie ao iniciar o login', async () => {
    const response = novaResposta();
    await controller.start(response as unknown as Response, 'login');
    expect(response.cookie).toHaveBeenCalledWith(
      GOOGLE_OAUTH_STATE_COOKIE,
      'abc',
      expect.objectContaining({ httpOnly: true }),
    );
  });

  it.each([
    ['sem cookie', {}],
    ['com cookie de outro fluxo', { [GOOGLE_OAUTH_STATE_COOKIE]: 'outro' }],
  ])('recusa o callback %s', async (_caso, cookies) => {
    const response = novaResposta();
    await controller.callback(
      'code',
      'abc',
      pedido(cookies as Record<string, string>),
      response as unknown as Response,
    );
    expect(processarCallback).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      expect.stringContaining('code=GOOGLE_OAUTH_STATE_INVALID'),
    );
  });

  it('processa o callback quando o cookie confere', async () => {
    const response = novaResposta();
    await controller.callback(
      'code',
      'abc',
      pedido({ [GOOGLE_OAUTH_STATE_COOKIE]: 'abc' }),
      response as unknown as Response,
    );
    expect(processarCallback).toHaveBeenCalledWith('code', 'abc');
  });

  it('leva vínculo e Agenda para a confirmação no front, sem concluir', async () => {
    exigeConfirmacao.mockResolvedValue(true);
    const response = novaResposta();

    await controller.callback(
      'code',
      'abc',
      pedido({}),
      response as unknown as Response,
    );

    expect(processarCallback).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      expect.stringContaining('/auth/google/confirm#code=code&state=abc'),
    );
  });

  it('conclui a confirmação com o usuário da sessão', async () => {
    const result = await controller.confirm({ user: { id: 9 } } as never, {
      code: 'code',
      state: 'abc',
    });

    expect(processarCallback).toHaveBeenCalledWith('code', 'abc', 9);
    expect(result.url).toContain('/configuracoes');
  });
});

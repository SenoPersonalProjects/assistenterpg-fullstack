import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import {
  GoogleOAuthService,
  type GoogleOAuthPublicMode,
} from 'src/google/google-oauth.service';
import { SecurityRateLimit } from 'src/common/security/security-rate-limit.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AuthSessionService } from './auth-session.service';
import {
  getCookieValue,
  resolveAuthCookieOptions,
} from './auth-security.config';
import { ConfirmarGoogleDto } from './dto/confirmar-google.dto';

// Prende o state ao navegador no login e no cadastro (navegacao direta na API).
export const GOOGLE_OAUTH_STATE_COOKIE = 'assistenterpg_oauth_state';

type AuthenticatedRequest = Request & {
  user?: {
    id: number;
    sid?: number;
  };
};

@Controller('auth/google')
export class GoogleAuthController {
  constructor(
    private readonly googleOAuthService: GoogleOAuthService,
    private readonly authSessionService: AuthSessionService,
    private readonly configService: ConfigService,
  ) {}

  @Get('start')
  @SecurityRateLimit('googleOAuthStart')
  async start(
    @Res() response: Response,
    @Query('mode') mode: GoogleOAuthPublicMode = 'login',
    @Query('redirect') redirect?: string,
  ) {
    const url = await this.googleOAuthService.criarUrlPublica(
      mode === 'register' ? 'register' : 'login',
      redirect,
    );
    this.definirCookieState(response, url);
    return response.redirect(url);
  }

  @Post('link/start')
  @UseGuards(JwtAuthGuard)
  @SecurityRateLimit('googleOAuthUserAction')
  async startLink(
    @Req() request: AuthenticatedRequest,
    @Query('redirect') redirect?: string,
  ) {
    const url = await this.googleOAuthService.criarUrlVinculo(
      request.user?.id as number,
      request.user?.sid,
      redirect,
    );
    return { url };
  }

  @Post('calendar/start')
  @UseGuards(JwtAuthGuard)
  @SecurityRateLimit('googleOAuthUserAction')
  async startCalendar(
    @Req() request: AuthenticatedRequest,
    @Query('redirect') redirect?: string,
  ) {
    const url = await this.googleOAuthService.criarUrlCalendar(
      request.user?.id as number,
      request.user?.sid,
      redirect,
    );
    return { url };
  }

  @Post('confirm')
  @UseGuards(JwtAuthGuard)
  @SecurityRateLimit('googleOAuthUserAction')
  async confirm(
    @Req() request: AuthenticatedRequest,
    @Body() dto: ConfirmarGoogleDto,
  ) {
    const result = await this.googleOAuthService.processarCallback(
      dto.code,
      dto.state,
      request.user?.id,
    );
    return {
      url: this.montarRedirectFront(result.redirectPath, {
        google: result.modo.toLowerCase(),
        status: 'success',
      }),
    };
  }

  @Get('callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: false }) response: Response,
  ) {
    const stateDoNavegador = getCookieValue(request, GOOGLE_OAUTH_STATE_COOKIE);
    response.clearCookie(
      GOOGLE_OAUTH_STATE_COOKIE,
      resolveAuthCookieOptions(this.configService, true),
    );

    try {
      if (
        code &&
        state &&
        (await this.googleOAuthService.exigeConfirmacao(state))
      ) {
        // O fragmento nao e enviado a servidores nem gravado em logs.
        const destino = this.montarRedirectFront('/auth/google/confirm', {});
        return response.redirect(
          `${destino}#${new URLSearchParams({ code, state }).toString()}`,
        );
      }

      if (!state || stateDoNavegador !== state) {
        throw new BadRequestException({
          code: 'GOOGLE_OAUTH_STATE_INVALID',
          message: 'Estado OAuth inválido ou expirado.',
        });
      }

      const result = await this.googleOAuthService.processarCallback(
        code ?? '',
        state ?? '',
      );

      if (result.usuario) {
        await this.authSessionService.criarSessao(
          result.usuario,
          true,
          request,
          response,
        );
      }

      const redirectUrl = this.montarRedirectFront(result.redirectPath, {
        google: result.modo.toLowerCase(),
        status: 'success',
      });
      return response.redirect(redirectUrl);
    } catch (error) {
      const redirectUrl = this.montarRedirectFront('/auth/login', {
        google: 'error',
        code: this.extrairCodigoErro(error),
      });
      return response.redirect(redirectUrl);
    }
  }

  // shortcut: um cookie por navegador; dois fluxos Google simultaneos em abas
  // diferentes invalidam o primeiro. Usar cookie por state se isso incomodar.
  private definirCookieState(response: Response, url: string): void {
    const ttlMinutos =
      Number(
        this.configService.get<string>('GOOGLE_OAUTH_STATE_TTL_MINUTES'),
      ) || 10;
    response.cookie(
      GOOGLE_OAUTH_STATE_COOKIE,
      new URL(url).searchParams.get('state') ?? '',
      resolveAuthCookieOptions(this.configService, true, ttlMinutos * 60),
    );
  }

  private montarRedirectFront(
    path: string,
    params: Record<string, string>,
  ): string {
    const base = (
      this.configService.get<string>('FRONTEND_URL') ?? 'http://localhost:3001'
    ).replace(/\/$/, '');
    const normalizedPath =
      path.startsWith('/') && !path.startsWith('//') ? path : '/home';
    const url = new URL(`${base}${normalizedPath}`);
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });
    return url.toString();
  }

  private extrairCodigoErro(error: unknown): string {
    if (this.possuiGetResponse(error)) {
      const response = error.getResponse();
      if (
        typeof response === 'object' &&
        response !== null &&
        'code' in response &&
        typeof response.code === 'string'
      ) {
        return response.code;
      }
    }
    return 'GOOGLE_OAUTH_ERROR';
  }

  private possuiGetResponse(
    error: unknown,
  ): error is { getResponse: () => unknown } {
    return (
      typeof error === 'object' &&
      error !== null &&
      'getResponse' in error &&
      typeof (error as { getResponse?: unknown }).getResponse === 'function'
    );
  }
}

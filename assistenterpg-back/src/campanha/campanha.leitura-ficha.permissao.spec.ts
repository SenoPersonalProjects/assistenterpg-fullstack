import { CampanhaConcessoesService } from './campanha.concessoes.service';
import { CampanhaModificadoresService } from './campanha.modificadores.service';
import { CampanhaPersonagensService } from './campanha.personagens.service';

// Outros jogadores so enxergam o resumo da ficha; leituras detalhadas
// exigem a mesma permissao de edicao (dono, mestre ou controlador).
describe('leituras detalhadas da ficha de campanha', () => {
  const negado = new Error('negado');
  const accessService = {
    obterPersonagemCampanhaComPermissao: jest.fn().mockRejectedValue(negado),
  };
  const vazio = {} as never;

  const casos: Array<[string, () => Promise<unknown>]> = [
    [
      'modificadores',
      () =>
        new (CampanhaModificadoresService as any)(
          vazio,
          accessService,
          vazio,
          vazio,
        ).listarModificadoresPersonagemCampanha(1, 2, 3),
    ],
    [
      'historico',
      () =>
        new (CampanhaPersonagensService as any)(
          vazio,
          accessService,
        ).listarHistoricoPersonagemCampanha(1, 2, 3),
    ],
    [
      'concessoes',
      () =>
        new (CampanhaConcessoesService as any)(vazio, accessService).listar(
          1,
          2,
          3,
        ),
    ],
  ];

  it.each(casos)('%s exige permissão de edição', async (_nome, chamar) => {
    accessService.obterPersonagemCampanhaComPermissao.mockClear();
    await expect(chamar()).rejects.toBe(negado);
    expect(
      accessService.obterPersonagemCampanhaComPermissao,
    ).toHaveBeenCalledWith(1, 2, 3, true);
  });
});

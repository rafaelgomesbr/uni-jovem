import { useMutation } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { NOME_DO_APP } from '@/constantes'
import { paraTraduzir, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { MotivoDaDenunciaDeComunidade } from '@/servicos/contrato'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { ListaDeOpcoes, type Opcao } from '@/ui/ListaDeOpcoes'
import { useConfirmarDescarte, useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { parametro } from '@/utilidades/parametros'

/**
 * TC-19.v1: os motivos que a API aceita, a proteção de crianças e adolescentes primeiro (exigência
 * de segurança infantil das lojas). Em português (D102); quem mostra traduz com `t(...)`.
 */
export const NOME_DO_MOTIVO_DA_DENUNCIA: Readonly<Record<MotivoDaDenunciaDeComunidade, string>> = {
  risco_a_menor: paraTraduzir('Risco a criança ou adolescente'),
  menor_de_16: paraTraduzir('Pessoa com menos de 16 anos'),
  falsa: paraTraduzir('Comunidade falsa ou que se passa por outra'),
  golpe: paraTraduzir('Golpe'),
  ofensiva: paraTraduzir('Conteúdo ofensivo ou ilegal'),
  spam: paraTraduzir('Spam ou propaganda'),
  outro: paraTraduzir('Outro'),
}

const MOTIVOS: readonly Opcao<MotivoDaDenunciaDeComunidade>[] = (
  Object.keys(NOME_DO_MOTIVO_DA_DENUNCIA) as MotivoDaDenunciaDeComunidade[]
).map((valor) => ({ valor, rotulo: NOME_DO_MOTIVO_DA_DENUNCIA[valor] }))

/**
 * Denunciar comunidade (ADR 0007, Apple 1.2): a comunidade achada na busca ou
 * a própria. Vai para a fila da Plataforma; quem denunciou não aparece para
 * a comunidade. Rota `/denunciar-comunidade?idPublico=&nome=`.
 */
export function TelaDenunciarComunidade() {
  const { t } = useIdioma()
  const parametros = useLocalSearchParams<{ idPublico: string; nome: string }>()
  const idPublico = parametro(parametros.idPublico)
  const nome = parametro(parametros.nome) ?? t('esta comunidade')
  const [motivo, setMotivo] = useState<MotivoDaDenunciaDeComunidade | null>(null)
  const [detalhe, setDetalhe] = useState('')
  const trava = useTravaDeEnvio()
  const enviar = useMutation({
    mutationFn: () =>
      api.post(`/api/v1/comunidades/${idPublico}/denuncias`, {
        motivo,
        ...(detalhe.trim() ? { detalhe: detalhe.trim() } : {}),
      }),
    // O detalhe pode citar pessoas: não fica guardado depois do envio.
    gcTime: 0,
    onSettled: () => trava.soltar(),
  })
  const liberarSaida = useConfirmarDescarte(
    !enviar.isSuccess && (motivo !== null || detalhe.trim().length > 0),
  )

  if (!idPublico) {
    return (
      <Tela pilha titulo={t('Denunciar comunidade')}>
        <EstadoVazio
          icone="denuncia"
          titulo={t('Escolha a comunidade primeiro')}
          descricao={t(
            'Abra a comunidade pela busca, ou use Perfil, Mais opções, Denunciar comunidade.',
          )}
          acao={{ titulo: t('Voltar'), aoPressionar: () => voltarOu('/') }}
        />
      </Tela>
    )
  }

  if (enviar.isSuccess) {
    return (
      // O título já diz "Denúncia enviada" e o topo já tem "Voltar": o aviso agradece e o botão
      // leva a outro lugar (pedido do dono, 30/11/2026, sem redundância).
      <Tela pilha titulo={t('Denúncia enviada')}>
        <Aviso tipo="sucesso" titulo={t('Obrigado por avisar.')} anunciar>
          {t('Ninguém da {{nome}} fica sabendo quem denunciou.', { nome })}
        </Aviso>
        {/* TC-19 e segurança infantil das lojas: a denúncia no app não substitui o socorro. */}
        {motivo === 'risco_a_menor' ? (
          <Aviso tipo="alerta" titulo={t('Se houver perigo agora, ligue 190.')}>
            {t(
              'Violência contra criança ou adolescente também pode ser denunciada no Disque 100, de graça e sem se identificar.',
            )}
          </Aviso>
        ) : null}
        <Botao
          titulo={t('Ir para o Início')}
          variante="secundario"
          tamanho="grande"
          aoPressionar={() => {
            liberarSaida()
            router.replace('/')
          }}
        />
      </Tela>
    )
  }

  return (
    <Tela
      pilha
      titulo={t('Denunciar {{nome}}?', { nome })}
      acao={
        <BotaoDoCabecalho
          titulo={t('Enviar')}
          rotuloAcessivel={t('Enviar denúncia')}
          desabilitado={motivo === null}
          motivo={t('Escolha o motivo.')}
          carregando={enviar.isPending}
          aoPressionar={() => {
            if (!motivo || !trava.pegar()) return
            enviar.mutate()
          }}
        />
      }
    >
      <RolarAoTopoQuando pedido={enviar.isError ? enviar.submittedAt : 0} />
      {enviar.error ? (
        <AvisoDeFalha erro={enviar.error} titulo={t('A denúncia não foi enviada')} />
      ) : null}
      {/* Em cartão: texto nu sob o brilho coral do topo não tem o contraste provado (fundação, regra 12). */}
      <Cartao>
        <Texto variante="corpo">
          {t(
            'Sua denúncia vai para a equipe do {{app}}, não para a comunidade. Ninguém da comunidade fica sabendo quem denunciou.',
            { app: NOME_DO_APP },
          )}
        </Texto>
      </Cartao>
      <ListaDeOpcoes
        rotulo={t('Motivo')}
        opcoes={MOTIVOS.map((m) => ({ ...m, rotulo: t(m.rotulo) }))}
        valor={motivo}
        aoMudar={setMotivo}
      />
      <CartaoDeVidro opaco intervalo={ESPACO.e8}>
        <Campo
          rotulo={t('Conte o que aconteceu')}
          opcional
          ajuda={t('Não escreva dados de saúde nem documentos.')}
          value={detalhe}
          onChangeText={setDetalhe}
          multiline
          maxLength={500}
          mostrarContador
        />
      </CartaoDeVidro>
      {/* Sem "Cancelar" embaixo: o "Voltar" do topo já sai
          (pedido do dono, 30/11/2026, sem redundância). */}
    </Tela>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { Aparelho } from '@/servicos/contrato'
import { mensagemDoErro, SemConexao } from '@/servicos/erros'
import { confirmar } from '@/utilidades/confirmar'
import { formatarDataEHora } from '@/utilidades/formatos'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { mostrarToast } from '@/ui/Toast'

const NOME_DA_PLATAFORMA = {
  ios: paraTraduzir('iPhone ou iPad'),
  android: 'Android',
  web: paraTraduzir('Navegador'),
} as const

function nome(aparelho: Aparelho, t: Traduzir): string {
  return aparelho.aparelho ?? t(NOME_DA_PLATAFORMA[aparelho.plataforma])
}

/**
 * Aparelhos conectados (3.6.5): cartão lista com o ladrilho do tipo de
 * aparelho, o nome, quando foi visto e, à direita, o chip "Este aparelho" ou
 * o destrutivo "Desconectar" (com confirmação nativa).
 */
export function TelaAparelhos() {
  const { t, idioma } = useIdioma()
  const consultas = useQueryClient()
  const aparelhos = useQuery({
    queryKey: CHAVES.aparelhos,
    queryFn: () =>
      api.get<{ aparelhos: Aparelho[] }>('/api/v1/eu/aparelhos').then((r) => r.aparelhos),
  })
  const revogar = useMutation({
    mutationFn: (aparelho: Aparelho) => api.delete(`/api/v1/eu/aparelhos/${aparelho.id}`),
    onSuccess: (_r, aparelho) => {
      mostrarToast({ texto: t('{{aparelho}} desconectado', { aparelho: nome(aparelho, t) }) })
      return consultas.invalidateQueries({ queryKey: CHAVES.aparelhos })
    },
  })

  async function pedirRevogacao(aparelho: Aparelho) {
    const ok = await confirmar({
      titulo: t('Desconectar {{aparelho}}?', { aparelho: nome(aparelho, t) }),
      mensagem: t(
        'A conta sai desse aparelho. Para voltar, será preciso entrar de novo com a senha.',
      ),
      confirmar: t('Desconectar'),
      destrutivo: true,
    })
    if (ok) revogar.mutate(aparelho)
  }

  return (
    <Tela
      pilha
      titulo={t('Aparelhos conectados')}
      descricao={t('Se algum aparelho não for seu, desconecte e troque a senha.')}
    >
      {aparelhos.isPending ? (
        <Esqueleto rotulo={t('Carregando os aparelhos')}>
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : aparelhos.error ? (
        <EstadoVazio
          icone={aparelhos.error instanceof SemConexao ? 'semConexao' : 'erro'}
          titulo={t('Não deu para carregar os aparelhos')}
          descricao={mensagemDoErro(aparelhos.error)}
          acao={{ titulo: t('Tentar de novo'), aoPressionar: () => void aparelhos.refetch() }}
        />
      ) : aparelhos.data.length === 0 ? (
        <EstadoVazio
          icone="aparelho"
          titulo={t('Nenhum aparelho')}
          descricao={t('Nenhuma sessão aberta além desta.')}
          acao={{
            titulo: t('Verificar de novo'),
            icone: 'sincronizar',
            variante: 'secundario',
            aoPressionar: () => void aparelhos.refetch(),
          }}
        />
      ) : (
        <>
          {revogar.error ? (
            <Aviso tipo="erro" titulo={t('Não deu para desconectar')} anunciar>
              {mensagemDoErro(revogar.error)}
            </Aviso>
          ) : null}
          <CartaoDeVidro lista opaco>
            <Lista>
              {aparelhos.data.map((aparelho) => (
                <LinhaDeLista
                  key={aparelho.id}
                  icone={aparelho.plataforma === 'web' ? 'computador' : 'aparelho'}
                  titulo={nome(aparelho, t)}
                  descricao={t('Visto em {{quando}}', {
                    quando: formatarDataEHora(aparelho.ultimoUso, idioma),
                  })}
                  extra={
                    aparelho.atual ? (
                      <Chip texto={t('Este aparelho')} tom="quente" />
                    ) : (
                      <Botao
                        titulo={t('Desconectar')}
                        variante="destrutivo"
                        rotuloAcessivel={t('Desconectar {{aparelho}}', {
                          aparelho: nome(aparelho, t),
                        })}
                        carregando={revogar.isPending && revogar.variables?.id === aparelho.id}
                        aoPressionar={() => void pedirRevogacao(aparelho)}
                      />
                    )
                  }
                />
              ))}
            </Lista>
          </CartaoDeVidro>
        </>
      )}
    </Tela>
  )
}

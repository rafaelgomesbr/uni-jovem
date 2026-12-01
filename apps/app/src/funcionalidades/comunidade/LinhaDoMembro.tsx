import { NOME_DO_PAPEL } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { traduzirAgora } from '@/i18n/idiomaAtivo'
import type { Traduzir } from '@/i18n/traduzir'
import type { Membro } from '@/servicos/contrato'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista } from '@/ui/LinhaDeLista'

import { fotoDoMembro } from '../perfil/imagens'
import { resumoDosMinisterios } from './ministeriosDaPessoa'
import { CHIP_DO_ESTADO_DO_VINCULO, CHIP_DO_PAPEL, NOME_DO_ESTADO_DO_VINCULO } from './nomes'

interface Props {
  /** Para o endereço da foto (a API só serve a quem tem vínculo ativo na comunidade). */
  comunidadeId: string
  membro: Membro
  ehVoce: boolean
  aoPressionar?: () => void
  /** O `t` da tela que monta a lista (D102). */
  t?: Traduzir
}

/**
 * Pessoa da equipe (quadro 08a): avatar de 40, o nome ("Ana Lima (você)") e,
 * à direita, o chip do papel, o chip "Oração" quando houver e o chevron se
 * a linha abre a pessoa. Embaixo do nome, os ministérios dela em curto ("Música (líder) e
 * Recepção", ADR 0010). E-mail e WhatsApp ficam só no detalhe. Devolve a
 * própria `LinhaDeLista` (com a chave), para a `Lista` recuar o separador.
 */
export function linhaDoMembro({
  comunidadeId,
  membro,
  ehVoce,
  aoPressionar,
  t = traduzirAgora,
}: Props) {
  const oracao = membro.designacoes.includes('equipe_oracao')
  const nome = ehVoce ? t('{{nome}} (você)', { nome: membro.nome }) : membro.nome
  const papel = t(NOME_DO_PAPEL[membro.papel])
  const ministerios = resumoDosMinisterios(membro.ministerios, 2, t)
  const estado = t(NOME_DO_ESTADO_DO_VINCULO[membro.estado])
  const falado = [
    nome,
    papel,
    ministerios ? t('Ministérios: {{ministerios}}', { ministerios }) : null,
    membro.estado !== 'ativo' ? estado : null,
    oracao ? t('Equipe de oração') : null,
    membro.criador ? t('Criador da plataforma') : null,
  ]
    .filter(Boolean)
    .join('. ')

  return (
    <LinhaDeLista
      key={membro.vinculoId}
      avatar={{
        nome: membro.nome,
        dados: { ...(membro.avatar ?? {}), foto: fotoDoMembro(comunidadeId, membro) },
      }}
      titulo={nome}
      {...(ministerios ? { descricao: ministerios } : {})}
      extra={
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: ESPACO.e4,
            flexShrink: 1,
          }}
        >
          <Chip texto={papel} tom={CHIP_DO_PAPEL[membro.papel].tom} />
          {membro.estado !== 'ativo' ? (
            <Chip texto={estado} tom={CHIP_DO_ESTADO_DO_VINCULO[membro.estado].tom} />
          ) : null}
          {oracao ? <Chip texto={t('Oração')} tom="quente" /> : null}
        </View>
      }
      rotuloAcessivel={
        aoPressionar ? t('{{falado}}. Abrir para mudar papel ou situação', { falado }) : falado
      }
      {...(aoPressionar ? { aoPressionar } : {})}
    />
  )
}

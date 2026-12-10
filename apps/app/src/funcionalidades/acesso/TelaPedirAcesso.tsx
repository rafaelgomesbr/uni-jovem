import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'

import { NOME_DO_APP } from '@/constantes'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { AvisoDeFalha } from '@/ui/Falha'
import { useConfirmarDescarte, useTravaDeEnvio } from '@/ui/navegacao'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { MAXIMO_DO_RECADO_DE_ACESSO, usePedirAcesso } from './consultas'

/**
 * "Pedir acesso" (ADR 0013), rota `/pedir-acesso`: a igreja, a cidade, o WhatsApp (opcional) e um
 * recado (opcional). Nome e e-mail são os da conta. Depois do envio, a pessoa vê o que acontece
 * agora e volta ao Início; a situação fica em "Levar para a minha igreja". Sem preço nem
 * pagamento aqui (regra das lojas).
 */
export function TelaPedirAcesso() {
  const { t } = useIdioma()
  const { conta } = useSessao()
  const [igreja, setIgreja] = useState('')
  const [cidade, setCidade] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [recado, setRecado] = useState('')
  const [tentou, setTentou] = useState(false)
  const trava = useTravaDeEnvio()
  const pedir = usePedirAcesso()
  const liberarSaida = useConfirmarDescarte(
    !pedir.isSuccess && [igreja, cidade, whatsapp, recado].some((v) => v.trim().length > 0),
  )
  const faltaIgreja = igreja.trim().length < 2
  const faltaCidade = cidade.trim().length < 2

  function enviar() {
    setTentou(true)
    if (faltaIgreja || faltaCidade || !trava.pegar()) return
    pedir.mutate(
      {
        igreja: igreja.trim(),
        cidade: cidade.trim(),
        ...(whatsapp.trim() ? { whatsapp: whatsapp.trim() } : {}),
        ...(recado.trim() ? { recado: recado.trim() } : {}),
      },
      { onSettled: () => trava.soltar() },
    )
  }

  if (pedir.isSuccess) {
    return (
      <Tela pilha titulo={t('Pedido enviado')}>
        <Cartao
          variante="momento"
          pose="nascendo"
          etiqueta={t('Aguardando a nossa resposta')}
          titulo={pedir.data.pedido.igreja}
          acoes={
            <Botao
              titulo={t('Voltar para o início')}
              aoPressionar={() => {
                liberarSaida()
                router.replace('/')
              }}
            />
          }
        >
          <Texto variante="corpo" cor="textoSuave">
            {t(
              'Recebemos o seu pedido. A equipe do {{app}} vai falar com você pelo e-mail da sua conta ou pelo WhatsApp, se você informou.',
              { app: NOME_DO_APP },
            )}
          </Texto>
        </Cartao>
      </Tela>
    )
  }

  return (
    <Tela
      pilha
      titulo={t('Pedir acesso')}
      descricao={t('Conte qual é a sua igreja. A equipe do {{app}} fala com você.', {
        app: NOME_DO_APP,
      })}
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={t('Enviar pedido')}
            tamanho="grande"
            carregando={pedir.isPending}
            aoPressionar={enviar}
          />
        </BarraDeAcao>
      }
    >
      <RolarAoTopoQuando pedido={pedir.isError ? pedir.submittedAt : 0} />
      {pedir.error ? (
        <AvisoDeFalha erro={pedir.error} titulo={t('O pedido não foi enviado')} />
      ) : null}
      <CartaoDeVidro opaco intervalo={ESPACO.e8}>
        <Campo
          rotulo={t('Nome da igreja')}
          value={igreja}
          onChangeText={setIgreja}
          maxLength={120}
          erro={tentou && faltaIgreja ? t('Escreva o nome da igreja.') : null}
        />
        <Campo
          rotulo={t('Cidade e estado')}
          value={cidade}
          onChangeText={setCidade}
          maxLength={80}
          erro={tentou && faltaCidade ? t('Escreva a cidade.') : null}
        />
        <Campo
          rotulo={t('WhatsApp')}
          opcional
          ajuda={t('Com DDD. Usamos só para responder a este pedido.')}
          value={whatsapp}
          onChangeText={setWhatsapp}
          keyboardType="phone-pad"
          autoComplete="tel"
          maxLength={30}
        />
        <Campo
          rotulo={t('Quer contar algo sobre a sua igreja?')}
          opcional
          value={recado}
          onChangeText={setRecado}
          multiline
          maxLength={MAXIMO_DO_RECADO_DE_ACESSO}
          mostrarContador
        />
      </CartaoDeVidro>
      {conta ? (
        <Texto variante="meta" cor="textoSuave">
          {t('Vai com o nome e o e-mail da sua conta: {{nome}}, {{email}}.', {
            nome: conta.nome,
            email: conta.email,
          })}
        </Texto>
      ) : null}
    </Tela>
  )
}

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router, Stack } from 'expo-router'
import { useRef, useState } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { Conta } from '@/servicos/contrato'
import type { AniversarioDaConta } from '@/servicos/contratoDaFrequencia'
import { mensagemDoErro } from '@/servicos/erros'
import { normalizarWhatsApp } from '@/utilidades/formatos'
import { Aviso } from '@/ui/Aviso'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { Campo } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { LinhaDeLista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { mostrarToast } from '@/ui/Toast'
import { confirmarAgora, haDesfazerPendente, mostrarDesfazer } from '@/ui/ToastComDesfazer'

import {
  aniversarioCompleto,
  aniversarioMudou,
  rascunhoDe,
  SecaoDoAniversario,
} from '../aniversario/SecaoDoAniversario'
import { invalidarAniversariantesDeTodas } from '../frequencia/consultas'
import { EscolhaDeImagem } from './EscolhaDeImagem'
import { fotoDaConta, useFotoDePerfil } from './imagens'

/**
 * Rota `/editar-perfil` ("Seus dados", 3.6.4): a foto de perfil (D33), nome e
 * WhatsApp com "Salvar" no cabeçalho, o aniversário (F23, só com a API que já o conhece) e o
 * e-mail, que é o da entrada e não muda aqui.
 */
export function TelaEditarPerfil() {
  const { conta } = useSessao()
  const { t } = useIdioma()
  if (!conta)
    return (
      <Tela pilha titulo={t('Editar perfil')}>
        {null}
      </Tela>
    )
  return <DadosDaConta conta={conta} />
}

export function DadosDaConta({ conta }: { conta: Conta }) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const [nome, setNome] = useState(conta.nome)
  const [whatsapp, setWhatsapp] = useState(conta.whatsapp ?? '')
  const [erros, setErros] = useState<{ nome?: string; whatsapp?: string; aniversario?: string }>({})
  const foto = useFotoDePerfil()
  // `undefined`: API anterior ao aniversário. A seção só aparece quando a API já o conhece.
  const comAniversario = conta.aniversario !== undefined
  // "Tirar meu aniversário" pedido e ainda no prazo do Desfazer (ou indo): a tela já mostra sem.
  const [tirando, setTirando] = useState(false)
  const aniversarioSalvo = tirando ? null : (conta.aniversario ?? null)
  const [aniversario, setAniversario] = useState(() => rascunhoDe(conta.aniversario))
  // O envio do "tirar" em curso: um Salvar logo depois espera por ele (a ordem dos PATCH importa).
  const tirada = useRef<Promise<unknown> | null>(null)

  // O aniversário mudou: os aniversariantes de todas as comunidades voltam do servidor.
  const relerAConta = () =>
    Promise.all([
      consultas.invalidateQueries({ queryKey: CHAVES.eu }),
      invalidarAniversariantesDeTodas(consultas),
    ])

  const salvar = useMutation({
    mutationFn: async (corpo: {
      nome?: string
      whatsapp?: string | null
      aniversario?: AniversarioDaConta | null
    }) => {
      if (tirada.current) await tirada.current.catch(() => undefined)
      return api.patch('/api/v1/eu', corpo)
    },
    onSuccess: (_r, corpo) => {
      mostrarToast({ texto: t('Dados salvos') })
      return corpo.aniversario !== undefined
        ? relerAConta()
        : consultas.invalidateQueries({ queryKey: CHAVES.eu })
    },
  })

  /** Tira na tela já; o PATCH vai quando o Desfazer acaba. Desfazer devolve o que havia. */
  function tirarAniversario() {
    const antes = aniversario
    setTirando(true)
    setAniversario(rascunhoDe(null))
    const devolver = () => {
      setTirando(false)
      setAniversario(antes)
    }
    mostrarDesfazer({
      texto: t('Tirando seu aniversário. Ninguém mais vai ver.'),
      textoDaFalha: t('Não deu para tirar o aniversário. Toque em Tentar de novo.'),
      aoDesfazer: devolver,
      aoFalhar: devolver,
      aoConfirmar: () => {
        const envio = (async () => {
          await api.patch('/api/v1/eu', { aniversario: null })
          await relerAConta()
          setTirando(false)
        })()
        tirada.current = envio
        return envio
      },
    })
  }

  // Vazio remove o WhatsApp; preenchido precisa virar o formato +55...
  const whatsappNormalizado = whatsapp.trim() ? normalizarWhatsApp(whatsapp) : null
  const whatsappInvalido = whatsapp.trim() !== '' && !whatsappNormalizado
  const mudouNome = nome.trim() !== conta.nome
  const mudouWhatsapp = whatsappInvalido || whatsappNormalizado !== conta.whatsapp
  const mudouAniversario = comAniversario && aniversarioMudou(aniversario, aniversarioSalvo)
  const aniversarioPronto = aniversarioCompleto(aniversario)

  function enviar() {
    const novos: { nome?: string; whatsapp?: string; aniversario?: string } = {}
    if (!nome.trim()) novos.nome = t('Informe seu nome.')
    if (whatsappInvalido) {
      novos.whatsapp = t('Informe o WhatsApp com DDD, por exemplo (11) 91234-5678.')
    }
    if (mudouAniversario && !aniversarioPronto) {
      novos.aniversario = t('Escolha também o dia do aniversário.')
    }
    setErros(novos)
    if (novos.nome || novos.whatsapp || novos.aniversario) return
    // Um "tirar" ainda no prazo do Desfazer vai antes: o Salvar vem depois dele.
    if (tirando && haDesfazerPendente()) confirmarAgora()
    salvar.mutate({
      ...(mudouNome ? { nome: nome.trim() } : {}),
      ...(mudouWhatsapp ? { whatsapp: whatsappNormalizado } : {}),
      ...(mudouAniversario && aniversarioPronto ? { aniversario: aniversarioPronto } : {}),
    })
  }

  return (
    <Tela
      pilha
      titulo={t('Editar perfil')}
      acao={
        <BotaoDoCabecalho
          titulo={t('Salvar')}
          aoPressionar={enviar}
          carregando={salvar.isPending}
          desabilitado={!mudouNome && !mudouWhatsapp && !mudouAniversario}
          motivo={
            comAniversario
              ? t('Altere o nome, o WhatsApp ou o aniversário para salvar.')
              : t('Altere o nome ou o WhatsApp para salvar.')
          }
        />
      }
    >
      <Stack.Screen options={{ title: t('Editar perfil') }} />
      <EscolhaDeImagem
        nome={conta.nome}
        foto={fotoDaConta(conta)}
        avatar={conta.avatar ?? null}
        proprio
        mutacoes={foto}
        textos={{
          titulo: t('Foto de perfil'),
          descricao: t('Aparece para as pessoas das suas comunidades.'),
          remover: t('Remover foto'),
          perguntaDeRemover: t('Remover a foto?'),
          consequenciaDeRemover: t('No lugar dela volta o seu avatar de ícone e cor.'),
          trocada: t('Foto atualizada'),
          removida: t('Foto removida'),
        }}
        alternativa={{
          titulo: t('Usar ícone e cor'),
          aoPressionar: () => router.push('/escolher-avatar'),
        }}
      />
      <CartaoDeVidro sobrancelha={t('Seus dados')} opaco intervalo={ESPACO.e16}>
        <Campo
          rotulo={t('Nome')}
          value={nome}
          onChangeText={setNome}
          erro={erros.nome ?? null}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
        />
        <Campo
          rotulo="WhatsApp"
          opcional
          ajuda={t('Com DDD. Deixe em branco para remover.')}
          exemplo="(11) 91234-5678"
          value={whatsapp}
          onChangeText={setWhatsapp}
          erro={erros.whatsapp ?? null}
          keyboardType="phone-pad"
          inputMode="tel"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
        {salvar.error ? (
          <Aviso tipo="erro" titulo={t('Não deu para salvar')} anunciar>
            {mensagemDoErro(salvar.error)}
          </Aviso>
        ) : null}
      </CartaoDeVidro>
      {comAniversario ? (
        <SecaoDoAniversario
          rascunho={aniversario}
          aoMudar={(r) => {
            setAniversario(r)
            if (erros.aniversario) setErros({ ...erros, aniversario: undefined })
          }}
          salvo={aniversarioSalvo}
          erro={erros.aniversario ?? null}
          aoTirar={tirarAniversario}
        />
      ) : null}
      <CartaoDeVidro lista>
        <LinhaDeLista
          icone="email"
          titulo={t('E-mail')}
          descricao={t('{{email}}. É o e-mail com que você entra; não muda por aqui.', {
            email: conta.email,
          })}
        />
      </CartaoDeVidro>
    </Tela>
  )
}

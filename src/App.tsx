import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Loader2, MapPin } from 'lucide-react';
import { ChatComposer } from './components/ChatComposer';
import { ChatHeader } from './components/ChatHeader';
import { ChatMessageBubble } from './components/ChatMessageBubble';
import { TechnicalPanel } from './components/TechnicalPanel';
import type { ChatApiResponse, MensagemChat } from './types/chat';

const SUGESTOES_RAPIDAS = [
  'Qual o endereço do CEP 01001-000?',
  'Qual é o CEP da Avenida Paulista, em São Paulo?',
  'Qual é o CEP do bairro Centro, em Fortaleza?',
  'Qual é o CEP de São Paulo?',
  'Consultar CEP 12345-67',
];

const PALAVRAS_CHAVE_LOGRADOURO_CLIENTE =
  /\b(?:rua|r\.|avenida|av\.|ave\.|alameda|travessa|tv\.|pra[çc]a|p[çc]\.|estrada|rodovia|rod\.|largo|viela|beco|quadra|ladeira|servid[ãa]o|marginal)\b/i;

function pareceLocalizacaoComNumeroDeRuaCliente(mensagem: string): boolean {
  const texto = (mensagem || '').trim();
  if (!texto) return false;
  if (/\bcep\b\s*(?:[:=]|é|de|n[úu]mero)?\s*\d/i.test(texto)) return false;
  if (/\b\d{4,5}\s*-\s*\d{1,3}\b/.test(texto)) return false;
  const ehPerguntaDigitos =
    /\b\d{1,2}\s+(?:[úu]ltimos?|primeiros?|d[íi]gitos?|n[úu]meros?|algarismos?|caracteres?)\b/i.test(
      texto
    );
  if (!PALAVRAS_CHAVE_LOGRADOURO_CLIENTE.test(texto) && !ehPerguntaDigitos) return false;
  const digitos = texto.replace(/\D/g, '');
  return digitos.length >= 1 && digitos.length <= 5;
}

function formatarHoraAtual(): string {
  return new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function criarMensagemInicial(): MensagemChat {
  return {
    id: 'boas-vindas',
    autor: 'assistente',
    texto:
      'Olá! Sou o Assistente Inteligente de Consulta de CEP. Você pode informar um CEP de 8 dígitos para ver o endereço ou perguntar por uma rua, avenida, bairro ou cidade para localizar o CEP correspondente.',
    horario: formatarHoraAtual(),
  };
}

export default function App() {
  const [mensagens, setMensagens] = useState<MensagemChat[]>(() => [criarMensagemInicial()]);
  const [carregando, setCarregando] = useState(false);
  const [abaAtivaMobile, setAbaAtivaMobile] = useState<'chat' | 'tecnico'>('chat');
  const [mensagemInspecionadaId, setMensagemInspecionadaId] = useState<string | null>(null);

  const fimDoChatRef = useRef<HTMLDivElement | null>(null);
  const enviandoRef = useRef(false);
  const mensagensRef = useRef(mensagens);
  mensagensRef.current = mensagens;

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      fimDoChatRef.current?.scrollIntoView({
        behavior: mensagensRef.current.length > 24 ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [mensagens.length, carregando]);

  const historicoRastreamentos = useMemo(() => {
    return mensagens
      .filter((m): m is MensagemChat & { rastreamento: NonNullable<MensagemChat['rastreamento']> } =>
        Boolean(m.rastreamento)
      )
      .map((m) => ({
        id: m.id,
        titulo: m.rastreamento.cepIdentificado
          ? m.rastreamento.cepIdentificado
          : m.rastreamento.categoriaResultado === 'cep_invalido'
            ? 'Inválido'
            : m.rastreamento.modoConsulta === 'localizacao_para_cep'
              ? 'Localização'
              : 'Pergunta',
        rastreamento: m.rastreamento,
      }));
  }, [mensagens]);

  const rastreamentoSelecionado = useMemo(() => {
    if (historicoRastreamentos.length === 0) return null;
    if (mensagemInspecionadaId) {
      const encontrado = historicoRastreamentos.find((item) => item.id === mensagemInspecionadaId);
      if (encontrado) return encontrado.rastreamento;
    }
    return historicoRastreamentos[historicoRastreamentos.length - 1].rastreamento;
  }, [historicoRastreamentos, mensagemInspecionadaId]);

  const idSelecionadoEfetivo = useMemo(() => {
    if (historicoRastreamentos.length === 0) return null;
    if (
      mensagemInspecionadaId &&
      historicoRastreamentos.some((item) => item.id === mensagemInspecionadaId)
    ) {
      return mensagemInspecionadaId;
    }
    return historicoRastreamentos[historicoRastreamentos.length - 1].id;
  }, [historicoRastreamentos, mensagemInspecionadaId]);

  const enviarMensagem = useCallback(async (textoUsuario: string) => {
    if (enviandoRef.current) return;
    enviandoRef.current = true;

    const idUsuario = `usr-${Date.now()}`;
    const novaMensagemUsuario: MensagemChat = {
      id: idUsuario,
      autor: 'usuario',
      texto: textoUsuario,
      horario: formatarHoraAtual(),
    };

    // 1. Antes de qualquer requisição ao servidor, extrair somente os números da mensagem
    const digitosExtraidos = textoUsuario.replace(/\D/g, '');
    const ehEnderecoComNumero = pareceLocalizacaoComNumeroDeRuaCliente(textoUsuario);

    // 2. Se houver números na mensagem (que não seja número predial de endereço), exigir 8 dígitos
    if (digitosExtraidos.length > 0 && digitosExtraidos.length !== 8 && !ehEnderecoComNumero) {
      const idAssistente = `ast-${Date.now() + 1}`;
      const textoErroCep = 'CEP inválido. Digite um CEP com exatamente 8 números.';
      const motivoValidacao = `Validação prévia no navegador: foram extraídos ${digitosExtraidos.length} dígito(s) numérico(s) ("${digitosExtraidos}"), mas um CEP válido exige exatamente 8 números.`;

      const mensagemCepInvalido: MensagemChat = {
        id: idAssistente,
        autor: 'assistente',
        texto: textoErroCep,
        horario: formatarHoraAtual(),
        endereco: null,
        enderecos: [],
        erro: true,
        rastreamento: {
          perguntaRecebida: textoUsuario,
          validacaoOcorreu: true,
          origemValidacao: 'cliente',
          algumaApiConsultada: false,
          apisConsultadas: [],
          modoConsulta: 'cep_para_endereco',
          digitosExtraidos,
          tipoEntrada: 'cep_invalido',
          cepIdentificado: digitosExtraidos,
          cepValido: false,
          motivoValidacaoCep: motivoValidacao,
          localizacaoIdentificada: null,
          totalResultadosViaCep: 0,
          apiConsultada: null,
          statusConsulta: 'nao_consultada',
          httpStatus: null,
          tempoRespostaMs: null,
          dadosRetornados: null,
          statusGemini: 'nao_utilizado',
          erroGemini: null,
          tentativasGemini: 0,
          tempoGeminiMs: null,
          categoriaResultado: 'cep_invalido',
          etapasExecutadas: [
            {
              ordem: 1,
              nome: 'Extração e validação prévia no navegador',
              status: 'erro',
              detalhe: motivoValidacao,
            },
            {
              ordem: 2,
              nome: 'Requisição ao servidor e ViaCEP',
              status: 'ignorado',
              detalhe:
                'Processamento interrompido antes de qualquer chamada ao servidor ou à API ViaCEP.',
            },
            {
              ordem: 3,
              nome: 'Organização da resposta (Google Gemini)',
              status: 'ignorado',
              detalhe: 'Não consultado: CEP reprovado na validação numérica inicial.',
            },
          ],
          respostaFinalGemini: textoErroCep,
          timestamp: new Date().toISOString(),
        },
      };

      setMensagens((prev) => [...prev, novaMensagemUsuario, mensagemCepInvalido]);
      setMensagemInspecionadaId(idAssistente);
      enviandoRef.current = false;
      return;
    }

    const historicoParaApi = mensagensRef.current
      .filter((m) => m.id !== 'boas-vindas')
      .slice(-4)
      .map((m) => ({
        autor: m.autor,
        texto: m.texto.length > 320 ? `${m.texto.slice(0, 319)}…` : m.texto,
      }));

    setMensagens((prev) => [...prev, novaMensagemUsuario]);
    setCarregando(true);

    const controller = new AbortController();
    const timeoutClienteId = window.setTimeout(() => controller.abort(), 15000);

    try {
      const respostaHttp = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mensagem: textoUsuario,
          historico: historicoParaApi,
        }),
        signal: controller.signal,
      });

      let dados: ChatApiResponse | null = null;
      try {
        dados = (await respostaHttp.json()) as ChatApiResponse;
      } catch {
        dados = null;
      }

      const idAssistente = `ast-${Date.now()}`;

      if (!respostaHttp.ok || !dados) {
        const mensagemServidor =
          dados?.resposta ||
          `Erro no servidor ao processar a solicitação (HTTP ${respostaHttp.status}). Tente novamente em instantes.`;

        const mensagemErroServidor: MensagemChat = {
          id: idAssistente,
          autor: 'assistente',
          texto: mensagemServidor,
          horario: formatarHoraAtual(),
          endereco: null,
          enderecos: [],
          erro: true,
          rastreamento: dados?.rastreamento ?? {
            perguntaRecebida: textoUsuario,
            validacaoOcorreu: true,
            origemValidacao: 'cliente',
            algumaApiConsultada: false,
            apisConsultadas: ['Servidor (/api/chat)'],
            modoConsulta: digitosExtraidos.length === 8 ? 'cep_para_endereco' : 'pergunta_geral',
            digitosExtraidos,
            tipoEntrada: digitosExtraidos.length === 8 ? 'cep_valido' : 'sem_cep',
            cepIdentificado: digitosExtraidos.length === 8 ? digitosExtraidos : null,
            cepValido: digitosExtraidos.length === 8,
            motivoValidacaoCep:
              digitosExtraidos.length === 8
                ? `CEP "${digitosExtraidos}" validado com 8 dígitos no navegador.`
                : 'Nenhum dígito de CEP informado na mensagem.',
            localizacaoIdentificada: null,
            totalResultadosViaCep: 0,
            apiConsultada: '/api/chat',
            statusConsulta: 'nao_consultada',
            httpStatus: respostaHttp.status,
            tempoRespostaMs: null,
            dadosRetornados: { erroHttp: respostaHttp.status },
            statusGemini: 'nao_utilizado',
            erroGemini: `Servidor retornou HTTP ${respostaHttp.status}.`,
            tentativasGemini: 0,
            tempoGeminiMs: null,
            categoriaResultado: 'erro_servidor',
            etapasExecutadas: [
              {
                ordem: 1,
                nome: 'Validação prévia no navegador',
                status: 'sucesso',
                detalhe:
                  digitosExtraidos.length === 8
                    ? `CEP "${digitosExtraidos}" validado com 8 dígitos.`
                    : 'Pergunta geral sem CEP numérico.',
              },
              {
                ordem: 2,
                nome: 'Processamento no servidor',
                status: 'erro',
                detalhe: `O servidor respondeu com erro HTTP ${respostaHttp.status}.`,
              },
            ],
            respostaFinalGemini: mensagemServidor,
            timestamp: new Date().toISOString(),
          },
        };

        setMensagens((prev) => [...prev, mensagemErroServidor]);
        setMensagemInspecionadaId(idAssistente);
        return;
      }

      const mensagemAssistente: MensagemChat = {
        id: idAssistente,
        autor: 'assistente',
        texto:
          dados.resposta ||
          'Não foi possível obter uma resposta do servidor. Tente novamente em instantes.',
        horario: formatarHoraAtual(),
        endereco: dados.endereco ?? null,
        enderecos: dados.enderecos ?? [],
        rastreamento: dados.rastreamento,
        erro: !dados.sucesso,
      };

      setMensagens((prev) => [...prev, mensagemAssistente]);
      if (dados.rastreamento) {
        setMensagemInspecionadaId(idAssistente);
      }
    } catch (erroRede) {
      const idErro = `err-${Date.now()}`;
      const ehTimeoutCliente = erroRede instanceof DOMException && erroRede.name === 'AbortError';
      const textoErroConexao = ehTimeoutCliente
        ? 'O serviço demorou além do esperado para responder. Tente novamente em instantes.'
        : 'Não foi possível acessar o serviço no momento. Verifique sua conexão com a internet e tente novamente.';

      setMensagens((prev) => [
        ...prev,
        {
          id: idErro,
          autor: 'assistente',
          texto: textoErroConexao,
          horario: formatarHoraAtual(),
          erro: true,
          rastreamento: {
            perguntaRecebida: textoUsuario,
            validacaoOcorreu: true,
            origemValidacao: 'cliente',
            algumaApiConsultada: false,
            apisConsultadas: [],
            modoConsulta: digitosExtraidos.length === 8 ? 'cep_para_endereco' : 'pergunta_geral',
            digitosExtraidos,
            tipoEntrada: digitosExtraidos.length === 8 ? 'cep_valido' : 'sem_cep',
            cepIdentificado: digitosExtraidos.length === 8 ? digitosExtraidos : null,
            cepValido: digitosExtraidos.length === 8,
            motivoValidacaoCep:
              digitosExtraidos.length === 8
                ? `CEP "${digitosExtraidos}" validado com 8 dígitos no navegador.`
                : 'Pergunta geral sem dígitos de CEP.',
            localizacaoIdentificada: null,
            totalResultadosViaCep: 0,
            apiConsultada: '/api/chat',
            statusConsulta: 'erro_conexao',
            httpStatus: null,
            tempoRespostaMs: null,
            dadosRetornados: { erroConexao: ehTimeoutCliente ? 'Timeout no cliente (15s)' : 'Falha ao acessar /api/chat' },
            statusGemini: 'nao_utilizado',
            erroGemini: null,
            tentativasGemini: 0,
            tempoGeminiMs: null,
            categoriaResultado: 'erro_conexao',
            etapasExecutadas: [
              {
                ordem: 1,
                nome: 'Validação prévia no navegador',
                status: 'sucesso',
                detalhe:
                  digitosExtraidos.length === 8
                    ? `CEP "${digitosExtraidos}" validado com 8 dígitos.`
                    : 'Pergunta geral encaminhada ao servidor.',
              },
              {
                ordem: 2,
                nome: 'Comunicação com o servidor',
                status: 'erro',
                detalhe: ehTimeoutCliente
                  ? 'Tempo limite de espera excedido no navegador.'
                  : 'Não foi possível acessar o serviço devido a falha de conexão.',
              },
            ],
            respostaFinalGemini: textoErroConexao,
            timestamp: new Date().toISOString(),
          },
        },
      ]);
      setMensagemInspecionadaId(idErro);
    } finally {
      window.clearTimeout(timeoutClienteId);
      enviandoRef.current = false;
      setCarregando(false);
    }
  }, []);

  const handleNovaConversa = useCallback(() => {
    setMensagens([criarMensagemInicial()]);
    setMensagemInspecionadaId(null);
    setAbaAtivaMobile('chat');
  }, []);

  const handleInspecionarMensagem = useCallback((mensagem: MensagemChat) => {
    setMensagemInspecionadaId(mensagem.id);
    setAbaAtivaMobile('tecnico');
  }, []);

  const handleVoltarAoChat = useCallback(() => {
    setAbaAtivaMobile('chat');
  }, []);

  const apenasBoasVindas = mensagens.length === 1;

  return (
    <div className="h-dvh flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      <ChatHeader
        abaAtiva={abaAtivaMobile}
        onTrocarAba={setAbaAtivaMobile}
        onNovaConversa={handleNovaConversa}
        possuiRastreamento={historicoRastreamentos.length > 0}
      />

      <main className="flex-1 min-h-0 max-w-7xl w-full mx-auto lg:grid lg:grid-cols-12 overflow-hidden">
        {/* Coluna principal do Chat */}
        <section
          aria-label="Conversa com o assistente"
          className={`lg:col-span-7 h-full flex flex-col min-h-0 bg-slate-50 ${
            abaAtivaMobile === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-4">
            {mensagens.map((msg) => (
              <ChatMessageBubble
                key={msg.id}
                mensagem={msg}
                selecionadaParaInspecao={msg.id === idSelecionadoEfetivo}
                onInspecionar={handleInspecionarMensagem}
              />
            ))}

            {/* Sugestões de consulta rápida para facilitar uso no celular */}
            {apenasBoasVindas && !carregando && (
              <div className="pl-9 pt-1">
                <p className="text-xs font-semibold text-slate-500 mb-2">
                  Exemplos para testar agora:
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUGESTOES_RAPIDAS.map((sugestao) => (
                    <button
                      key={sugestao}
                      type="button"
                      onClick={() => enviarMensagem(sugestao)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-200 text-xs sm:text-sm font-medium text-left transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                      <span>{sugestao}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Indicador de carregamento */}
            {carregando && (
              <div className="flex justify-start items-end gap-2" role="status" aria-live="polite">
                <div
                  className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3 shadow-xs flex items-center gap-2.5 text-sm text-slate-600">
                  <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" aria-hidden="true" />
                  <span>Analisando solicitação, consultando ViaCEP e organizando resposta...</span>
                </div>
              </div>
            )}

            <div ref={fimDoChatRef} />
          </div>

          <ChatComposer onEnviar={enviarMensagem} carregando={carregando} />
        </section>

        {/* Coluna da Área Técnica de Demonstração */}
        <section
          aria-label="Demonstração técnica"
          className={`lg:col-span-5 h-full min-h-0 ${
            abaAtivaMobile === 'tecnico' ? 'block' : 'hidden lg:block'
          }`}
        >
          <TechnicalPanel
            rastreamento={rastreamentoSelecionado}
            historicoRastreamentos={historicoRastreamentos}
            mensagemSelecionadaId={idSelecionadoEfetivo}
            onSelecionarMensagem={setMensagemInspecionadaId}
            onVoltarAoChat={handleVoltarAoChat}
          />
        </section>
      </main>
    </div>
  );
}

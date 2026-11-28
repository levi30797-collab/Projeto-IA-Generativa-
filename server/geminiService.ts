import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { UFS_BRASIL, expandirAbreviacoesLogradouro } from './locationService.ts';
import type {
  EscopoLocalizacaoIncompleta,
  LocalizacaoIdentificada,
  ModoConsulta,
  ResultadoViaCep,
  StatusGemini,
} from './types.ts';
import { formatarCepVisual, type ValidacaoCep } from './viaCepService.ts';

const GEMINI_MODEL = 'gemini-3.1-flash-lite';

const GEMINI_MAX_TENTATIVAS_PADRAO = 2;
const GEMINI_MAX_TENTATIVAS_429 = 2;
const GEMINI_INTERVALOS_PROGRESSIVOS_MS = [450, 1000];
const GEMINI_TIMEOUT_POR_TENTATIVA_MS = 5500;
const GEMINI_TEMPO_MAXIMO_TOTAL_MS = 9500;
const GEMINI_MAX_ESPERA_RETRY_MS = 2500;

const CACHE_GEMINI_TTL_MS = 10 * 60 * 1000;
const CACHE_GEMINI_MAX_ITENS = 150;

export interface ResultadoOrganizacaoGemini {
  texto: string;
  statusGemini: StatusGemini;
  erroGemini: string | null;
  tentativas: number;
  tempoMs: number;
  cacheHit?: boolean;
}

export interface ResultadoInterpretacaoLocalizacaoGemini {
  sucesso: boolean;
  modoConsulta: ModoConsulta;
  localizacao: LocalizacaoIdentificada | null;
  respostaGeralDireta?: string | null;
  statusGemini: StatusGemini;
  erroGemini: string | null;
  tentativas: number;
  tempoMs: number;
}

export interface OpcoesRetentativaGemini {
  maxTentativas?: number;
  maxTentativas429?: number;
  intervalosMs?: number[];
  timeoutPorTentativaMs?: number;
  tempoMaximoTotalMs?: number;
}

interface EntradaCacheGemini {
  expiraEm: number;
  resultado: ResultadoOrganizacaoGemini;
}

// Singleton de cliente para evitar recriação repetida do SDK por requisição
let clienteGeminiCache: { apiKey: string; instancia: GoogleGenAI } | null = null;

// Cache em memória limitado para respostas bem-sucedidas do Gemini
const cacheRespostasGemini = new Map<string, EntradaCacheGemini>();

// Deduplicação em memória apenas para requisições idênticas simultâneas (in-flight)
const requisicoesEmAndamento = new Map<string, Promise<ResultadoOrganizacaoGemini>>();

function criarClienteGemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY_MISSING: A chave GEMINI_API_KEY não está configurada no servidor.'
    );
  }

  if (clienteGeminiCache && clienteGeminiCache.apiKey === apiKey) {
    return clienteGeminiCache.instancia;
  }

  const instancia = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  clienteGeminiCache = { apiKey, instancia };
  return instancia;
}

function obterDoCacheGemini(chave: string): ResultadoOrganizacaoGemini | null {
  const entrada = cacheRespostasGemini.get(chave);
  if (!entrada) return null;

  if (Date.now() > entrada.expiraEm) {
    cacheRespostasGemini.delete(chave);
    return null;
  }

  cacheRespostasGemini.delete(chave);
  cacheRespostasGemini.set(chave, entrada);

  return {
    ...entrada.resultado,
    tentativas: 0,
    tempoMs: 0,
    cacheHit: true,
  };
}

function salvarNoCacheGemini(chave: string, resultado: ResultadoOrganizacaoGemini): void {
  if (resultado.statusGemini !== 'sucesso') return;

  if (cacheRespostasGemini.size >= CACHE_GEMINI_MAX_ITENS && !cacheRespostasGemini.has(chave)) {
    const chaveMaisAntiga = cacheRespostasGemini.keys().next().value;
    if (chaveMaisAntiga !== undefined) {
      cacheRespostasGemini.delete(chaveMaisAntiga);
    }
  }

  cacheRespostasGemini.set(chave, {
    expiraEm: Date.now() + CACHE_GEMINI_TTL_MS,
    resultado: {
      ...resultado,
      cacheHit: false,
    },
  });
}

export function limparCacheGemini(): void {
  cacheRespostasGemini.clear();
}

function extrairStatusHttpErro(erro: unknown): number | null {
  if (typeof erro === 'object' && erro !== null) {
    const registro = erro as { status?: unknown; statusCode?: unknown; code?: unknown };
    if (typeof registro.status === 'number') return registro.status;
    if (typeof registro.statusCode === 'number') return registro.statusCode;
    if (typeof registro.code === 'number') return registro.code;
  }
  return null;
}

function serializarErroTexto(erro: unknown): string {
  if (erro instanceof Error) {
    const extra = erro as unknown as { details?: unknown; cause?: unknown };
    const partes = [erro.message];
    if (extra.details) partes.push(JSON.stringify(extra.details));
    if (extra.cause) partes.push(String(extra.cause));
    return partes.join(' ');
  }
  if (typeof erro === 'object' && erro !== null) {
    try {
      return JSON.stringify(erro);
    } catch {
      return String(erro);
    }
  }
  return String(erro);
}

/**
 * Extrai o tempo de espera sugerido pela API (ex: "retryDelay": "2s", "Please retry in 3.5s").
 */
export function extrairTempoEsperaApiMs(erro: unknown): number | null {
  const texto = serializarErroTexto(erro);

  const matchRetryDelayMs = texto.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)ms"/i);
  if (matchRetryDelayMs) {
    return Math.ceil(Number(matchRetryDelayMs[1]));
  }

  const matchRetryDelaySec = texto.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (matchRetryDelaySec) {
    return Math.ceil(Number(matchRetryDelaySec[1]) * 1000);
  }

  const matchPleaseRetry = texto.match(/retry\s+in\s+(\d+(?:\.\d+)?)\s*(ms|s|seconds?)/i);
  if (matchPleaseRetry) {
    const valor = Number(matchPleaseRetry[1]);
    const unidade = matchPleaseRetry[2].toLowerCase();
    return unidade === 'ms' ? Math.ceil(valor) : Math.ceil(valor * 1000);
  }

  if (typeof erro === 'object' && erro !== null) {
    const registro = erro as { retryAfterMs?: unknown };
    if (typeof registro.retryAfterMs === 'number' && registro.retryAfterMs > 0) {
      return Math.ceil(registro.retryAfterMs);
    }
  }

  return null;
}

export function ehCotaDefinitivamenteEsgotada(erro: unknown): boolean {
  const texto = serializarErroTexto(erro);
  const textoMinusculo = texto.toLowerCase();

  return (
    textoMinusculo.includes('perday') ||
    textoMinusculo.includes('per_day') ||
    textoMinusculo.includes('permonth') ||
    textoMinusculo.includes('per_month') ||
    textoMinusculo.includes('daily limit') ||
    textoMinusculo.includes('monthly limit') ||
    textoMinusculo.includes('cota diária') ||
    textoMinusculo.includes('cota mensal') ||
    textoMinusculo.includes('limit: 0') ||
    textoMinusculo.includes('quota_limit_value":"0"') ||
    textoMinusculo.includes('exceeded your current quota') ||
    textoMinusculo.includes('plan and billing')
  );
}

export function ehErro429OuLimiteRecursos(erro: unknown): boolean {
  const status = extrairStatusHttpErro(erro);
  const texto = serializarErroTexto(erro);
  const textoMinusculo = texto.toLowerCase();

  return (
    status === 429 ||
    texto.includes('429') ||
    texto.includes('RESOURCE_EXHAUSTED') ||
    textoMinusculo.includes('rate limit') ||
    textoMinusculo.includes('too many requests') ||
    textoMinusculo.includes('quota')
  );
}

export function ehErroTemporarioGemini(erro: unknown): boolean {
  if (ehCotaDefinitivamenteEsgotada(erro)) {
    return false;
  }

  const status = extrairStatusHttpErro(erro);
  if (status !== null) {
    if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
      return true;
    }
    if (status === 400 || status === 401 || status === 403 || status === 404) {
      return false;
    }
  }

  const texto = serializarErroTexto(erro);
  const textoMinusculo = texto.toLowerCase();

  if (
    texto.includes('GEMINI_API_KEY_MISSING') ||
    texto.includes('API_KEY_INVALID') ||
    texto.includes('PERMISSION_DENIED') ||
    texto.includes('INVALID_ARGUMENT')
  ) {
    return false;
  }

  return (
    texto.includes('503') ||
    texto.includes('429') ||
    texto.includes('500') ||
    texto.includes('502') ||
    texto.includes('504') ||
    texto.includes('UNAVAILABLE') ||
    texto.includes('RESOURCE_EXHAUSTED') ||
    texto.includes('INTERNAL') ||
    texto.includes('GEMINI_TIMEOUT') ||
    textoMinusculo.includes('overloaded') ||
    textoMinusculo.includes('service unavailable') ||
    textoMinusculo.includes('rate limit') ||
    textoMinusculo.includes('quota') ||
    textoMinusculo.includes('too many requests') ||
    textoMinusculo.includes('fetch failed') ||
    textoMinusculo.includes('econnreset') ||
    textoMinusculo.includes('econnrefused') ||
    textoMinusculo.includes('etimedout') ||
    textoMinusculo.includes('eai_again') ||
    textoMinusculo.includes('socket hang up') ||
    textoMinusculo.includes('timeout') ||
    textoMinusculo.includes('aborted')
  );
}

export function classificarErroGemini(erro: unknown): {
  statusGemini: 'limite_atingido' | 'cota_esgotada' | 'indisponivel';
  mensagemCurta: string;
} {
  if (ehCotaDefinitivamenteEsgotada(erro)) {
    return {
      statusGemini: 'cota_esgotada',
      mensagemCurta:
        'Cota diária ou mensal da API do Google Gemini esgotada (HTTP 429 / RESOURCE_EXHAUSTED).',
    };
  }

  if (ehErro429OuLimiteRecursos(erro)) {
    return {
      statusGemini: 'limite_atingido',
      mensagemCurta:
        'Limite temporário de requisições da API do Google Gemini atingido (HTTP 429 / RESOURCE_EXHAUSTED).',
    };
  }

  const status = extrairStatusHttpErro(erro);
  const texto = erro instanceof Error ? erro.message : String(erro);
  const textoMinusculo = texto.toLowerCase();

  if (texto.includes('GEMINI_API_KEY_MISSING')) {
    return {
      statusGemini: 'indisponivel',
      mensagemCurta: 'Chave da API Gemini não configurada no servidor.',
    };
  }

  if (texto.includes('GEMINI_TIMEOUT') || textoMinusculo.includes('timeout')) {
    return {
      statusGemini: 'indisponivel',
      mensagemCurta: 'Tempo limite excedido ao aguardar resposta da API do Google Gemini.',
    };
  }

  if (status === 503 || texto.includes('503') || texto.includes('UNAVAILABLE')) {
    return {
      statusGemini: 'indisponivel',
      mensagemCurta:
        'Serviço do Google Gemini temporariamente sobrecarregado ou indisponível (HTTP 503).',
    };
  }

  return {
    statusGemini: 'indisponivel',
    mensagemCurta: `API do Gemini temporariamente indisponível: ${texto}`,
  };
}

function aguardarComCancelamento(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function executarComTimeout<T>(
  tarefa: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const promessaTimeout = new Promise<never>((_resolve, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(new Error(`GEMINI_TIMEOUT: tentativa excedeu ${timeoutMs} ms.`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([tarefa(controller.signal), promessaTimeout]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

/**
 * Executa chamadas ao Gemini com timeout enxuto, backoff exponencial apenas quando necessário
 * e acionamento rápido de fallback para não prolongar a espera do usuário.
 */
export async function executarGeminiComRetentativa<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  opcoes?: OpcoesRetentativaGemini
): Promise<{ resultado: T; tentativas: number; tempoMs: number }> {
  const maxTentativasPadrao = opcoes?.maxTentativas ?? GEMINI_MAX_TENTATIVAS_PADRAO;
  const maxTentativas429 = opcoes?.maxTentativas429 ?? GEMINI_MAX_TENTATIVAS_429;
  const intervalosMs = opcoes?.intervalosMs ?? GEMINI_INTERVALOS_PROGRESSIVOS_MS;
  const timeoutPorTentativaMs =
    opcoes?.timeoutPorTentativaMs ?? GEMINI_TIMEOUT_POR_TENTATIVA_MS;
  const tempoMaximoTotalMs = opcoes?.tempoMaximoTotalMs ?? GEMINI_TEMPO_MAXIMO_TOTAL_MS;

  const inicio = Date.now();
  const prazoFinal = inicio + tempoMaximoTotalMs;
  let ultimoErro: unknown;
  let tentativasRealizadas = 0;

  for (let indice = 0; indice < maxTentativasPadrao; indice++) {
    const tempoRestante = prazoFinal - Date.now();
    if (tempoRestante <= 0) {
      throw ultimoErro ?? new Error('GEMINI_TIMEOUT: limite total de tempo excedido.');
    }

    const timeoutTentativaAtual = Math.min(timeoutPorTentativaMs, tempoRestante);
    tentativasRealizadas = indice + 1;

    try {
      const resultado = await executarComTimeout(fn, timeoutTentativaAtual);
      return {
        resultado,
        tentativas: tentativasRealizadas,
        tempoMs: Date.now() - inicio,
      };
    } catch (erro) {
      ultimoErro = erro;

      if (!ehErroTemporarioGemini(erro)) {
        break;
      }

      const limiteParaEsteErro = ehErro429OuLimiteRecursos(erro)
        ? Math.min(maxTentativasPadrao, maxTentativas429)
        : maxTentativasPadrao;

      if (tentativasRealizadas >= limiteParaEsteErro) {
        break;
      }

      const intervaloExponencial =
        intervalosMs[indice] ?? (intervalosMs[intervalosMs.length - 1] ?? 800) * Math.pow(2, indice);
      const jitter = Math.floor(Math.random() * 100);
      const tempoSugeridoApi = extrairTempoEsperaApiMs(erro);
      const esperaMs = tempoSugeridoApi
        ? Math.max(intervaloExponencial, tempoSugeridoApi)
        : intervaloExponencial + jitter;

      const restanteParaNovaTentativa = prazoFinal - Date.now();

      // Se a espera exceder o teto prático ou o orçamento restante, aciona fallback imediato
      if (esperaMs > GEMINI_MAX_ESPERA_RETRY_MS && !opcoes?.tempoMaximoTotalMs) {
        break;
      }
      if (restanteParaNovaTentativa <= esperaMs + 1000) {
        break;
      }

      await aguardarComCancelamento(esperaMs);
    }
  }

  const erroFinal = ultimoErro instanceof Error ? ultimoErro : new Error(String(ultimoErro));
  throw Object.assign(erroFinal, {
    tentativasRealizadas,
    tempoTotalMs: Date.now() - inicio,
  });
}

function truncarTexto(texto: string, limite: number): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  if (limpo.length <= limite) return limpo;
  return `${limpo.slice(0, limite - 1)}…`;
}

/**
 * Seleciona apenas as mensagens relevantes do histórico para manter continuidade
 * sem enviar contexto excessivo que aumenta a latência do Gemini.
 */
function construirHistoricoRelevante(
  historico: Array<{ autor: 'usuario' | 'assistente'; texto: string }> | undefined,
  modoConsulta: ModoConsulta,
  mensagemUsuario: string
): string {
  if (!historico || historico.length === 0) return '';

  // Consultas objetivas de CEP ou localização completa só precisam de histórico se parecerem referência curta
  if (modoConsulta !== 'pergunta_geral') {
    const ehReferenciaCurta =
      mensagemUsuario.trim().length < 36 ||
      /\b(?:ele|ela|dele|dela|esse|essa|disso|desse|mesmo|mesma|l[áa]|antes|anterior)\b/i.test(
        mensagemUsuario
      );
    if (!ehReferenciaCurta) {
      return '';
    }
    return historico
      .slice(-2)
      .map((item) => `${item.autor === 'usuario' ? 'U' : 'A'}: ${truncarTexto(item.texto, 180)}`)
      .join('\n');
  }

  // Perguntas abertas: manter até as 4 mensagens mais recentes resumidas
  return historico
    .slice(-4)
    .map((item) => `${item.autor === 'usuario' ? 'U' : 'A'}: ${truncarTexto(item.texto, 300)}`)
    .join('\n');
}

/**
 * Usa o Gemini 3.1 Flash-Lite para interpretar mensagens conversacionais ou ambíguas
 * de busca por localização (ex.: follow-ups usando histórico recente) e já responder
 * perguntas gerais em uma única chamada quando aplicável.
 */
export async function interpretarIntencaoLocalizacaoComGemini(params: {
  mensagemUsuario: string;
  historico?: Array<{ autor: 'usuario' | 'assistente'; texto: string }>;
}): Promise<ResultadoInterpretacaoLocalizacaoGemini> {
  const { mensagemUsuario, historico } = params;
  const inicio = Date.now();

  const contextoRecente = (historico ?? [])
    .slice(-4)
    .map((item) => `${item.autor === 'usuario' ? 'U' : 'A'}: ${truncarTexto(item.texto, 220)}`)
    .join('\n');

  const prompt = contextoRecente
    ? `Histórico:\n${contextoRecente}\n\nMensagem: "${mensagemUsuario}"`
    : `Mensagem: "${mensagemUsuario}"`;

  try {
    const ai = criarClienteGemini();
    const { resultado, tentativas, tempoMs } = await executarGeminiComRetentativa(
      (signal) =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            abortSignal: signal,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                intencao: {
                  type: Type.STRING,
                  description:
                    '"buscar_por_endereco" (cidade/UF e logradouro claros), "localizacao_incompleta" (local genérico/sem rua/sem cidade/sem UF) ou "pergunta_geral".',
                },
                escopoIncompleto: {
                  type: Type.STRING,
                  description:
                    '"nenhum", "somente_pais", "somente_estado", "somente_cidade", "bairro_sem_logradouro", "cidade_sem_uf", "sem_cidade" ou "sem_logradouro".',
                },
                uf: { type: Type.STRING },
                cidade: { type: Type.STRING },
                bairro: { type: Type.STRING },
                logradouro: { type: Type.STRING },
                numero: { type: Type.STRING },
                motivo: { type: Type.STRING },
                respostaGeral: {
                  type: Type.STRING,
                  description:
                    'Preencha em português claro APENAS se intencao="pergunta_geral" (caso contrário ""). Nunca invente CEPs.',
                },
              },
              required: [
                'intencao',
                'escopoIncompleto',
                'uf',
                'cidade',
                'bairro',
                'logradouro',
                'numero',
                'motivo',
                'respostaGeral',
              ],
            },
            systemInstruction:
              'Classifique a intenção de consulta de CEP no Brasil em JSON. Nunca invente logradouro, bairro ou CEP. Para cidade sem rua ou bairro sem rua, use intencao="localizacao_incompleta" e logradouro="". Expanda Av.->Avenida e R.->Rua. Se intencao="pergunta_geral", responda de forma útil e concisa em respostaGeral.',
          },
        })
    );

    const jsonTexto = (resultado.text ?? '{}').trim();
    const parsed = JSON.parse(jsonTexto) as {
      intencao?: string;
      escopoIncompleto?: string;
      uf?: string;
      cidade?: string;
      bairro?: string;
      logradouro?: string;
      numero?: string;
      motivo?: string;
      respostaGeral?: string;
    };

    if (parsed.intencao === 'pergunta_geral') {
      return {
        sucesso: true,
        modoConsulta: 'pergunta_geral',
        localizacao: null,
        respostaGeralDireta: (parsed.respostaGeral || '').trim() || null,
        statusGemini: 'sucesso',
        erroGemini: null,
        tentativas,
        tempoMs,
      };
    }

    const uf = (parsed.uf || '').trim().toUpperCase();
    const ufValida = UFS_BRASIL.has(uf) ? uf : null;
    const cidade = (parsed.cidade || '').trim() || null;
    const bairro = (parsed.bairro || '').trim() || null;
    const logradouroBruto = (parsed.logradouro || '').trim();
    const logradouro = logradouroBruto ? expandirAbreviacoesLogradouro(logradouroBruto) : null;
    const numero = (parsed.numero || '').trim() || null;

    let escopo: EscopoLocalizacaoIncompleta = 'nenhum';
    const escoposValidos: Set<string> = new Set([
      'nenhum',
      'somente_pais',
      'somente_estado',
      'somente_cidade',
      'bairro_sem_logradouro',
      'cidade_sem_uf',
      'sem_cidade',
      'sem_logradouro',
      'parametros_curtos',
    ]);
    if (parsed.escopoIncompleto && escoposValidos.has(parsed.escopoIncompleto)) {
      escopo = parsed.escopoIncompleto as EscopoLocalizacaoIncompleta;
    }

    let prontaParaViaCep =
      parsed.intencao === 'buscar_por_endereco' &&
      Boolean(ufValida) &&
      Boolean(cidade && cidade.length >= 3) &&
      Boolean(logradouro && logradouro.length >= 3);

    if (!prontaParaViaCep && escopo === 'nenhum') {
      if (!ufValida && cidade) escopo = 'cidade_sem_uf';
      else if (!cidade && logradouro) escopo = 'sem_cidade';
      else if (bairro && !logradouro) escopo = 'bairro_sem_logradouro';
      else if (cidade && !logradouro) escopo = 'somente_cidade';
      else if (ufValida && !cidade) escopo = 'somente_estado';
      else if ((cidade && cidade.length < 3) || (logradouro && logradouro.length < 3)) {
        escopo = 'parametros_curtos';
      } else {
        escopo = 'sem_logradouro';
      }
      prontaParaViaCep = false;
    }

    return {
      sucesso: true,
      modoConsulta: 'localizacao_para_cep',
      localizacao: {
        uf: ufValida,
        cidade,
        logradouro,
        bairro,
        numero,
        escopoIncompleto: prontaParaViaCep ? 'nenhum' : escopo,
        prontaParaViaCep,
        origemInterpretacao: 'gemini',
        motivo: parsed.motivo || 'Localização interpretada pelo Gemini.',
      },
      respostaGeralDireta: null,
      statusGemini: 'sucesso',
      erroGemini: null,
      tentativas,
      tempoMs,
    };
  } catch (erro) {
    const infoErro = classificarErroGemini(erro);
    const metaErro = erro as { tentativasRealizadas?: number; tempoTotalMs?: number };
    return {
      sucesso: false,
      modoConsulta: 'pergunta_geral',
      localizacao: null,
      respostaGeralDireta: null,
      statusGemini: infoErro.statusGemini,
      erroGemini: infoErro.mensagemCurta,
      tentativas: metaErro.tentativasRealizadas ?? 0,
      tempoMs: metaErro.tempoTotalMs ?? Date.now() - inicio,
    };
  }
}

export function gerarMensagemLocalizacaoIncompletaDireta(
  localizacao: LocalizacaoIdentificada
): string {
  const { escopoIncompleto, cidade, uf, bairro, logradouro } = localizacao;

  if (escopoIncompleto === 'somente_pais') {
    return [
      'O Brasil possui centenas de milhares de CEPs diferentes, portanto não existe um único CEP para o país inteiro.',
      'Para localizar o CEP correto, informe o nome da rua ou avenida, a cidade e o estado (UF). Exemplo: "Avenida Paulista, São Paulo - SP".',
    ].join('\n\n');
  }

  if (escopoIncompleto === 'somente_estado') {
    const rotuloUf = uf ? ` (${uf})` : '';
    return [
      `Um estado inteiro${rotuloUf} possui milhares de CEPs distintos, então não é possível apresentar um único CEP para todo o estado.`,
      'Por favor, informe também a cidade e o nome da rua, avenida ou logradouro que deseja consultar.',
    ].join('\n\n');
  }

  if (escopoIncompleto === 'bairro_sem_logradouro') {
    const nomeBairro = bairro ? `"${bairro}"` : 'informado';
    const localCidade = cidade ? ` em ${cidade}${uf ? ` - ${uf}` : ''}` : '';
    const exemplo = cidade
      ? `Exemplo: "Rua principal do bairro ${bairro || 'Centro'}, ${cidade}${uf ? ` - ${uf}` : ''}" ou informe o nome exato da rua/avenida.`
      : 'Informe o nome da rua ou avenida, junto com a cidade e o estado (UF).';

    return [
      `Um bairro como ${nomeBairro}${localCidade} possui várias ruas e múltiplos CEPs diferentes — não existe um único CEP para todo o bairro.`,
      `A pesquisa por endereço da ViaCEP utiliza UF, cidade e o nome do logradouro (rua, avenida, praça). Por favor, informe o nome da rua ou avenida desejada no bairro ${bairro || 'informado'}.\n\n${exemplo}`,
    ].join('\n\n');
  }

  if (escopoIncompleto === 'cidade_sem_uf') {
    return [
      `Para consultar corretamente "${cidade || 'essa cidade'}", confirme o estado (UF), pois existem municípios com o mesmo nome em diferentes estados do Brasil.`,
      'Se ainda não informou a rua ou avenida, envie também o nome do logradouro. Exemplo: "Rua do Comércio, Santa Maria - RS".',
    ].join('\n\n');
  }

  if (escopoIncompleto === 'sem_cidade') {
    return [
      `Você informou o logradouro "${logradouro || ''}", mas não especificou a cidade${uf ? '' : ' e o estado (UF)'}.`,
      'Como o mesmo nome de rua ou avenida existe em diversas cidades brasileiras, informe também a cidade e o estado (UF) para localizar o CEP exato. Exemplo: "Avenida Paulista, São Paulo - SP".',
    ].join('\n\n');
  }

  if (escopoIncompleto === 'parametros_curtos') {
    return [
      'A API oficial ViaCEP exige que o nome da cidade e do logradouro tenham pelo menos 3 caracteres para realizar a pesquisa por endereço.',
      'Por favor, digite o nome completo da rua/avenida e da cidade (junto com o estado/UF).',
    ].join('\n\n');
  }

  const nomeCidade = cidade ? `${cidade}${uf ? ` - ${uf}` : ''}` : 'uma cidade inteira';
  return [
    `Uma cidade como ${nomeCidade} possui milhares de CEPs diferentes — não existe um único CEP que represente toda a cidade.`,
    `Para localizar o CEP exato pela ViaCEP, informe também o nome da rua, avenida ou logradouro (e, se souber, o bairro). Exemplo: "${
      cidade === 'São Paulo'
        ? 'Avenida Paulista, em São Paulo'
        : cidade === 'Fortaleza'
          ? 'Rua Barão do Rio Branco, Centro, Fortaleza'
          : `Rua ou Avenida desejada, ${cidade || 'Cidade'}${uf ? ` - ${uf}` : ''}`
    }".`,
  ].join('\n\n');
}

/**
 * Gera resposta imediata (0ms, sem chamar Gemini) para casos determinísticos sem dados de endereço:
 * CEP inválido, CEP não encontrado, endereço não encontrado, erro de conexão ViaCEP e localização incompleta.
 */
export function gerarRespostaDiretaSemGemini(params: {
  modoConsulta: ModoConsulta;
  validacaoCep: ValidacaoCep;
  localizacao?: LocalizacaoIdentificada | null;
  resultadoViaCep: ResultadoViaCep;
}): string | null {
  const { modoConsulta, validacaoCep, localizacao, resultadoViaCep } = params;

  if (validacaoCep.tipoEntrada === 'cep_invalido') {
    return 'CEP inválido. Digite um CEP com exatamente 8 números.';
  }

  if (modoConsulta === 'localizacao_para_cep') {
    if (localizacao && !localizacao.prontaParaViaCep) {
      return gerarMensagemLocalizacaoIncompletaDireta(localizacao);
    }

    const alvoDescricao = localizacao
      ? `${localizacao.logradouro || ''}, ${localizacao.cidade || ''} - ${localizacao.uf || ''}`
      : 'a localização informada';

    if (resultadoViaCep.status === 'nao_encontrado') {
      return [
        `Não foram encontrados resultados na base oficial da ViaCEP para ${alvoDescricao}.`,
        'Verifique se o nome da rua, avenida ou cidade está escrito corretamente (evite abreviações) e tente novamente. Se souber o CEP de 8 dígitos, você também pode digitá-lo diretamente.',
      ].join('\n\n');
    }

    if (
      resultadoViaCep.status === 'erro_conexao' ||
      resultadoViaCep.status === 'resposta_invalida'
    ) {
      return [
        `Erro de conexão com a ViaCEP ao pesquisar ${alvoDescricao}.`,
        resultadoViaCep.mensagemErro ||
          'Não foi possível obter uma resposta válida da API externa no momento. Tente novamente em instantes.',
      ].join('\n\n');
    }
  }

  if (modoConsulta === 'cep_para_endereco') {
    const cepFormatado = validacaoCep.cepLimpo ? formatarCepVisual(validacaoCep.cepLimpo) : '';

    if (resultadoViaCep.status === 'nao_encontrado') {
      return [
        `CEP não encontrado: o CEP ${cepFormatado} possui 8 dígitos válidos, mas não foi localizado na base de dados da ViaCEP.`,
        'Confira os números informados e tente novamente.',
      ].join('\n\n');
    }

    if (
      resultadoViaCep.status === 'erro_conexao' ||
      resultadoViaCep.status === 'resposta_invalida'
    ) {
      return [
        `Erro de conexão com a ViaCEP ao consultar o CEP ${cepFormatado}.`,
        resultadoViaCep.mensagemErro ||
          'Não foi possível obter uma resposta válida da API externa no momento. Tente novamente em instantes.',
      ].join('\n\n');
    }
  }

  return null;
}

/**
 * Gera uma resposta alternativa clara e amigável em português brasileiro quando o Gemini falha,
 * preservando integralmente os dados reais da ViaCEP sem inventar informações.
 */
export function gerarRespostaFallbackOrganizada(params: {
  modoConsulta: ModoConsulta;
  validacaoCep: ValidacaoCep;
  localizacao?: LocalizacaoIdentificada | null;
  resultadoViaCep: ResultadoViaCep;
  motivoFallback: 'limite_atingido' | 'cota_esgotada' | 'indisponivel';
}): string {
  const { modoConsulta, validacaoCep, localizacao, resultadoViaCep, motivoFallback } = params;

  const respostaDireta = gerarRespostaDiretaSemGemini({
    modoConsulta,
    validacaoCep,
    localizacao,
    resultadoViaCep,
  });
  if (respostaDireta) {
    return respostaDireta;
  }

  const avisoGeminiDados =
    motivoFallback === 'cota_esgotada'
      ? 'Observação: A cota de uso da inteligência artificial (Gemini) foi atingida no momento. Os dados acima foram exibidos diretamente a partir da consulta oficial na ViaCEP.'
      : motivoFallback === 'limite_atingido'
        ? 'Observação: O limite temporário de requisições da inteligência artificial (Gemini) foi atingido. Os dados acima foram exibidos diretamente a partir da consulta oficial na ViaCEP.'
        : 'Observação: A inteligência artificial (Gemini) está temporariamente indisponível. Os dados acima foram exibidos diretamente a partir da consulta oficial na ViaCEP.';

  if (
    modoConsulta === 'localizacao_para_cep' &&
    resultadoViaCep.status === 'sucesso' &&
    resultadoViaCep.enderecos.length > 0
  ) {
    const alvoDescricao = localizacao
      ? `${localizacao.logradouro || ''}, ${localizacao.cidade || ''} - ${localizacao.uf || ''}`
      : 'a localização informada';

    const lista = resultadoViaCep.enderecos;
    const exibidos = lista.slice(0, 8);
    const linhas: string[] = [
      lista.length === 1
        ? `Encontrei 1 CEP oficial na base da ViaCEP para ${alvoDescricao}:`
        : `Encontrei ${lista.length} endereço(s)/trecho(s) na base oficial da ViaCEP para ${alvoDescricao}:`,
      '',
    ];

    for (const item of exibidos) {
      const detalhes = [
        item.logradouro,
        item.complemento ? `(${item.complemento})` : '',
        item.unidade ? `— ${item.unidade}` : '',
        item.bairro ? `· Bairro: ${item.bairro}` : '',
        `· ${item.localidade}/${item.uf}`,
      ]
        .filter(Boolean)
        .join(' ');
      linhas.push(`• CEP ${item.cep}: ${detalhes}`);
    }

    if (lista.length > exibidos.length) {
      linhas.push(
        '',
        `Exibindo os ${exibidos.length} primeiros resultados acima. Veja a lista completa nos cartões abaixo.`
      );
    }

    linhas.push('', avisoGeminiDados);
    return linhas.join('\n');
  }

  if (validacaoCep.tipoEntrada === 'sem_cep') {
    const detalheMotivo =
      motivoFallback === 'cota_esgotada'
        ? 'A inteligência artificial está temporariamente indisponível porque a cota de uso da API Gemini foi atingida no momento.'
        : motivoFallback === 'limite_atingido'
          ? 'A inteligência artificial está temporariamente indisponível devido ao limite momentâneo de requisições da API Gemini.'
          : 'A inteligência artificial está temporariamente indisponível no momento.';

    return [
      `${detalheMotivo} Por isso, não foi possível responder perguntas abertas agora.`,
      'Alternativa disponível: a consulta oficial pela ViaCEP continua funcionando nos dois sentidos! Você pode digitar um CEP de 8 dígitos (ex.: 01001-000) ou informar rua, cidade e estado (ex.: "Avenida Paulista, em São Paulo") para localizar o CEP correspondente.',
    ].join('\n\n');
  }

  if (resultadoViaCep.status === 'sucesso' && resultadoViaCep.endereco) {
    const e = resultadoViaCep.endereco;
    const linhas: string[] = [
      `Endereço encontrado na base oficial da ViaCEP para o CEP ${e.cep}:`,
      '',
      `• CEP: ${e.cep}`,
    ];

    if (e.logradouro) linhas.push(`• Logradouro: ${e.logradouro}`);
    if (e.complemento) linhas.push(`• Complemento: ${e.complemento}`);
    if (e.bairro) linhas.push(`• Bairro: ${e.bairro}`);
    if (e.localidade) linhas.push(`• Cidade: ${e.localidade}`);
    if (e.estado || e.uf) {
      linhas.push(`• Estado: ${e.estado ? `${e.estado} (${e.uf})` : e.uf}`);
    }
    if (!e.logradouro && !e.bairro) {
      linhas.push(
        '• Observação de endereço: Este parece ser um CEP único/geral do município, pois a ViaCEP não retornou logradouro ou bairro específico.'
      );
    }

    linhas.push('', avisoGeminiDados);
    return linhas.join('\n');
  }

  return 'Não foi possível processar a solicitação. Informe um CEP de 8 dígitos ou uma rua, cidade e estado para consultar.';
}

function compactarEnderecoParaPrompt(item: {
  cep: string;
  logradouro?: string;
  complemento?: string;
  unidade?: string;
  bairro?: string;
  localidade?: string;
  estado?: string;
  uf?: string;
}) {
  const obj: Record<string, string> = { cep: item.cep };
  if (item.logradouro) obj.logradouro = item.logradouro;
  if (item.complemento) obj.complemento = item.complemento;
  if (item.unidade) obj.unidade = item.unidade;
  if (item.bairro) obj.bairro = item.bairro;
  if (item.localidade) obj.cidade = item.localidade;
  if (item.estado) obj.estado = item.estado;
  if (item.uf) obj.uf = item.uf;
  return obj;
}

function obterInstrucaoPorModo(modoConsulta: ModoConsulta): string {
  if (modoConsulta === 'cep_para_endereco') {
    return [
      'Você é o Assistente de CEP (pt-BR), direto e claro para leitura no celular.',
      'Apresente o endereço oficial retornado em "dados" de forma organizada (CEP, Logradouro, Bairro, Cidade/UF e Complemento se existir).',
      'NUNCA invente ou suponha campos ausentes; se logradouro/bairro estiver vazio, informe que é um CEP geral do município.',
      'Texto limpo, sem markdown.',
    ].join(' ');
  }

  if (modoConsulta === 'localizacao_para_cep') {
    return [
      'Você é o Assistente de CEP (pt-BR), direto e claro para leitura no celular.',
      'Apresente uma lista organizada dos endereços/trechos e respectivos CEPs usando EXCLUSIVAMENTE os itens de "dados".',
      'NUNCA invente CEPs. Se houver vários resultados (ex.: faixas em complemento ou unidades), destaque os principais e avise quando houver mais resultados nos cartões abaixo.',
      'Texto limpo, sem markdown.',
    ].join(' ');
  }

  return [
    'Você é o Assistente Inteligente de Consulta de CEP (pt-BR), claro, natural e conciso para tela de celular.',
    'Responda perguntas abertas usando o histórico recente apenas quando relevante. Nunca invente CEPs específicos nem afirme ter consultado a ViaCEP.',
    'Se útil, lembre que o usuário pode consultar por CEP (8 dígitos) ou por rua, cidade e UF. Texto limpo, sem markdown.',
  ].join(' ');
}

async function executarOrganizacaoGemini(params: {
  mensagemUsuario: string;
  modoConsulta: ModoConsulta;
  validacaoCep: ValidacaoCep;
  localizacao?: LocalizacaoIdentificada | null;
  resultadoViaCep: ResultadoViaCep;
  historico?: Array<{ autor: 'usuario' | 'assistente'; texto: string }>;
}): Promise<ResultadoOrganizacaoGemini> {
  const {
    mensagemUsuario,
    modoConsulta,
    validacaoCep,
    localizacao,
    resultadoViaCep,
    historico,
  } = params;
  const inicioGeral = Date.now();

  const contextoRecente = construirHistoricoRelevante(
    historico,
    modoConsulta,
    mensagemUsuario
  );

  let dadosCompactos: unknown = null;
  if (modoConsulta === 'localizacao_para_cep' && resultadoViaCep.enderecos.length > 0) {
    dadosCompactos = {
      total: resultadoViaCep.enderecos.length,
      itens: resultadoViaCep.enderecos.slice(0, 8).map(compactarEnderecoParaPrompt),
    };
  } else if (modoConsulta === 'cep_para_endereco' && resultadoViaCep.endereco) {
    dadosCompactos = compactarEnderecoParaPrompt(resultadoViaCep.endereco);
  }

  const cargaCompacta =
    modoConsulta === 'pergunta_geral'
      ? mensagemUsuario
      : JSON.stringify({
          pergunta: mensagemUsuario,
          ...(localizacao ? { busca: `${localizacao.logradouro ?? ''}, ${localizacao.cidade ?? ''} - ${localizacao.uf ?? ''}`.trim() } : {}),
          dados: dadosCompactos,
        });

  const prompt = contextoRecente
    ? `Contexto:\n${contextoRecente}\n\nSolicitação atual:\n${cargaCompacta}`
    : cargaCompacta;

  try {
    const ai = criarClienteGemini();
    const { resultado: resposta, tentativas, tempoMs } = await executarGeminiComRetentativa(
      (signal) =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            abortSignal: signal,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            systemInstruction: obterInstrucaoPorModo(modoConsulta),
          },
        })
    );

    const textoFinal = (resposta.text ?? '').trim();
    if (!textoFinal) {
      throw new Error('O modelo Gemini retornou uma resposta vazia.');
    }

    return {
      texto: textoFinal,
      statusGemini: 'sucesso',
      erroGemini: null,
      tentativas,
      tempoMs,
      cacheHit: false,
    };
  } catch (erro) {
    const infoErro = classificarErroGemini(erro);
    const metaErro = erro as { tentativasRealizadas?: number; tempoTotalMs?: number };
    const textoFallback = gerarRespostaFallbackOrganizada({
      modoConsulta,
      validacaoCep,
      localizacao,
      resultadoViaCep,
      motivoFallback: infoErro.statusGemini,
    });

    return {
      texto: textoFallback,
      statusGemini: infoErro.statusGemini,
      erroGemini: infoErro.mensagemCurta,
      tentativas: metaErro.tentativasRealizadas ?? 0,
      tempoMs: metaErro.tempoTotalMs ?? Date.now() - inicioGeral,
      cacheHit: false,
    };
  }
}

/**
 * Ponto de entrada público com cache TTL em memória e deduplicação de chamadas
 * concorrentes idênticas para reduzir latência e consumo de cota do Gemini.
 */
export async function organizarRespostaFinal(params: {
  mensagemUsuario: string;
  modoConsulta?: ModoConsulta;
  validacaoCep: ValidacaoCep;
  localizacao?: LocalizacaoIdentificada | null;
  resultadoViaCep: ResultadoViaCep;
  historico?: Array<{ autor: 'usuario' | 'assistente'; texto: string }>;
}): Promise<ResultadoOrganizacaoGemini> {
  const modoConsulta: ModoConsulta =
    params.modoConsulta ??
    (params.validacaoCep.tipoEntrada === 'cep_valido' ? 'cep_para_endereco' : 'pergunta_geral');

  const contextoRelevante = construirHistoricoRelevante(
    params.historico,
    modoConsulta,
    params.mensagemUsuario
  );

  const chaveCache = JSON.stringify({
    m: params.mensagemUsuario.trim().toLowerCase(),
    modo: modoConsulta,
    cep: params.validacaoCep.cepLimpo,
    loc: params.localizacao
      ? `${params.localizacao.uf}|${params.localizacao.cidade}|${params.localizacao.logradouro}|${params.localizacao.bairro ?? ''}`
      : null,
    st: params.resultadoViaCep.status,
    n: params.resultadoViaCep.enderecos.length,
    ctx: contextoRelevante,
  });

  const emCache = obterDoCacheGemini(chaveCache);
  if (emCache) {
    return emCache;
  }

  const emAndamento = requisicoesEmAndamento.get(chaveCache);
  if (emAndamento) {
    return emAndamento;
  }

  const promessa = executarOrganizacaoGemini({
    ...params,
    modoConsulta,
  })
    .then((resultado) => {
      salvarNoCacheGemini(chaveCache, resultado);
      return resultado;
    })
    .finally(() => {
      requisicoesEmAndamento.delete(chaveCache);
    });

  requisicoesEmAndamento.set(chaveCache, promessa);
  return promessa;
}

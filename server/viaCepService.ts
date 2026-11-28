import {
  UFS_BRASIL,
  expandirAbreviacoesLogradouro,
  normalizarChave,
  pareceLocalizacaoComNumeroDeRua,
} from './locationService.ts';
import type { EnderecoViaCep, ResultadoViaCep, TipoEntradaCep } from './types.ts';

const VIACEP_BASE_URL = 'https://viacep.com.br/ws';
const REQUEST_TIMEOUT_MS = 5000;

const CACHE_VIACEP_TTL_SUCESSO_MS = 15 * 60 * 1000;
const CACHE_VIACEP_TTL_NAO_ENCONTRADO_MS = 5 * 60 * 1000;
const CACHE_VIACEP_MAX_ITENS = 250;

interface EntradaCacheViaCep {
  expiraEm: number;
  resultado: ResultadoViaCep;
}

const cacheViaCep = new Map<string, EntradaCacheViaCep>();
const requisicoesViaCepEmAndamento = new Map<string, Promise<ResultadoViaCep>>();

function obterDoCacheViaCep(chave: string): ResultadoViaCep | null {
  const entrada = cacheViaCep.get(chave);
  if (!entrada) return null;

  if (Date.now() > entrada.expiraEm) {
    cacheViaCep.delete(chave);
    return null;
  }

  // Atualiza ordem de uso recente (LRU)
  cacheViaCep.delete(chave);
  cacheViaCep.set(chave, entrada);

  return {
    ...entrada.resultado,
    tempoMs: 0,
    cacheHit: true,
  };
}

function salvarNoCacheViaCep(chave: string, resultado: ResultadoViaCep): void {
  if (resultado.status !== 'sucesso' && resultado.status !== 'nao_encontrado') {
    return;
  }

  const ttl =
    resultado.status === 'sucesso'
      ? CACHE_VIACEP_TTL_SUCESSO_MS
      : CACHE_VIACEP_TTL_NAO_ENCONTRADO_MS;

  if (cacheViaCep.size >= CACHE_VIACEP_MAX_ITENS && !cacheViaCep.has(chave)) {
    const chaveMaisAntiga = cacheViaCep.keys().next().value;
    if (chaveMaisAntiga !== undefined) {
      cacheViaCep.delete(chaveMaisAntiga);
    }
  }

  cacheViaCep.set(chave, {
    expiraEm: Date.now() + ttl,
    resultado: {
      ...resultado,
      cacheHit: false,
    },
  });
}

export function limparCacheViaCep(): void {
  cacheViaCep.clear();
}

export interface ValidacaoCep {
  digitosExtraidos: string;
  tipoEntrada: TipoEntradaCep;
  cepLimpo: string | null;
  valido: boolean;
  motivo: string;
}

/**
 * Extrai todos os caracteres numéricos da mensagem do usuário e verifica se há exatamente 8 dígitos.
 * Aceita CEPs com ou sem hífen, pontos ou espaços, sem depender do Gemini.
 * Mensagens identificadas como endereço com número predial (ex.: "Avenida Paulista, 1578, São Paulo")
 * seguem para consulta por localização em vez de serem bloqueadas como CEP inválido.
 */
export function extrairEValidarCep(mensagem: string): ValidacaoCep {
  const digitosExtraidos = (mensagem || '').replace(/\D/g, '');

  if (digitosExtraidos.length === 8) {
    return {
      digitosExtraidos,
      tipoEntrada: 'cep_valido',
      cepLimpo: digitosExtraidos,
      valido: true,
      motivo: `Extraídos "${digitosExtraidos}" (exatamente 8 dígitos numéricos válidos).`,
    };
  }

  if (digitosExtraidos.length > 0) {
    if (pareceLocalizacaoComNumeroDeRua(mensagem)) {
      return {
        digitosExtraidos,
        tipoEntrada: 'sem_cep',
        cepLimpo: null,
        valido: false,
        motivo: `Os dígitos extraídos ("${digitosExtraidos}") pertencem a um endereço com número de via, e não a um CEP.`,
      };
    }

    return {
      digitosExtraidos,
      tipoEntrada: 'cep_invalido',
      cepLimpo: digitosExtraidos,
      valido: false,
      motivo: `Foram extraídos ${digitosExtraidos.length} dígito(s) numérico(s) ("${digitosExtraidos}"); um CEP válido deve possuir exatamente 8 dígitos.`,
    };
  }

  return {
    digitosExtraidos: '',
    tipoEntrada: 'sem_cep',
    cepLimpo: null,
    valido: false,
    motivo: 'Nenhum caractere numérico foi encontrado na mensagem.',
  };
}

export function formatarCepVisual(cep: string): string {
  const limpo = cep.replace(/\D/g, '');
  if (limpo.length === 8) {
    return `${limpo.slice(0, 5)}-${limpo.slice(5)}`;
  }
  return cep;
}

async function executarConsultaViaCepRede(cep: string): Promise<ResultadoViaCep> {
  const url = `${VIACEP_BASE_URL}/${cep}/json/`;
  const inicio = Date.now();

  try {
    const resposta = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AssistenteInteligenteCEP/1.0',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const tempoMs = Date.now() - inicio;

    if (!resposta.ok) {
      let corpoTexto = '';
      try {
        corpoTexto = await resposta.text();
      } catch {
        corpoTexto = '';
      }

      return {
        status: 'resposta_invalida',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        cacheHit: false,
        dadosBrutos: corpoTexto || { erroHttp: resposta.status },
        mensagemErro: `A API ViaCEP respondeu com status HTTP ${resposta.status}.`,
      };
    }

    let dados: unknown;
    try {
      dados = await resposta.json();
    } catch {
      return {
        status: 'resposta_invalida',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        cacheHit: false,
        dadosBrutos: null,
        mensagemErro: 'A API ViaCEP retornou uma resposta que não é um JSON válido.',
      };
    }

    if (typeof dados !== 'object' || dados === null) {
      return {
        status: 'resposta_invalida',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        cacheHit: false,
        dadosBrutos: dados,
        mensagemErro: 'Formato inesperado na resposta da API ViaCEP.',
      };
    }

    const registro = dados as EnderecoViaCep;

    if (registro.erro === true || registro.erro === 'true') {
      return {
        status: 'nao_encontrado',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        cacheHit: false,
        dadosBrutos: dados,
        mensagemErro: `O CEP ${formatarCepVisual(cep)} não foi encontrado na base de dados do ViaCEP.`,
      };
    }

    if (
      typeof registro.cep !== 'string' ||
      typeof registro.localidade !== 'string' ||
      typeof registro.uf !== 'string'
    ) {
      return {
        status: 'resposta_invalida',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        cacheHit: false,
        dadosBrutos: dados,
        mensagemErro: 'Os dados retornados pelo ViaCEP estão incompletos ou em formato inválido.',
      };
    }

    return {
      status: 'sucesso',
      urlConsultada: url,
      httpStatus: resposta.status,
      tempoMs,
      endereco: registro,
      enderecos: [registro],
      totalRetornadoApi: 1,
      cacheHit: false,
      dadosBrutos: dados,
      mensagemErro: null,
    };
  } catch (erro) {
    const tempoMs = Date.now() - inicio;
    const isTimeout =
      erro instanceof Error && (erro.name === 'TimeoutError' || erro.name === 'AbortError');
    const mensagemDetalhe = erro instanceof Error ? erro.message : 'Erro desconhecido de rede';

    return {
      status: 'erro_conexao',
      urlConsultada: url,
      httpStatus: null,
      tempoMs,
      endereco: null,
      enderecos: [],
      cacheHit: false,
      dadosBrutos: { erroConexao: mensagemDetalhe },
      mensagemErro: isTimeout
        ? 'Tempo limite excedido ao tentar conectar com a API ViaCEP.'
        : `Falha de conexão ao consultar a API ViaCEP: ${mensagemDetalhe}`,
    };
  }
}

/**
 * Consulta diretamente a API pública ViaCEP no formato https://viacep.com.br/ws/CEP/json/
 * com cache TTL em memória e deduplicação de requisições concorrentes idênticas.
 */
export async function consultarViaCep(cep: string): Promise<ResultadoViaCep> {
  if (!/^\d{8}$/.test(cep)) {
    return {
      status: 'nao_consultada',
      urlConsultada: null,
      httpStatus: null,
      tempoMs: null,
      endereco: null,
      enderecos: [],
      cacheHit: false,
      dadosBrutos: null,
      mensagemErro: 'CEP inválido: é necessário informar exatamente 8 dígitos numéricos.',
    };
  }

  const chaveCache = `cep:${cep}`;
  const emCache = obterDoCacheViaCep(chaveCache);
  if (emCache) {
    return emCache;
  }

  const emAndamento = requisicoesViaCepEmAndamento.get(chaveCache);
  if (emAndamento) {
    return emAndamento;
  }

  const promessa = executarConsultaViaCepRede(cep)
    .then((resultado) => {
      salvarNoCacheViaCep(chaveCache, resultado);
      return resultado;
    })
    .finally(() => {
      requisicoesViaCepEmAndamento.delete(chaveCache);
    });

  requisicoesViaCepEmAndamento.set(chaveCache, promessa);
  return promessa;
}

function pontuarItemPorNumero(item: EnderecoViaCep, numero: string | null): number {
  let score = 0;

  if (!item.unidade || !item.unidade.trim()) {
    score += 10;
  }

  if (numero) {
    const compNorm = normalizarChave(item.complemento || '');
    const numLimpo = numero.replace(/\D/g, '');
    if (compNorm === numLimpo) {
      score += 100;
    } else if (numLimpo && compNorm.includes(numLimpo)) {
      score += 30;
    }
  }

  return score;
}

async function executarConsultaViaCepLocalizacaoRede(params: {
  uf: string;
  cidade: string;
  logradouro: string;
  bairroFiltro: string | null;
  numeroFiltro: string | null;
}): Promise<ResultadoViaCep> {
  const { uf, cidade, logradouro, bairroFiltro, numeroFiltro } = params;
  const url = `${VIACEP_BASE_URL}/${encodeURIComponent(uf)}/${encodeURIComponent(cidade)}/${encodeURIComponent(logradouro)}/json/`;
  const inicio = Date.now();

  try {
    const resposta = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AssistenteInteligenteCEP/1.0',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const tempoMs = Date.now() - inicio;

    if (!resposta.ok) {
      let corpoTexto = '';
      try {
        corpoTexto = await resposta.text();
      } catch {
        corpoTexto = '';
      }

      return {
        status: 'resposta_invalida',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        cacheHit: false,
        dadosBrutos: corpoTexto || { erroHttp: resposta.status },
        mensagemErro: `A API ViaCEP respondeu com status HTTP ${resposta.status} ao buscar o endereço.`,
      };
    }

    let dados: unknown;
    try {
      dados = await resposta.json();
    } catch {
      return {
        status: 'resposta_invalida',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        cacheHit: false,
        dadosBrutos: null,
        mensagemErro: 'A API ViaCEP retornou uma resposta que não é um JSON válido.',
      };
    }

    if (!Array.isArray(dados)) {
      if (typeof dados === 'object' && dados !== null && (dados as { erro?: unknown }).erro) {
        return {
          status: 'nao_encontrado',
          urlConsultada: url,
          httpStatus: resposta.status,
          tempoMs,
          endereco: null,
          enderecos: [],
          totalRetornadoApi: 0,
          cacheHit: false,
          dadosBrutos: dados,
          mensagemErro: `Nenhum CEP encontrado na ViaCEP para "${logradouro}" em ${cidade} - ${uf}.`,
        };
      }

      return {
        status: 'resposta_invalida',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        cacheHit: false,
        dadosBrutos: dados,
        mensagemErro: 'Formato inesperado na resposta da pesquisa por endereço da API ViaCEP.',
      };
    }

    const itensValidos = dados.filter(
      (item): item is EnderecoViaCep =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as EnderecoViaCep).cep === 'string' &&
        typeof (item as EnderecoViaCep).localidade === 'string' &&
        typeof (item as EnderecoViaCep).uf === 'string'
    );

    if (itensValidos.length === 0) {
      return {
        status: 'nao_encontrado',
        urlConsultada: url,
        httpStatus: resposta.status,
        tempoMs,
        endereco: null,
        enderecos: [],
        totalRetornadoApi: 0,
        cacheHit: false,
        dadosBrutos: dados,
        mensagemErro: `Nenhum CEP encontrado na base do ViaCEP para "${logradouro}" em ${cidade} - ${uf}.`,
      };
    }

    let filtrados = itensValidos;
    let filtradoPorBairro = false;

    if (bairroFiltro) {
      const correspondentesBairro = itensValidos.filter((item) =>
        normalizarChave(item.bairro || '').includes(bairroFiltro)
      );
      if (correspondentesBairro.length > 0) {
        filtrados = correspondentesBairro;
        filtradoPorBairro = true;
      }
    }

    const ordenados = [...filtrados].sort(
      (a, b) => pontuarItemPorNumero(b, numeroFiltro) - pontuarItemPorNumero(a, numeroFiltro)
    );

    return {
      status: 'sucesso',
      urlConsultada: url,
      httpStatus: resposta.status,
      tempoMs,
      endereco: ordenados.length === 1 ? ordenados[0] : null,
      enderecos: ordenados,
      totalRetornadoApi: itensValidos.length,
      filtradoPorBairro,
      cacheHit: false,
      dadosBrutos: dados,
      mensagemErro: null,
    };
  } catch (erro) {
    const tempoMs = Date.now() - inicio;
    const isTimeout =
      erro instanceof Error && (erro.name === 'TimeoutError' || erro.name === 'AbortError');
    const mensagemDetalhe = erro instanceof Error ? erro.message : 'Erro desconhecido de rede';

    return {
      status: 'erro_conexao',
      urlConsultada: url,
      httpStatus: null,
      tempoMs,
      endereco: null,
      enderecos: [],
      cacheHit: false,
      dadosBrutos: { erroConexao: mensagemDetalhe },
      mensagemErro: isTimeout
        ? 'Tempo limite excedido ao tentar conectar com a API ViaCEP.'
        : `Falha de conexão ao consultar a API ViaCEP: ${mensagemDetalhe}`,
    };
  }
}

/**
 * Consulta a API ViaCEP por endereço no formato /ws/UF/CIDADE/LOGRADOURO/json/
 * com cache TTL em memória e deduplicação de chamadas simultâneas idênticas.
 */
export async function consultarViaCepPorLocalizacao(params: {
  uf: string;
  cidade: string;
  logradouro: string;
  bairro?: string | null;
  numero?: string | null;
}): Promise<ResultadoViaCep> {
  const uf = (params.uf || '').trim().toUpperCase();
  const cidade = (params.cidade || '').replace(/[?!.;]+$/g, '').trim();
  const logradouro = expandirAbreviacoesLogradouro(params.logradouro || '');
  const bairroFiltro = params.bairro ? normalizarChave(params.bairro) : null;
  const numeroFiltro = params.numero ?? null;

  if (!UFS_BRASIL.has(uf) || cidade.length < 3 || logradouro.length < 3) {
    return {
      status: 'nao_consultada',
      urlConsultada: null,
      httpStatus: null,
      tempoMs: null,
      endereco: null,
      enderecos: [],
      cacheHit: false,
      dadosBrutos: null,
      mensagemErro:
        'Parâmetros insuficientes para consulta na ViaCEP: UF (2 letras), cidade (>= 3 caracteres) e logradouro (>= 3 caracteres) são obrigatórios.',
    };
  }

  const chaveCache = `loc:${uf}|${normalizarChave(cidade)}|${normalizarChave(logradouro)}|${bairroFiltro ?? ''}|${numeroFiltro ?? ''}`;
  const emCache = obterDoCacheViaCep(chaveCache);
  if (emCache) {
    return emCache;
  }

  const emAndamento = requisicoesViaCepEmAndamento.get(chaveCache);
  if (emAndamento) {
    return emAndamento;
  }

  const promessa = executarConsultaViaCepLocalizacaoRede({
    uf,
    cidade,
    logradouro,
    bairroFiltro,
    numeroFiltro,
  })
    .then((resultado) => {
      salvarNoCacheViaCep(chaveCache, resultado);
      return resultado;
    })
    .finally(() => {
      requisicoesViaCepEmAndamento.delete(chaveCache);
    });

  requisicoesViaCepEmAndamento.set(chaveCache, promessa);
  return promessa;
}

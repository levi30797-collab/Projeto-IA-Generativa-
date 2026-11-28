import type {
  EscopoLocalizacaoIncompleta,
  LocalizacaoIdentificada,
  ModoConsulta,
} from './types.ts';

export const UFS_BRASIL = new Set([
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
]);

const ESTADOS_NOME_PARA_UF: Record<string, { nome: string; uf: string }> = {
  acre: { nome: 'Acre', uf: 'AC' },
  alagoas: { nome: 'Alagoas', uf: 'AL' },
  amapa: { nome: 'Amapá', uf: 'AP' },
  amazonas: { nome: 'Amazonas', uf: 'AM' },
  bahia: { nome: 'Bahia', uf: 'BA' },
  ceara: { nome: 'Ceará', uf: 'CE' },
  'distrito federal': { nome: 'Distrito Federal', uf: 'DF' },
  'espirito santo': { nome: 'Espírito Santo', uf: 'ES' },
  goias: { nome: 'Goiás', uf: 'GO' },
  maranhao: { nome: 'Maranhão', uf: 'MA' },
  'mato grosso': { nome: 'Mato Grosso', uf: 'MT' },
  'mato grosso do sul': { nome: 'Mato Grosso do Sul', uf: 'MS' },
  'minas gerais': { nome: 'Minas Gerais', uf: 'MG' },
  para: { nome: 'Pará', uf: 'PA' },
  paraiba: { nome: 'Paraíba', uf: 'PB' },
  parana: { nome: 'Paraná', uf: 'PR' },
  pernambuco: { nome: 'Pernambuco', uf: 'PE' },
  piaui: { nome: 'Piauí', uf: 'PI' },
  'rio de janeiro': { nome: 'Rio de Janeiro', uf: 'RJ' },
  'rio grande do norte': { nome: 'Rio Grande do Norte', uf: 'RN' },
  'rio grande do sul': { nome: 'Rio Grande do Sul', uf: 'RS' },
  rondonia: { nome: 'Rondônia', uf: 'RO' },
  roraima: { nome: 'Roraima', uf: 'RR' },
  'santa catarina': { nome: 'Santa Catarina', uf: 'SC' },
  'sao paulo': { nome: 'São Paulo', uf: 'SP' },
  sergipe: { nome: 'Sergipe', uf: 'SE' },
  tocantins: { nome: 'Tocantins', uf: 'TO' },
};

// Principais capitais e municípios brasileiros sem homônimo relevante para inferência segura de UF
const CIDADES_PRINCIPAIS_UF: Record<string, { nome: string; uf: string }> = {
  'sao paulo': { nome: 'São Paulo', uf: 'SP' },
  'rio de janeiro': { nome: 'Rio de Janeiro', uf: 'RJ' },
  rio: { nome: 'Rio de Janeiro', uf: 'RJ' },
  'belo horizonte': { nome: 'Belo Horizonte', uf: 'MG' },
  bh: { nome: 'Belo Horizonte', uf: 'MG' },
  fortaleza: { nome: 'Fortaleza', uf: 'CE' },
  salvador: { nome: 'Salvador', uf: 'BA' },
  brasilia: { nome: 'Brasília', uf: 'DF' },
  curitiba: { nome: 'Curitiba', uf: 'PR' },
  manaus: { nome: 'Manaus', uf: 'AM' },
  recife: { nome: 'Recife', uf: 'PE' },
  'porto alegre': { nome: 'Porto Alegre', uf: 'RS' },
  belem: { nome: 'Belém', uf: 'PA' },
  goiania: { nome: 'Goiânia', uf: 'GO' },
  guarulhos: { nome: 'Guarulhos', uf: 'SP' },
  campinas: { nome: 'Campinas', uf: 'SP' },
  'sao luis': { nome: 'São Luís', uf: 'MA' },
  maceio: { nome: 'Maceió', uf: 'AL' },
  natal: { nome: 'Natal', uf: 'RN' },
  teresina: { nome: 'Teresina', uf: 'PI' },
  'joao pessoa': { nome: 'João Pessoa', uf: 'PB' },
  aracaju: { nome: 'Aracaju', uf: 'SE' },
  'campo grande': { nome: 'Campo Grande', uf: 'MS' },
  cuiaba: { nome: 'Cuiabá', uf: 'MT' },
  florianopolis: { nome: 'Florianópolis', uf: 'SC' },
  macapa: { nome: 'Macapá', uf: 'AP' },
  'porto velho': { nome: 'Porto Velho', uf: 'RO' },
  'rio branco': { nome: 'Rio Branco', uf: 'AC' },
  'boa vista': { nome: 'Boa Vista', uf: 'RR' },
  vitoria: { nome: 'Vitória', uf: 'ES' },
  palmas: { nome: 'Palmas', uf: 'TO' },
  santos: { nome: 'Santos', uf: 'SP' },
  osasco: { nome: 'Osasco', uf: 'SP' },
  sorocaba: { nome: 'Sorocaba', uf: 'SP' },
  'ribeirao preto': { nome: 'Ribeirão Preto', uf: 'SP' },
  'sao jose dos campos': { nome: 'São José dos Campos', uf: 'SP' },
  'santo andre': { nome: 'Santo André', uf: 'SP' },
  'sao bernardo do campo': { nome: 'São Bernardo do Campo', uf: 'SP' },
  'sao caetano do sul': { nome: 'São Caetano do Sul', uf: 'SP' },
  barueri: { nome: 'Barueri', uf: 'SP' },
  diadema: { nome: 'Diadema', uf: 'SP' },
  maua: { nome: 'Mauá', uf: 'SP' },
  jundiai: { nome: 'Jundiaí', uf: 'SP' },
  piracicaba: { nome: 'Piracicaba', uf: 'SP' },
  bauru: { nome: 'Bauru', uf: 'SP' },
  'sao jose do rio preto': { nome: 'São José do Rio Preto', uf: 'SP' },
  taubate: { nome: 'Taubaté', uf: 'SP' },
  franca: { nome: 'Franca', uf: 'SP' },
  'mogi das cruzes': { nome: 'Mogi das Cruzes', uf: 'SP' },
  'praia grande': { nome: 'Praia Grande', uf: 'SP' },
  niteroi: { nome: 'Niterói', uf: 'RJ' },
  'duque de caxias': { nome: 'Duque de Caxias', uf: 'RJ' },
  'nova iguacu': { nome: 'Nova Iguaçu', uf: 'RJ' },
  'sao goncalo': { nome: 'São Gonçalo', uf: 'RJ' },
  petropolis: { nome: 'Petrópolis', uf: 'RJ' },
  'campos dos goytacazes': { nome: 'Campos dos Goytacazes', uf: 'RJ' },
  'volta redonda': { nome: 'Volta Redonda', uf: 'RJ' },
  uberlandia: { nome: 'Uberlândia', uf: 'MG' },
  contagem: { nome: 'Contagem', uf: 'MG' },
  'juiz de fora': { nome: 'Juiz de Fora', uf: 'MG' },
  betim: { nome: 'Betim', uf: 'MG' },
  'montes claros': { nome: 'Montes Claros', uf: 'MG' },
  uberaba: { nome: 'Uberaba', uf: 'MG' },
  londrina: { nome: 'Londrina', uf: 'PR' },
  maringa: { nome: 'Maringá', uf: 'PR' },
  'foz do iguacu': { nome: 'Foz do Iguaçu', uf: 'PR' },
  'ponta grossa': { nome: 'Ponta Grossa', uf: 'PR' },
  cascavel: { nome: 'Cascavel', uf: 'PR' },
  joinville: { nome: 'Joinville', uf: 'SC' },
  blumenau: { nome: 'Blumenau', uf: 'SC' },
  'balneario camboriu': { nome: 'Balneário Camboriú', uf: 'SC' },
  chapeco: { nome: 'Chapecó', uf: 'SC' },
  criciuma: { nome: 'Criciúma', uf: 'SC' },
  itajai: { nome: 'Itajaí', uf: 'SC' },
  'caxias do sul': { nome: 'Caxias do Sul', uf: 'RS' },
  pelotas: { nome: 'Pelotas', uf: 'RS' },
  canoas: { nome: 'Canoas', uf: 'RS' },
  'novo hamburgo': { nome: 'Novo Hamburgo', uf: 'RS' },
  gramado: { nome: 'Gramado', uf: 'RS' },
  'feira de santana': { nome: 'Feira de Santana', uf: 'BA' },
  'vitoria da conquista': { nome: 'Vitória da Conquista', uf: 'BA' },
  ilheus: { nome: 'Ilhéus', uf: 'BA' },
  olinda: { nome: 'Olinda', uf: 'PE' },
  'jaboatao dos guararapes': { nome: 'Jaboatão dos Guararapes', uf: 'PE' },
  caruaru: { nome: 'Caruaru', uf: 'PE' },
  petrolina: { nome: 'Petrolina', uf: 'PE' },
  caucaia: { nome: 'Caucaia', uf: 'CE' },
  'juazeiro do norte': { nome: 'Juazeiro do Norte', uf: 'CE' },
  sobral: { nome: 'Sobral', uf: 'CE' },
  'vila velha': { nome: 'Vila Velha', uf: 'ES' },
  serra: { nome: 'Serra', uf: 'ES' },
  cariacica: { nome: 'Cariacica', uf: 'ES' },
  anapolis: { nome: 'Anápolis', uf: 'GO' },
  'aparecida de goiania': { nome: 'Aparecida de Goiânia', uf: 'GO' },
  'campina grande': { nome: 'Campina Grande', uf: 'PB' },
  mossoro: { nome: 'Mossoró', uf: 'RN' },
  dourados: { nome: 'Dourados', uf: 'MS' },
  rondonopolis: { nome: 'Rondonópolis', uf: 'MT' },
  imperatriz: { nome: 'Imperatriz', uf: 'MA' },
  maraba: { nome: 'Marabá', uf: 'PA' },
  santarem: { nome: 'Santarém', uf: 'PA' },
};

const CIDADES_AMBIGUAS_COMUNS = new Set([
  'santa maria',
  'sao jose',
  'bom jesus',
  'cruzeiro',
  'bonito',
  'vicosa',
  'valenca',
  'cachoeira',
  'palmeira',
  'itabaiana',
  'planaltina',
  'agua branca',
  'esperanca',
  'estrela',
  'bela vista',
  'sao francisco',
  'santa luzia',
  'sao cristovao',
  'rio verde',
  'ouro preto',
]);

const PREFIXOS_LOGRADOURO_REGEX =
  /^(?:rua|r\.?|avenida|av\.?|ave\.?|alameda|al\.?|travessa|tv\.?|trav\.?|pra[çc]a|p[çc]\.?|estrada|est\.?|rodovia|rod\.?|largo|lgo\.?|via|viela|beco|servid[ãa]o|loteamento|conjunto|quadra|setor|passagem|ladeira|alameda|parque|ponte|margem|marginal)\b/i;

const PALAVRAS_CHAVE_LOGRADOURO_NO_TEXTO =
  /\b(?:rua|r\.|avenida|av\.|ave\.|alameda|travessa|tv\.|pra[çc]a|p[çc]\.|estrada|rodovia|rod\.|largo|viela|beco|quadra|ladeira|servid[ãa]o|marginal)\b/i;

export interface AnaliseLocalizacaoResult {
  reconhecida: boolean;
  modoConsulta: ModoConsulta;
  precisaInterpretacaoGemini: boolean;
  localizacao: LocalizacaoIdentificada | null;
}

export function removerAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizarChave(texto: string): string {
  return removerAcentos(texto).toLowerCase().replace(/\s+/g, ' ').trim();
}

export function normalizarEspacos(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/**
 * Normaliza abreviações comuns de vias brasileiras (ex.: "Av. Paulista" -> "Avenida Paulista")
 * para evitar erro HTTP 400 ou resultados vazios na API ViaCEP.
 */
export function expandirAbreviacoesLogradouro(logradouro: string): string {
  let texto = normalizarEspacos(logradouro).replace(/[?!;]+$/g, '').trim();
  texto = texto.replace(/^(?:av|ave)\.?\s+/i, 'Avenida ');
  texto = texto.replace(/^(?:r)\.?\s+/i, 'Rua ');
  texto = texto.replace(/^(?:al)\.\s+/i, 'Alameda ');
  texto = texto.replace(/^(?:tv|trav)\.?\s+/i, 'Travessa ');
  texto = texto.replace(/^(?:p[çc])\.?\s+/i, 'Praça ');
  texto = texto.replace(/^(?:est)\.\s+/i, 'Estrada ');
  texto = texto.replace(/^(?:rod)\.?\s+/i, 'Rodovia ');
  texto = texto.replace(/^(?:lgo)\.?\s+/i, 'Largo ');
  texto = texto.replace(/\bav\.\s+/gi, 'Avenida ');
  texto = texto.replace(/\br\.\s+/gi, 'Rua ');
  // Remover pontos residuais que podem causar HTTP 400 na URL da ViaCEP
  texto = texto.replace(/\.+$/g, '').replace(/\s+\./g, ' ').trim();
  return normalizarEspacos(texto);
}

/**
 * Identifica se uma mensagem com dígitos (diferentes de 8) é na verdade uma consulta
 * de endereço contendo número predial ou nome de via com número (ex.: "Avenida Paulista, 1578, São Paulo"
 * ou "Rua 25 de Março, São Paulo"), e NÃO uma tentativa de digitar um CEP inválido como "12345-67".
 */
export function pareceLocalizacaoComNumeroDeRua(mensagem: string): boolean {
  const texto = (mensagem || '').trim();
  if (!texto) return false;

  // Padrão explícito de CEP malformado: "CEP 12345-67", "CEP: 1234", "12345-67"
  if (/\bcep\b\s*(?:[:=]|é|de|n[úu]mero)?\s*\d/i.test(texto)) {
    return false;
  }
  if (/\b\d{4,5}\s*-\s*\d{1,3}\b/.test(texto)) {
    return false;
  }

  const possuiTipoVia = PALAVRAS_CHAVE_LOGRADOURO_NO_TEXTO.test(texto);
  const ehPerguntaConceitualSobreDigitos =
    /\b\d{1,2}\s+(?:[úu]ltimos?|primeiros?|d[íi]gitos?|n[úu]meros?|algarismos?|caracteres?)\b/i.test(
      texto
    );
  if (!possuiTipoVia && !ehPerguntaConceitualSobreDigitos) {
    return false;
  }

  const digitos = texto.replace(/\D/g, '');
  // Números de rua/data/contagem normalmente têm de 1 a 5 dígitos (ex.: 3, 9, 25, 1000, 1578)
  return digitos.length >= 1 && digitos.length <= 5;
}

function extrairUfExplicita(texto: string): { textoSemUf: string; uf: string | null } {
  let atual = texto.trim();

  // Padrão explícito no final: ", SP", "- SP", "/SP", "(SP)", "em SP"
  const matchFinal = atual.match(
    /(?:^|[\s,\-/]+|\(\s*)(?:em\s+)?([A-Za-z]{2})\s*\)?\s*[?.!]*$/
  );
  if (matchFinal) {
    const candidata = matchFinal[1].toUpperCase();
    // Só aceitar sigla no final se for UF válida e estiver em maiúscula ou precedida por pontuação/separador explícito
    const trechoOriginal = matchFinal[0];
    const ehExplicita =
      matchFinal[1] === candidata || /[,/\-()]|\bem\s+/i.test(trechoOriginal);
    if (UFS_BRASIL.has(candidata) && ehExplicita) {
      atual = atual.slice(0, matchFinal.index).replace(/[\s,\-/()]+$/g, '').trim();
      return { textoSemUf: atual, uf: candidata };
    }
  }

  // Padrão explícito no meio seguido de vírgula ou fim: "São Paulo - SP,"
  const matchMeio = atual.match(/[\s,\-/]+([A-Z]{2})(?=[\s,;.!?]|$)/);
  if (matchMeio && UFS_BRASIL.has(matchMeio[1])) {
    const semUf = (
      atual.slice(0, matchMeio.index) +
      ' ' +
      atual.slice((matchMeio.index ?? 0) + matchMeio[0].length)
    )
      .replace(/\s+/g, ' ')
      .trim();
    return { textoSemUf: semUf, uf: matchMeio[1] };
  }

  return { textoSemUf: atual, uf: null };
}

function limparPrefixoPergunta(mensagem: string): {
  corpo: string;
  tinhaIntencaoCep: boolean;
} {
  let texto = normalizarEspacos(mensagem).replace(/[?!.]+$/g, '').trim();

  const saudacaoMatch = texto.match(
    /^(?:ol[aá]|oi|bom dia|boa tarde|boa noite)[,!\s]+(.+)$/i
  );
  if (saudacaoMatch) {
    texto = saudacaoMatch[1].trim();
  }

  const prefixosPerguntaCep = [
    /^(?:por favor,?\s*)?(?:voc[eê]\s+(?:sabe|pode(?:\s+me)?\s+(?:dizer|informar|ajudar\s+a\s+encontrar))?\s+)?(?:qual\s+(?:[ée]|seria)\s+o\s+cep\s+(?:de|da|do|das|dos|para|em|na|no)\s+)/i,
    /^(?:por favor,?\s*)?(?:qual\s+o\s+cep\s+(?:de|da|do|das|dos|para|em|na|no)\s+)/i,
    /^(?:por favor,?\s*)?(?:quero|queria|preciso|gostaria\s+de)\s+(?:saber|consultar|buscar|encontrar|ver)\s+o\s+cep\s+(?:de|da|do|das|dos|para|em|na|no)\s+/i,
    /^(?:consulte|consultar|busca|buscar|procure|procurar|encontre|encontrar|pesquise|pesquisar)\s+(?:o\s+)?cep\s+(?:de|da|do|das|dos|para|em|na|no)\s+/i,
    /^(?:me\s+(?:diga|informe|passe|fale)\s+)?(?:o\s+)?cep\s+(?:de|da|do|das|dos|para|em|na|no)\s+/i,
    /^cep\s*(?::|-)?\s*(?:de|da|do|das|dos)\s+/i,
  ];

  for (const regex of prefixosPerguntaCep) {
    if (regex.test(texto)) {
      const limpo = texto.replace(regex, '').replace(/,?\s*por favor$/i, '').trim();
      return { corpo: limpo, tinhaIntencaoCep: true };
    }
  }

  // Também aceita perguntas sobre "qual é o cep" sem preposição depois, ou endereços diretos
  const tinhaPalavraCepOuEndereco =
    /\bcep\b/i.test(texto) || PALAVRAS_CHAVE_LOGRADOURO_NO_TEXTO.test(texto);

  return {
    corpo: texto.replace(/,?\s*por favor$/i, '').trim(),
    tinhaIntencaoCep: tinhaPalavraCepOuEndereco,
  };
}

function parecePerguntaGeralConceitual(mensagem: string): boolean {
  const norm = normalizarChave(mensagem);

  // Perguntas conceituais ou cumprimentos sem referência a um local específico
  if (
    /^(?:oi|ola|bom dia|boa tarde|boa noite|tudo bem|obrigado|obrigada|valeu)\b/.test(norm) &&
    !norm.includes('cep') &&
    !PALAVRAS_CHAVE_LOGRADOURO_NO_TEXTO.test(mensagem)
  ) {
    return true;
  }

  if (
    /\b(?:como funciona|o que e|o que significa|para que serve|quantos digitos|quem criou|historia do cep|diferenca entre|por que o cep|significado)\b/.test(
      norm
    )
  ) {
    return true;
  }

  return false;
}

function dividirSegmentosLocalizacao(corpo: string): string[] {
  // Normalizar conectores de cidade/bairro mantendo "Praça da Sé", "Rio de Janeiro", "XV de Novembro" intactos
  const preparado = corpo
    .replace(/\s*,\s*(?:em|na|no)\s+/gi, ' | ')
    .replace(/\s*,\s*/g, ' | ')
    .replace(/\s+-\s+/g, ' | ')
    .replace(/\s+\/\s+/g, ' | ')
    .replace(/\s+(?:em|na\s+cidade\s+de|no\s+munic[ií]pio\s+de)\s+/gi, ' | ')
    .replace(/\s+(?:no|do)\s+bairro\s+/gi, ' | bairro ');

  return preparado
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

function resolverCidadeConhecida(
  trecho: string,
  ufExplicita: string | null
): { cidade: string; uf: string | null; ambigua: boolean; ehEstadoExplicitamente: boolean } | null {
  let limpo = trecho
    .replace(/^(?:cidade\s+de|munic[ií]pio\s+de|capital\s+de)\s+/i, '')
    .trim();

  const ehEstadoExplicitamente = /^(?:estado\s+(?:de|da|do)\s+)/i.test(trecho);
  if (ehEstadoExplicitamente) {
    limpo = trecho.replace(/^(?:estado\s+(?:de|da|do)\s+)/i, '').trim();
  }

  const chave = normalizarChave(limpo);

  if (ehEstadoExplicitamente && ESTADOS_NOME_PARA_UF[chave]) {
    const est = ESTADOS_NOME_PARA_UF[chave];
    return {
      cidade: '',
      uf: est.uf,
      ambigua: false,
      ehEstadoExplicitamente: true,
    };
  }

  if (CIDADES_PRINCIPAIS_UF[chave]) {
    const info = CIDADES_PRINCIPAIS_UF[chave];
    // Se usuário passou uma UF explicitamente que difere (raro, ex. homônimo), respeita a UF explícita
    return {
      cidade: info.nome,
      uf: ufExplicita ?? info.uf,
      ambigua: false,
      ehEstadoExplicitamente: false,
    };
  }

  if (ESTADOS_NOME_PARA_UF[chave]) {
    const est = ESTADOS_NOME_PARA_UF[chave];
    return {
      cidade: '',
      uf: ufExplicita ?? est.uf,
      ambigua: false,
      ehEstadoExplicitamente: true,
    };
  }

  if (CIDADES_AMBIGUAS_COMUNS.has(chave)) {
    return {
      cidade: limpo,
      uf: ufExplicita,
      ambigua: !ufExplicita,
      ehEstadoExplicitamente: false,
    };
  }

  // Se o usuário informou UF explícita (ex.: "Campina Grande - PB" ou "Ouro Preto - MG"), aceita a cidade
  if (ufExplicita && limpo.length >= 3) {
    return {
      cidade: limpo,
      uf: ufExplicita,
      ambigua: false,
      ehEstadoExplicitamente: false,
    };
  }

  return null;
}

function extrairBairroExplicito(segmento: string): string | null {
  const match = segmento.match(/^(?:no\s+|do\s+|da\s+)?bairro\s+(?:de\s+|da\s+|do\s+)?(.+)$/i);
  if (match) {
    return match[1].trim();
  }
  return null;
}

function ehNumeroPredialSegmento(segmento: string): string | null {
  const match = segmento.match(/^(?:n[º°.]?\s*)?(\d{1,5}[A-Za-z]?)$/);
  return match ? match[1] : null;
}

function montarResultadoIncompleto(
  escopo: EscopoLocalizacaoIncompleta,
  campos: Partial<LocalizacaoIdentificada>,
  motivo: string
): AnaliseLocalizacaoResult {
  return {
    reconhecida: true,
    modoConsulta: 'localizacao_para_cep',
    precisaInterpretacaoGemini: false,
    localizacao: {
      uf: campos.uf ?? null,
      cidade: campos.cidade ?? null,
      logradouro: campos.logradouro ?? null,
      bairro: campos.bairro ?? null,
      numero: campos.numero ?? null,
      escopoIncompleto: escopo,
      prontaParaViaCep: false,
      origemInterpretacao: 'deterministica',
      motivo,
    },
  };
}

/**
 * Analisa deterministicamente consultas de localização para CEP em português brasileiro.
 * Cobre casos como:
 * - "Qual é o CEP de São Paulo?" -> somente_cidade (pede bairro/rua)
 * - "Qual é o CEP do bairro Centro, em Fortaleza?" -> bairro_sem_logradouro (pede rua/avenida)
 * - "Qual é o CEP da Avenida Paulista, em São Paulo?" -> prontaParaViaCep = true
 * - "Qual é o CEP da Rua Barão do Rio Branco, Centro, Fortaleza - CE?" -> prontaParaViaCep = true
 */
export function analisarLocalizacaoDeterministica(mensagem: string): AnaliseLocalizacaoResult {
  const texto = normalizarEspacos(mensagem || '');
  if (!texto) {
    return {
      reconhecida: false,
      modoConsulta: 'pergunta_geral',
      precisaInterpretacaoGemini: false,
      localizacao: null,
    };
  }

  if (parecePerguntaGeralConceitual(texto)) {
    return {
      reconhecida: false,
      modoConsulta: 'pergunta_geral',
      precisaInterpretacaoGemini: false,
      localizacao: null,
    };
  }

  const { corpo, tinhaIntencaoCep } = limparPrefixoPergunta(texto);
  const { textoSemUf, uf: ufExplicita } = extrairUfExplicita(corpo);
  const chaveCorpo = normalizarChave(textoSemUf);

  // Caso: pergunta sobre o Brasil inteiro
  if (chaveCorpo === 'brasil' || chaveCorpo === 'do brasil') {
    return montarResultadoIncompleto(
      'somente_pais',
      {},
      'Localização muito genérica (país inteiro). É necessário informar estado, cidade e logradouro.'
    );
  }

  const segmentosBrutos = dividirSegmentosLocalizacao(textoSemUf);

  // Remover números prediais isolados como segmento (", 1578,") e capturar numero
  let numeroCapturado: string | null = null;
  const segmentos: string[] = [];
  for (const seg of segmentosBrutos) {
    const numSeg = ehNumeroPredialSegmento(seg);
    if (numSeg && segmentos.length > 0) {
      numeroCapturado = numSeg;
    } else {
      segmentos.push(seg);
    }
  }

  // Caso de segmento único (ex.: "São Paulo", "Minas Gerais", "Fortaleza", "Avenida Paulista")
  if (segmentos.length <= 1) {
    const unico = segmentos[0] ?? '';

    if (!unico && ufExplicita) {
      return montarResultadoIncompleto(
        'somente_estado',
        { uf: ufExplicita },
        `Apenas o estado (${ufExplicita}) foi informado. É necessário informar cidade e logradouro.`
      );
    }

    const bairroUnico = extrairBairroExplicito(unico);
    if (bairroUnico) {
      return montarResultadoIncompleto(
        'bairro_sem_logradouro',
        { bairro: bairroUnico, uf: ufExplicita },
        `Apenas o bairro "${bairroUnico}" foi informado, sem cidade ou logradouro.`
      );
    }

    const resolvida = unico ? resolverCidadeConhecida(unico, ufExplicita) : null;
    if (resolvida) {
      if (resolvida.ehEstadoExplicitamente) {
        return montarResultadoIncompleto(
          'somente_estado',
          { uf: resolvida.uf },
          `Apenas o estado (${resolvida.uf}) foi informado. Um estado possui milhões de CEPs; informe cidade e logradouro.`
        );
      }

      if (resolvida.ambigua || !resolvida.uf) {
        return montarResultadoIncompleto(
          'cidade_sem_uf',
          { cidade: resolvida.cidade },
          `Cidade "${resolvida.cidade}" sem UF definida. É necessário informar o estado (UF) e o logradouro.`
        );
      }

      return montarResultadoIncompleto(
        'somente_cidade',
        { cidade: resolvida.cidade, uf: resolvida.uf },
        `Cidade "${resolvida.cidade} - ${resolvida.uf}" identificada sem logradouro. Uma cidade inteira possui milhares de CEPs; informe a rua ou avenida.`
      );
    }

    // Se tem prefixo explícito de via (ex.: "Qual é o CEP da Avenida Paulista?"), mas sem cidade
    if (PREFIXOS_LOGRADOURO_REGEX.test(unico)) {
      const logradouroLimpo = expandirAbreviacoesLogradouro(unico);
      // Pode ser follow-up usando histórico recente — permitir tentativa com Gemini se disponível
      return {
        reconhecida: true,
        modoConsulta: 'localizacao_para_cep',
        precisaInterpretacaoGemini: true,
        localizacao: {
          uf: ufExplicita,
          cidade: null,
          logradouro: logradouroLimpo,
          bairro: null,
          numero: numeroCapturado,
          escopoIncompleto: 'sem_cidade',
          prontaParaViaCep: false,
          origemInterpretacao: 'deterministica',
          motivo: `Logradouro "${logradouroLimpo}" informado sem cidade definida.`,
        },
      };
    }

    // Se mencionou "cep" mas não bateu com cidade conhecida nem via, encaminha para interpretação Gemini
    if (tinhaIntencaoCep) {
      return {
        reconhecida: false,
        modoConsulta: 'pergunta_geral',
        precisaInterpretacaoGemini: true,
        localizacao: null,
      };
    }

    return {
      reconhecida: false,
      modoConsulta: 'pergunta_geral',
      precisaInterpretacaoGemini: false,
      localizacao: null,
    };
  }

  // Caso de 2 ou mais segmentos: [logradouro/bairro, ..., cidade]
  const ultimoSegmento = segmentos[segmentos.length - 1];
  const cidadeResolvida = resolverCidadeConhecida(ultimoSegmento, ufExplicita);

  if (!cidadeResolvida) {
    // Tentar se o primeiro segmento era cidade e o segundo era outra coisa, ou deixar Gemini interpretar
    return {
      reconhecida: false,
      modoConsulta: 'pergunta_geral',
      precisaInterpretacaoGemini: true,
      localizacao: null,
    };
  }

  if (cidadeResolvida.ehEstadoExplicitamente && segmentos.length === 2) {
    // Ex.: "Campinas, estado de São Paulo" -> primeiro segmento pode ser a cidade!
    const segAnterior = segmentos[0];
    const bairroAnt = extrairBairroExplicito(segAnterior);
    if (bairroAnt) {
      return montarResultadoIncompleto(
        'bairro_sem_logradouro',
        { bairro: bairroAnt, uf: cidadeResolvida.uf },
        `Bairro "${bairroAnt}" no estado ${cidadeResolvida.uf} sem cidade ou logradouro.`
      );
    }
    if (PREFIXOS_LOGRADOURO_REGEX.test(segAnterior)) {
      return montarResultadoIncompleto(
        'sem_cidade',
        {
          logradouro: expandirAbreviacoesLogradouro(segAnterior),
          uf: cidadeResolvida.uf,
        },
        `Logradouro "${segAnterior}" com estado ${cidadeResolvida.uf}, mas sem o nome da cidade.`
      );
    }
    return montarResultadoIncompleto(
      'somente_cidade',
      { cidade: segAnterior, uf: cidadeResolvida.uf },
      `Cidade "${segAnterior} - ${cidadeResolvida.uf}" identificada sem logradouro.`
    );
  }

  if (cidadeResolvida.ambigua || !cidadeResolvida.uf) {
    const primeiro = segmentos[0];
    const ehBairro = extrairBairroExplicito(primeiro);
    return montarResultadoIncompleto(
      'cidade_sem_uf',
      {
        cidade: cidadeResolvida.cidade,
        bairro: ehBairro,
        logradouro: ehBairro ? null : expandirAbreviacoesLogradouro(primeiro),
      },
      `A cidade "${cidadeResolvida.cidade}" precisa do estado (UF) para evitar ambiguidade.`
    );
  }

  const cidadeFinal = cidadeResolvida.cidade;
  const ufFinal = cidadeResolvida.uf;
  const anteriores = segmentos.slice(0, -1);

  let logradouroFinal: string | null = null;
  let bairroFinal: string | null = null;

  for (const parte of anteriores) {
    const bairroExtraido = extrairBairroExplicito(parte);
    if (bairroExtraido) {
      bairroFinal = bairroExtraido;
      continue;
    }

    if (!logradouroFinal && PREFIXOS_LOGRADOURO_REGEX.test(parte)) {
      // Também verificar se há número no final do próprio segmento da via (ex.: "Avenida Paulista 1578")
      const matchNumeroFim = parte.match(/^(.+?)\s+(?:n[º°.]?\s*)?(\d{1,5})$/i);
      if (matchNumeroFim && !/\bde\s*$/i.test(matchNumeroFim[1])) {
        logradouroFinal = expandirAbreviacoesLogradouro(matchNumeroFim[1]);
        numeroCapturado = numeroCapturado ?? matchNumeroFim[2];
      } else {
        logradouroFinal = expandirAbreviacoesLogradouro(parte);
      }
      continue;
    }

    if (!logradouroFinal && anteriores.length === 1) {
      // Ex.: "Centro, Fortaleza" vs "Paulista, São Paulo" — se o usuário disse explicitamente "bairro" antes, já caiu acima.
      // Se não há prefixo de via e parece um bairro comum (ex.: "Centro"), tratar com cautela!
      const chaveParte = normalizarChave(parte);
      const bairrosGenericos = new Set([
        'centro',
        'copacabana',
        'ipanema',
        'leblon',
        'botafogo',
        'tijuca',
        'moema',
        'pinheiros',
        'itaim bibi',
        'vila mariana',
        'perdizes',
        'santana',
        'tatuape',
        'aldeota',
        'meireles',
        'boa viagem',
        'savassi',
        'asa sul',
        'asa norte',
        'batel',
        'moinhos de vento',
        'barra',
        'pituba',
      ]);

      if (bairrosGenericos.has(chaveParte)) {
        bairroFinal = parte;
      } else {
        // Deixa Gemini desambiguar se disponível, ou usa como logradouro candidato se tiver >= 3 chars
        return {
          reconhecida: true,
          modoConsulta: 'localizacao_para_cep',
          precisaInterpretacaoGemini: true,
          localizacao: {
            uf: ufFinal,
            cidade: cidadeFinal,
            logradouro: expandirAbreviacoesLogradouro(parte),
            bairro: null,
            numero: numeroCapturado,
            escopoIncompleto: 'nenhum',
            prontaParaViaCep: true,
            origemInterpretacao: 'deterministica',
            motivo: `Localização parcial (${parte}, ${cidadeFinal} - ${ufFinal}) pode representar logradouro ou bairro.`,
          },
        };
      }
    } else if (logradouroFinal && !bairroFinal) {
      bairroFinal = parte;
    }
  }

  // Bairro sem logradouro (ex.: "bairro Centro, em Fortaleza")
  if (!logradouroFinal && bairroFinal) {
    return montarResultadoIncompleto(
      'bairro_sem_logradouro',
      {
        uf: ufFinal,
        cidade: cidadeFinal,
        bairro: bairroFinal,
      },
      `Bairro "${bairroFinal}" em ${cidadeFinal} - ${ufFinal} identificado sem logradouro. A busca da ViaCEP exige UF, cidade e nome da rua/avenida.`
    );
  }

  if (!logradouroFinal) {
    return montarResultadoIncompleto(
      'somente_cidade',
      { uf: ufFinal, cidade: cidadeFinal },
      `Cidade "${cidadeFinal} - ${ufFinal}" identificada sem logradouro.`
    );
  }

  if (cidadeFinal.length < 3 || logradouroFinal.length < 3) {
    return montarResultadoIncompleto(
      'parametros_curtos',
      {
        uf: ufFinal,
        cidade: cidadeFinal,
        logradouro: logradouroFinal,
        bairro: bairroFinal,
      },
      'A API ViaCEP exige pelo menos 3 caracteres para cidade e logradouro na pesquisa por endereço.'
    );
  }

  return {
    reconhecida: true,
    modoConsulta: 'localizacao_para_cep',
    precisaInterpretacaoGemini: false,
    localizacao: {
      uf: ufFinal,
      cidade: cidadeFinal,
      logradouro: logradouroFinal,
      bairro: bairroFinal,
      numero: numeroCapturado,
      escopoIncompleto: 'nenhum',
      prontaParaViaCep: true,
      origemInterpretacao: 'deterministica',
      motivo: `Localização identificada: ${ufFinal} / ${cidadeFinal} / ${logradouroFinal}${bairroFinal ? ` (bairro: ${bairroFinal})` : ''}.`,
    },
  };
}

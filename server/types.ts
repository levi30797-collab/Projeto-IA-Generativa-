export type TipoEntradaCep = 'cep_valido' | 'cep_invalido' | 'sem_cep';

export type ModoConsulta =
  | 'cep_para_endereco'
  | 'localizacao_para_cep'
  | 'pergunta_geral';

export type EscopoLocalizacaoIncompleta =
  | 'nenhum'
  | 'somente_pais'
  | 'somente_estado'
  | 'somente_cidade'
  | 'bairro_sem_logradouro'
  | 'cidade_sem_uf'
  | 'sem_cidade'
  | 'sem_logradouro'
  | 'parametros_curtos';

export interface LocalizacaoIdentificada {
  uf: string | null;
  cidade: string | null;
  logradouro: string | null;
  bairro: string | null;
  numero: string | null;
  escopoIncompleto: EscopoLocalizacaoIncompleta;
  prontaParaViaCep: boolean;
  origemInterpretacao: 'deterministica' | 'gemini';
  motivo: string;
}

export type StatusViaCep =
  | 'sucesso'
  | 'nao_encontrado'
  | 'erro_conexao'
  | 'resposta_invalida'
  | 'nao_consultada';

export type StatusGemini =
  | 'sucesso'
  | 'limite_atingido'
  | 'cota_esgotada'
  | 'indisponivel'
  | 'nao_utilizado';

export type CategoriaResultado =
  | 'sucesso'
  | 'cep_invalido'
  | 'cep_nao_encontrado'
  | 'endereco_nao_encontrado'
  | 'localizacao_incompleta'
  | 'erro_conexao'
  | 'erro_servidor'
  | 'limite_gemini'
  | 'pergunta_geral';

export interface EtapaExecutada {
  ordem: number;
  nome: string;
  status: 'sucesso' | 'aviso' | 'erro' | 'ignorado';
  detalhe: string;
}

export interface EnderecoViaCep {
  cep: string;
  logradouro: string;
  complemento: string;
  unidade?: string;
  bairro: string;
  localidade: string;
  uf: string;
  estado?: string;
  regiao?: string;
  ibge?: string;
  gia?: string;
  ddd?: string;
  siafi?: string;
  erro?: boolean | string;
}

export interface ResultadoViaCep {
  status: StatusViaCep;
  urlConsultada: string | null;
  httpStatus: number | null;
  tempoMs: number | null;
  endereco: EnderecoViaCep | null;
  enderecos: EnderecoViaCep[];
  totalRetornadoApi?: number;
  filtradoPorBairro?: boolean;
  cacheHit?: boolean;
  dadosBrutos: unknown;
  mensagemErro: string | null;
}

export interface RastreamentoTecnico {
  perguntaRecebida: string;
  validacaoOcorreu: boolean;
  origemValidacao: 'cliente' | 'servidor';
  algumaApiConsultada: boolean;
  apisConsultadas: string[];
  modoConsulta: ModoConsulta;
  digitosExtraidos: string;
  tipoEntrada: TipoEntradaCep;
  cepIdentificado: string | null;
  cepValido: boolean;
  motivoValidacaoCep: string;
  localizacaoIdentificada?: LocalizacaoIdentificada | null;
  totalResultadosViaCep?: number;
  apiConsultada: string | null;
  statusConsulta: StatusViaCep;
  httpStatus: number | null;
  tempoRespostaMs: number | null;
  dadosRetornados: unknown;
  statusGemini: StatusGemini;
  erroGemini: string | null;
  tentativasGemini: number;
  tempoGeminiMs: number | null;
  cacheViaCep?: boolean;
  cacheGemini?: boolean;
  categoriaResultado: CategoriaResultado;
  etapasExecutadas: EtapaExecutada[];
  respostaFinalGemini: string;
  timestamp: string;
}

export interface ChatApiRequest {
  mensagem: string;
  historico?: Array<{
    autor: 'usuario' | 'assistente';
    texto: string;
  }>;
}

export interface ChatApiResponse {
  sucesso: boolean;
  resposta: string;
  endereco: EnderecoViaCep | null;
  enderecos?: EnderecoViaCep[];
  rastreamento: RastreamentoTecnico;
  erro?: string;
}

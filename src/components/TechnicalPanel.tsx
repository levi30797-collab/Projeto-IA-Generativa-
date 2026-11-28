import { memo, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Globe,
  Hash,
  ListChecks,
  MessageSquareText,
  MinusCircle,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  CategoriaResultado,
  EtapaExecutada,
  ModoConsulta,
  RastreamentoTecnico,
  StatusViaCep,
} from '../types/chat';

interface TechnicalPanelProps {
  rastreamento: RastreamentoTecnico | null;
  historicoRastreamentos: Array<{ id: string; titulo: string; rastreamento: RastreamentoTecnico }>;
  mensagemSelecionadaId: string | null;
  onSelecionarMensagem: (id: string) => void;
  onVoltarAoChat?: () => void;
}

const ROTULOS_CATEGORIA: Record<
  CategoriaResultado,
  { rotulo: string; cor: string }
> = {
  sucesso: { rotulo: 'Consulta realizada · Sucesso', cor: 'text-blue-700' },
  cep_invalido: { rotulo: 'CEP inválido', cor: 'text-amber-700' },
  cep_nao_encontrado: { rotulo: 'CEP não encontrado', cor: 'text-amber-700' },
  endereco_nao_encontrado: { rotulo: 'Endereço não encontrado', cor: 'text-amber-700' },
  localizacao_incompleta: { rotulo: 'Localização genérica / incompleta', cor: 'text-blue-700' },
  erro_conexao: { rotulo: 'Erro de conexão', cor: 'text-red-700' },
  erro_servidor: { rotulo: 'Erro no servidor', cor: 'text-red-700' },
  limite_gemini: { rotulo: 'Limite da API Gemini', cor: 'text-amber-700' },
  pergunta_geral: { rotulo: 'Pergunta geral', cor: 'text-slate-600' },
};

function descreverStatusConsulta(
  status: StatusViaCep,
  modoConsulta?: ModoConsulta
): {
  rotulo: string;
  tom: 'sucesso' | 'aviso' | 'erro' | 'neutro';
} {
  switch (status) {
    case 'sucesso':
      return { rotulo: 'Consulta realizada com sucesso', tom: 'sucesso' };
    case 'nao_encontrado':
      return {
        rotulo:
          modoConsulta === 'localizacao_para_cep'
            ? 'Endereço não encontrado na ViaCEP'
            : 'CEP não encontrado na ViaCEP',
        tom: 'aviso',
      };
    case 'erro_conexao':
      return { rotulo: 'Erro de conexão com ViaCEP', tom: 'erro' };
    case 'resposta_invalida':
      return { rotulo: 'Resposta inválida da API', tom: 'erro' };
    default:
      return { rotulo: 'ViaCEP não consultada', tom: 'neutro' };
  }
}

function iconeEtapa(status: EtapaExecutada['status']) {
  switch (status) {
    case 'sucesso':
      return <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />;
    case 'aviso':
      return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />;
    case 'erro':
      return <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />;
    default:
      return <MinusCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />;
  }
}

export const TechnicalPanel = memo(function TechnicalPanel({
  rastreamento,
  historicoRastreamentos,
  mensagemSelecionadaId,
  onSelecionarMensagem,
  onVoltarAoChat,
}: TechnicalPanelProps) {
  const [jsonCopiado, setJsonCopiado] = useState(false);

  const jsonFormatado = useMemo(() => {
    if (
      rastreamento?.dadosRetornados === null ||
      rastreamento?.dadosRetornados === undefined
    ) {
      return null;
    }
    return JSON.stringify(rastreamento.dadosRetornados, null, 2);
  }, [rastreamento?.dadosRetornados]);

  async function copiarJson() {
    if (!jsonFormatado) return;
    try {
      await navigator.clipboard.writeText(jsonFormatado);
      setJsonCopiado(true);
      setTimeout(() => setJsonCopiado(false), 2000);
    } catch {
      setJsonCopiado(false);
    }
  }

  const loc = rastreamento?.localizacaoIdentificada;

  return (
    <aside
      aria-label="Área técnica de demonstração"
      className="h-full flex flex-col bg-white lg:border-l border-slate-200 overflow-hidden"
    >
      <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900 truncate">
              Área Técnica de Demonstração
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 truncate">
            Fluxo real: CEP ou Localização → ViaCEP → Gemini (com fallback)
          </p>
        </div>

        {onVoltarAoChat && (
          <button
            type="button"
            onClick={onVoltarAoChat}
            className="lg:hidden min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:text-blue-700 flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chat</span>
          </button>
        )}
      </div>

      {/* Seletor de interações anteriores quando houver mais de uma consulta */}
      {historicoRastreamentos.length > 1 && (
        <div className="shrink-0 px-4 sm:px-5 py-2.5 border-b border-slate-200 bg-white flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap shrink-0">
            Consultas:
          </span>
          <div className="flex items-center gap-1.5">
            {historicoRastreamentos.map((item, idx) => {
              const ativo = item.id === mensagemSelecionadaId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelecionarMensagem(item.id)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    ativo
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  #{idx + 1} · {item.titulo}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
        {!rastreamento ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
              <Code2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              Nenhuma consulta inspecionada ainda
            </h3>
            <p className="text-xs text-slate-500 mt-1.5 max-w-xs leading-relaxed">
              Envie um CEP ou um endereço/cidade no chat para acompanhar cada etapa executada no
              servidor: validação, consulta direta à ViaCEP e organização pelo Gemini.
            </p>
          </div>
        ) : (
          <>
            {/* Resumo direto de validação e consulta a APIs */}
            <section aria-labelledby="sec-resumo-execucao">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500">
                    Validação executada?
                  </div>
                  <div className="mt-1 text-xs font-bold text-slate-900">
                    {rastreamento.validacaoOcorreu
                      ? `Sim (${
                          rastreamento.origemValidacao === 'cliente'
                            ? 'no navegador'
                            : 'no servidor'
                        })`
                      : 'Não'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500">
                    APIs consultadas?
                  </div>
                  <div
                    className={`mt-1 text-xs font-bold ${
                      rastreamento.algumaApiConsultada ? 'text-blue-700' : 'text-slate-700'
                    }`}
                  >
                    {rastreamento.algumaApiConsultada
                      ? `Sim (${rastreamento.apisConsultadas.join(' · ')})`
                      : 'Não · Nenhuma API'}
                  </div>
                </div>
              </div>
            </section>

            {/* Etapas executadas no fluxo */}
            {rastreamento.etapasExecutadas && rastreamento.etapasExecutadas.length > 0 && (
              <section aria-labelledby="sec-etapas-executadas">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3
                    id="sec-etapas-executadas"
                    className="text-xs font-semibold text-slate-500 flex items-center gap-1.5"
                  >
                    <ListChecks className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                    <span>Etapas executadas</span>
                  </h3>
                  <span
                    className={`text-[11px] font-semibold ${
                      ROTULOS_CATEGORIA[rastreamento.categoriaResultado].cor
                    }`}
                  >
                    {ROTULOS_CATEGORIA[rastreamento.categoriaResultado].rotulo}
                  </span>
                </div>

                <ol className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  {rastreamento.etapasExecutadas.map((etapa) => (
                    <li key={etapa.ordem} className="flex items-start gap-2.5 text-xs">
                      {iconeEtapa(etapa.status)}
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {etapa.ordem}. {etapa.nome}
                        </p>
                        <p className="text-slate-600 leading-relaxed mt-0.5 break-words">
                          {etapa.detalhe}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <hr className="border-slate-100" />

            {/* 1. Pergunta recebida */}
            <section aria-labelledby="sec-pergunta-recebida">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3
                  id="sec-pergunta-recebida"
                  className="text-xs font-semibold text-slate-500 flex items-center gap-1.5"
                >
                  <MessageSquareText className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  <span>1. Pergunta recebida</span>
                </h3>
                <span className="text-[11px] font-medium text-slate-500">
                  {rastreamento.modoConsulta === 'localizacao_para_cep'
                    ? 'Sentido: Localização → CEP'
                    : rastreamento.modoConsulta === 'cep_para_endereco'
                      ? 'Sentido: CEP → Endereço'
                      : 'Pergunta aberta'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 break-words">
                {rastreamento.perguntaRecebida}
              </div>
            </section>

            <hr className="border-slate-100" />

            {/* 2. CEP ou Localização identificada */}
            <section aria-labelledby="sec-cep-identificado">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3
                  id="sec-cep-identificado"
                  className="text-xs font-semibold text-slate-500 flex items-center gap-1.5"
                >
                  <Hash className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  <span>
                    {rastreamento.modoConsulta === 'localizacao_para_cep'
                      ? '2. Localização identificada'
                      : '2. CEP identificado (servidor)'}
                  </span>
                </h3>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    rastreamento.cepValido || loc?.prontaParaViaCep
                      ? 'text-blue-700'
                      : rastreamento.tipoEntrada === 'cep_invalido' ||
                          rastreamento.modoConsulta === 'localizacao_para_cep'
                        ? 'text-amber-700'
                        : 'text-slate-600'
                  }`}
                >
                  {rastreamento.cepValido ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>8 dígitos válidos</span>
                    </>
                  ) : rastreamento.tipoEntrada === 'cep_invalido' ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>CEP inválido</span>
                    </>
                  ) : loc?.prontaParaViaCep ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pronta para ViaCEP</span>
                    </>
                  ) : rastreamento.modoConsulta === 'localizacao_para_cep' ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Localização incompleta</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      <span>Sem dígitos de CEP</span>
                    </>
                  )}
                </span>
              </div>

              {rastreamento.modoConsulta === 'localizacao_para_cep' && loc ? (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500">UF:</span>{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {loc.uf ?? 'Não informada'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Cidade:</span>{' '}
                      <span className="font-semibold text-slate-900">
                        {loc.cidade ?? 'Não informada'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500">Logradouro:</span>{' '}
                      <span className="font-semibold text-slate-900">
                        {loc.logradouro ?? 'Não informado'}
                      </span>
                    </div>
                    {loc.bairro && (
                      <div className="col-span-2">
                        <span className="text-slate-500">Bairro:</span>{' '}
                        <span className="font-semibold text-slate-900">{loc.bairro}</span>
                      </div>
                    )}
                  </div>
                  <p className="text-slate-600 leading-relaxed pt-1.5 border-t border-slate-200/70">
                    {loc.motivo}
                  </p>
                </div>
              ) : (
                <>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                      {rastreamento.digitosExtraidos
                        ? rastreamento.digitosExtraidos
                        : 'Nenhum dígito'}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {rastreamento.digitosExtraidos.length} dígito(s) extraído(s)
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {rastreamento.motivoValidacaoCep}
                  </p>
                </>
              )}
            </section>

            <hr className="border-slate-100" />

            {/* 3. API consultada */}
            <section aria-labelledby="sec-api-consultada">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3
                  id="sec-api-consultada"
                  className="text-xs font-semibold text-slate-500 flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  <span>3. API consultada</span>
                </h3>
                {(() => {
                  const statusInfo = descreverStatusConsulta(
                    rastreamento.statusConsulta,
                    rastreamento.modoConsulta
                  );
                  const cor =
                    statusInfo.tom === 'sucesso'
                      ? 'text-blue-700'
                      : statusInfo.tom === 'aviso'
                        ? 'text-amber-700'
                        : statusInfo.tom === 'erro'
                          ? 'text-red-700'
                          : 'text-slate-500';
                  return (
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${cor}`}>
                      {statusInfo.tom === 'aviso' && (
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {statusInfo.tom === 'erro' && (
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {statusInfo.tom === 'sucesso' && (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{statusInfo.rotulo}</span>
                    </span>
                  );
                })()}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-mono text-xs text-slate-900 break-all">
                  {rastreamento.apiConsultada ?? 'Nenhuma requisição externa executada'}
                </div>
                {(rastreamento.httpStatus !== null || rastreamento.tempoRespostaMs !== null) && (
                  <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>Método: GET</span>
                    {rastreamento.httpStatus !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>HTTP {rastreamento.httpStatus}</span>
                      </>
                    )}
                    {rastreamento.tempoRespostaMs !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {rastreamento.cacheViaCep
                            ? `Cache (${rastreamento.tempoRespostaMs} ms)`
                            : `${rastreamento.tempoRespostaMs} ms`}
                        </span>
                      </>
                    )}
                    {typeof rastreamento.totalResultadosViaCep === 'number' &&
                      rastreamento.totalResultadosViaCep > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{rastreamento.totalResultadosViaCep} resultado(s)</span>
                        </>
                      )}
                  </div>
                )}
              </div>
            </section>

            <hr className="border-slate-100" />

            {/* 4. Dados retornados */}
            <section aria-labelledby="sec-dados-retornados">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3
                  id="sec-dados-retornados"
                  className="text-xs font-semibold text-slate-500 flex items-center gap-1.5"
                >
                  <Code2 className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  <span>4. Dados retornados (ViaCEP)</span>
                </h3>
                {jsonFormatado && (
                  <button
                    type="button"
                    onClick={copiarJson}
                    className="min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    {jsonCopiado ? (
                      <>
                        <Check className="w-3 h-3 text-blue-600" aria-hidden="true" />
                        <span className="text-blue-700">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>Copiar JSON</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {jsonFormatado ? (
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs leading-relaxed overflow-auto max-h-80 tabular-nums">
                  {jsonFormatado}
                </pre>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                  Sem payload JSON retornado para esta interação.
                </div>
              )}
            </section>

            <hr className="border-slate-100" />

            {/* 5. Resposta final (Gemini ou Fallback) */}
            <section aria-labelledby="sec-resposta-gemini">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3
                  id="sec-resposta-gemini"
                  className="text-xs font-semibold text-slate-500 flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  <span>5. Resposta final</span>
                </h3>
                <span
                  className={`text-[11px] font-semibold ${
                    rastreamento.statusGemini === 'sucesso'
                      ? 'text-blue-700'
                      : rastreamento.statusGemini === 'nao_utilizado'
                        ? 'text-slate-500'
                        : 'text-amber-700'
                  }`}
                >
                  {rastreamento.statusGemini === 'sucesso'
                    ? rastreamento.cacheGemini
                      ? 'Cache local (Gemini)'
                      : 'Gerada pelo Gemini'
                    : rastreamento.statusGemini === 'nao_utilizado'
                      ? 'Gemini não utilizado'
                      : rastreamento.statusGemini === 'cota_esgotada'
                        ? 'Cota esgotada · Fallback ativo'
                        : rastreamento.statusGemini === 'limite_atingido'
                          ? 'Limite temporário · Fallback ativo'
                          : 'Gemini indisponível · Fallback ativo'}
                </span>
              </div>

              {rastreamento.tentativasGemini > 0 && (
                <div className="mb-2 flex items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                  <span>Tentativas Gemini: {rastreamento.tentativasGemini}</span>
                  {rastreamento.tempoGeminiMs !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Tempo total: {rastreamento.tempoGeminiMs} ms</span>
                    </>
                  )}
                </div>
              )}

              {rastreamento.erroGemini && (
                <p className="mb-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                  {rastreamento.erroGemini}
                </p>
              )}

              <div className="p-3 rounded-xl bg-blue-50/50 border border-blue-200/80 text-xs sm:text-[13px] text-slate-800 whitespace-pre-line leading-relaxed break-words">
                {rastreamento.respostaFinalGemini}
              </div>
            </section>
          </>
        )}
      </div>
    </aside>
  );
});

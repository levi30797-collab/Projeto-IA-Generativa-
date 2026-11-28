import { memo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  HelpCircle,
  MapPinned,
  User,
} from 'lucide-react';
import type { EnderecoViaCep, MensagemChat } from '../types/chat';

interface ChatMessageBubbleProps {
  mensagem: MensagemChat;
  selecionadaParaInspecao: boolean;
  onInspecionar: (mensagem: MensagemChat) => void;
}

function formatarEnderecoParaCopia(endereco: EnderecoViaCep): string {
  const partes = [
    endereco.logradouro,
    endereco.unidade,
    endereco.complemento,
    endereco.bairro,
    `${endereco.localidade} - ${endereco.uf}`,
    `CEP ${endereco.cep}`,
  ].filter((p) => Boolean(p && p.trim()));
  return partes.join(', ');
}

export const ChatMessageBubble = memo(function ChatMessageBubble({
  mensagem,
  selecionadaParaInspecao,
  onInspecionar,
}: ChatMessageBubbleProps) {
  const [copiado, setCopiado] = useState(false);
  const [cepCopiadoLista, setCepCopiadoLista] = useState<string | null>(null);
  const [mostrarTodosResultados, setMostrarTodosResultados] = useState(false);

  const ehUsuario = mensagem.autor === 'usuario';

  async function copiarEndereco() {
    if (!mensagem.endereco) return;
    try {
      await navigator.clipboard.writeText(formatarEnderecoParaCopia(mensagem.endereco));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }

  async function copiarCepItem(cep: string) {
    try {
      await navigator.clipboard.writeText(cep);
      setCepCopiadoLista(cep);
      setTimeout(() => setCepCopiadoLista(null), 1800);
    } catch {
      setCepCopiadoLista(null);
    }
  }

  if (ehUsuario) {
    return (
      <div className="flex justify-end items-end gap-2">
        <div className="max-w-[85%] sm:max-w-[78%]">
          <div className="bg-blue-600 text-white px-4 py-3 rounded-2xl rounded-br-sm text-[15px] leading-relaxed shadow-xs break-words">
            {mensagem.texto}
          </div>
          <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-slate-400 tabular-nums">
            <span>Você</span>
            <span aria-hidden="true">·</span>
            <span>{mensagem.horario}</span>
          </div>
        </div>
        <div
          className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 mb-5"
          aria-hidden="true"
        >
          <User className="w-4 h-4" />
        </div>
      </div>
    );
  }

  const categoria = mensagem.rastreamento?.categoriaResultado;
  const statusGemini = mensagem.rastreamento?.statusGemini;
  const listaEnderecos = mensagem.enderecos ?? [];
  const possuiMultiplosEnderecos = !mensagem.endereco && listaEnderecos.length > 0;
  const possuiDadosViaCep = Boolean(mensagem.endereco) || listaEnderecos.length > 0;

  const ehErroConexao =
    categoria === 'erro_conexao' || (mensagem.erro && !mensagem.rastreamento);
  const ehErroServidor = categoria === 'erro_servidor';
  const ehAvisoCepOuLocal =
    categoria === 'cep_invalido' ||
    categoria === 'cep_nao_encontrado' ||
    categoria === 'endereco_nao_encontrado' ||
    categoria === 'localizacao_incompleta';
  const ehFallbackGemini =
    statusGemini === 'limite_atingido' ||
    statusGemini === 'cota_esgotada' ||
    statusGemini === 'indisponivel';

  let avisoCabecalho: {
    texto: string;
    corTexto: string;
    tipo: 'erro' | 'aviso' | 'info';
  } | null = null;

  if (ehErroServidor) {
    avisoCabecalho = {
      texto: 'Erro no servidor',
      corTexto: 'text-red-700',
      tipo: 'erro',
    };
  } else if (ehErroConexao) {
    avisoCabecalho = {
      texto: 'Não foi possível acessar o serviço',
      corTexto: 'text-red-700',
      tipo: 'erro',
    };
  } else if (categoria === 'cep_invalido') {
    avisoCabecalho = {
      texto: 'CEP inválido · Exige exatamente 8 dígitos',
      corTexto: 'text-amber-700',
      tipo: 'aviso',
    };
  } else if (categoria === 'cep_nao_encontrado') {
    avisoCabecalho = {
      texto: 'CEP não encontrado na base ViaCEP',
      corTexto: 'text-amber-700',
      tipo: 'aviso',
    };
  } else if (categoria === 'endereco_nao_encontrado') {
    avisoCabecalho = {
      texto: 'Nenhum CEP encontrado para este endereço na ViaCEP',
      corTexto: 'text-amber-700',
      tipo: 'aviso',
    };
  } else if (categoria === 'localizacao_incompleta') {
    avisoCabecalho = {
      texto: 'Localização genérica · Informações adicionais necessárias',
      corTexto: 'text-blue-700',
      tipo: 'info',
    };
  } else if (ehFallbackGemini) {
    const origemFallback = possuiDadosViaCep
      ? 'Resposta direta da ViaCEP'
      : 'Fallback automático ativo';
    avisoCabecalho = {
      texto:
        statusGemini === 'cota_esgotada'
          ? `Cota da API Gemini esgotada · ${origemFallback}`
          : statusGemini === 'limite_atingido'
            ? `Limite temporário da API Gemini atingido · ${origemFallback}`
            : `IA temporariamente indisponível · ${origemFallback}`,
      corTexto: 'text-amber-700',
      tipo: 'aviso',
    };
  }

  const itensVisiveis = mostrarTodosResultados
    ? listaEnderecos
    : listaEnderecos.slice(0, 6);

  return (
    <div className="flex justify-start items-end gap-2">
      <div
        className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mb-5"
        aria-hidden="true"
      >
        <Bot className="w-4 h-4" />
      </div>

      <div className="max-w-[88%] sm:max-w-[82%] min-w-0">
        <div
          className={`px-4 py-3.5 rounded-2xl rounded-bl-sm border shadow-xs text-[15px] leading-relaxed ${
            ehErroConexao || ehErroServidor
              ? 'bg-red-50/70 border-red-200 text-slate-900'
              : categoria === 'localizacao_incompleta'
                ? 'bg-blue-50/40 border-blue-200 text-slate-900'
                : ehAvisoCepOuLocal
                  ? 'bg-amber-50/40 border-amber-200 text-slate-900'
                  : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          {avisoCabecalho && (
            <div
              className={`flex items-center gap-2 text-xs font-semibold mb-2 ${avisoCabecalho.corTexto}`}
            >
              {avisoCabecalho.tipo === 'erro' ? (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : avisoCabecalho.tipo === 'info' ? (
                <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{avisoCabecalho.texto}</span>
            </div>
          )}

          <p className="whitespace-pre-line break-words">{mensagem.texto}</p>

          {/* Ficha única estruturada com os dados reais retornados pelo ViaCEP */}
          {mensagem.endereco && (
            <div className="mt-3.5 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                  <MapPinned className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Dados oficiais ViaCEP</span>
                </div>
                <button
                  type="button"
                  onClick={copiarEndereco}
                  className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copiado ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                      <span className="text-blue-700">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs bg-slate-50 rounded-xl p-3 border border-slate-200/80">
                <div>
                  <dt className="text-slate-500 font-medium">CEP</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {mensagem.endereco.cep}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-medium">Cidade / Estado</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">
                    {mensagem.endereco.localidade}
                    {mensagem.endereco.estado
                      ? `, ${mensagem.endereco.estado} (${mensagem.endereco.uf})`
                      : ` - ${mensagem.endereco.uf}`}
                  </dd>
                </div>
                {mensagem.endereco.logradouro && (
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500 font-medium">Logradouro</dt>
                    <dd className="text-slate-900 font-medium mt-0.5">
                      {mensagem.endereco.logradouro}
                    </dd>
                  </div>
                )}
                {mensagem.endereco.bairro && (
                  <div>
                    <dt className="text-slate-500 font-medium">Bairro</dt>
                    <dd className="text-slate-900 font-medium mt-0.5">
                      {mensagem.endereco.bairro}
                    </dd>
                  </div>
                )}
                {mensagem.endereco.complemento && (
                  <div>
                    <dt className="text-slate-500 font-medium">Complemento</dt>
                    <dd className="text-slate-900 font-medium mt-0.5">
                      {mensagem.endereco.complemento}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {/* Lista organizada de múltiplos endereços/CEPs retornados pela pesquisa por localização */}
          {possuiMultiplosEnderecos && (
            <div className="mt-3.5 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                  <MapPinned className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Endereços e CEPs encontrados ({listaEnderecos.length})
                  </span>
                </div>
              </div>

              <ul className="bg-slate-50 rounded-xl border border-slate-200/80 divide-y divide-slate-200/80">
                {itensVisiveis.map((item, idx) => {
                  const itemCopiado = cepCopiadoLista === item.cep;
                  return (
                    <li
                      key={`${item.cep}-${idx}`}
                      className="p-3 flex items-start justify-between gap-2.5 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono tabular-nums font-bold text-sm text-blue-700">
                          {item.cep}
                        </div>
                        <div className="font-semibold text-slate-900 break-words">
                          {item.logradouro || 'Logradouro não especificado'}
                          {item.complemento ? ` · ${item.complemento}` : ''}
                        </div>
                        {item.unidade && (
                          <div className="text-slate-600 break-words">{item.unidade}</div>
                        )}
                        <div className="text-slate-500 break-words">
                          {[item.bairro, `${item.localidade} - ${item.uf}`]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => copiarCepItem(item.cep)}
                        aria-label={`Copiar CEP ${item.cep}`}
                        className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 transition-colors flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                      >
                        {itemCopiado ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                            <span className="text-blue-700">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Copiar</span>
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {listaEnderecos.length > 6 && (
                <button
                  type="button"
                  onClick={() => setMostrarTodosResultados((prev) => !prev)}
                  className="mt-2 w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-blue-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {mostrarTodosResultados ? (
                    <>
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      <span>Mostrar apenas os 6 primeiros</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      <span>Ver todos os {listaEnderecos.length} resultados</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 tabular-nums">
          <span>Assistente</span>
          <span aria-hidden="true">·</span>
          <span>{mensagem.horario}</span>
          {mensagem.rastreamento && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onInspecionar(mensagem)}
                className={`inline-flex items-center gap-1 py-1 px-1.5 -my-1 rounded-md font-medium transition-colors cursor-pointer ${
                  selecionadaParaInspecao
                    ? 'text-blue-700 bg-blue-50'
                    : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100'
                }`}
              >
                <Code2 className="w-3 h-3" aria-hidden="true" />
                <span>
                  {selecionadaParaInspecao ? 'Inspecionando dados' : 'Ver painel técnico'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
});

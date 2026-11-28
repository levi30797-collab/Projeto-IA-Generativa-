import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  gerarRespostaDiretaSemGemini,
  gerarRespostaFallbackOrganizada,
  interpretarIntencaoLocalizacaoComGemini,
  organizarRespostaFinal,
  type ResultadoOrganizacaoGemini,
} from './server/geminiService.ts';
import { analisarLocalizacaoDeterministica } from './server/locationService.ts';
import {
  consultarViaCep,
  consultarViaCepPorLocalizacao,
  extrairEValidarCep,
} from './server/viaCepService.ts';
import type {
  CategoriaResultado,
  ChatApiRequest,
  ChatApiResponse,
  EtapaExecutada,
  LocalizacaoIdentificada,
  ModoConsulta,
  RastreamentoTecnico,
  ResultadoViaCep,
  StatusGemini,
} from './server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function iniciarServidor() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      servico: 'Assistente Inteligente de Consulta de CEP',
      geminiConfigurado: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.post('/api/chat', async (req, res) => {
    const corpo = req.body as Partial<ChatApiRequest> | undefined;
    const mensagem = typeof corpo?.mensagem === 'string' ? corpo.mensagem.trim() : '';

    if (!mensagem) {
      return res.status(400).json({
        sucesso: false,
        resposta:
          'Por favor, digite uma pergunta, informe um CEP de 8 dígitos ou envie um endereço para consultar.',
        endereco: null,
        enderecos: [],
        erro: 'Mensagem vazia.',
      });
    }

    if (mensagem.length > 500) {
      return res.status(400).json({
        sucesso: false,
        resposta:
          'A mensagem enviada é muito longa. Por favor, envie uma pergunta mais curta (até 500 caracteres).',
        endereco: null,
        enderecos: [],
        erro: 'Mensagem excede 500 caracteres.',
      });
    }

    const etapasExecutadas: EtapaExecutada[] = [];

    // 1. Extrair dígitos numéricos e validar no servidor SEM depender do Gemini
    const validacaoCep = extrairEValidarCep(mensagem);

    etapasExecutadas.push({
      ordem: 1,
      nome: 'Extração e validação numérica do CEP',
      status:
        validacaoCep.tipoEntrada === 'cep_valido'
          ? 'sucesso'
          : validacaoCep.tipoEntrada === 'cep_invalido'
            ? 'erro'
            : 'aviso',
      detalhe: validacaoCep.motivo,
    });

    // Se houver menos ou mais de 8 dígitos (CEP inválido), interromper imediatamente sem consultar ViaCEP nem Gemini
    if (validacaoCep.tipoEntrada === 'cep_invalido') {
      const mensagemInvalida = 'CEP inválido. Digite um CEP com exatamente 8 números.';

      etapasExecutadas.push(
        {
          ordem: 2,
          nome: 'Consulta direta à API ViaCEP',
          status: 'ignorado',
          detalhe: 'Não consultada: processamento interrompido após validação de CEP inválido.',
        },
        {
          ordem: 3,
          nome: 'Organização da resposta (Google Gemini)',
          status: 'ignorado',
          detalhe: 'Não utilizado: processamento interrompido após validação de CEP inválido.',
        }
      );

      const rastreamentoInvalido: RastreamentoTecnico = {
        perguntaRecebida: mensagem,
        validacaoOcorreu: true,
        origemValidacao: 'servidor',
        algumaApiConsultada: false,
        apisConsultadas: [],
        modoConsulta: 'cep_para_endereco',
        digitosExtraidos: validacaoCep.digitosExtraidos,
        tipoEntrada: validacaoCep.tipoEntrada,
        cepIdentificado: validacaoCep.cepLimpo,
        cepValido: false,
        motivoValidacaoCep: validacaoCep.motivo,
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
        cacheViaCep: false,
        cacheGemini: false,
        categoriaResultado: 'cep_invalido',
        etapasExecutadas,
        respostaFinalGemini: mensagemInvalida,
        timestamp: new Date().toISOString(),
      };

      return res.status(200).json({
        sucesso: false,
        resposta: mensagemInvalida,
        endereco: null,
        enderecos: [],
        rastreamento: rastreamentoInvalido,
      } satisfies ChatApiResponse);
    }

    // 2. Identificar sentido da consulta (CEP -> Endereço, Localização -> CEP ou Pergunta geral)
    let modoConsulta: ModoConsulta =
      validacaoCep.tipoEntrada === 'cep_valido' ? 'cep_para_endereco' : 'pergunta_geral';
    let localizacaoIdentificada: LocalizacaoIdentificada | null = null;
    const apisConsultadas: string[] = [];

    let falhaPrevGeminiStatus: StatusGemini | null = null;
    let falhaPrevGeminiErro: string | null = null;
    let respostaDiretaInterpretacao: string | null = null;
    let tentativasGeminiExtras = 0;
    let tempoGeminiExtrasMs = 0;

    if (validacaoCep.tipoEntrada === 'sem_cep') {
      const analiseDet = analisarLocalizacaoDeterministica(mensagem);
      modoConsulta = analiseDet.modoConsulta;
      localizacaoIdentificada = analiseDet.localizacao;

      if (analiseDet.precisaInterpretacaoGemini) {
        const interpretacaoGemini = await interpretarIntencaoLocalizacaoComGemini({
          mensagemUsuario: mensagem,
          historico: corpo?.historico,
        });
        tentativasGeminiExtras += interpretacaoGemini.tentativas;
        tempoGeminiExtrasMs += interpretacaoGemini.tempoMs;

        if (interpretacaoGemini.sucesso) {
          apisConsultadas.push('Google Gemini (interpretação)');
          modoConsulta = interpretacaoGemini.modoConsulta;
          localizacaoIdentificada = interpretacaoGemini.localizacao;
          respostaDiretaInterpretacao = interpretacaoGemini.respostaGeralDireta ?? null;
        } else {
          falhaPrevGeminiStatus = interpretacaoGemini.statusGemini;
          falhaPrevGeminiErro = interpretacaoGemini.erroGemini;
        }
      }

      if (modoConsulta === 'localizacao_para_cep' && localizacaoIdentificada) {
        etapasExecutadas.push({
          ordem: etapasExecutadas.length + 1,
          nome: 'Análise de localização para busca reversa de CEP',
          status: localizacaoIdentificada.prontaParaViaCep ? 'sucesso' : 'aviso',
          detalhe: localizacaoIdentificada.motivo,
        });
      }
    }

    // 3. Consultar diretamente a API ViaCEP (priorizando cache quando disponível)
    let resultadoViaCep: ResultadoViaCep = {
      status: 'nao_consultada',
      urlConsultada: null,
      httpStatus: null,
      tempoMs: null,
      endereco: null,
      enderecos: [],
      cacheHit: false,
      dadosBrutos: null,
      mensagemErro: null,
    };

    if (modoConsulta === 'cep_para_endereco' && validacaoCep.valido && validacaoCep.cepLimpo) {
      resultadoViaCep = await consultarViaCep(validacaoCep.cepLimpo);
      apisConsultadas.push(resultadoViaCep.cacheHit ? 'ViaCEP (cache)' : 'ViaCEP');

      etapasExecutadas.push({
        ordem: etapasExecutadas.length + 1,
        nome: 'Consulta direta à API ViaCEP (CEP → Endereço)',
        status:
          resultadoViaCep.status === 'sucesso'
            ? 'sucesso'
            : resultadoViaCep.status === 'nao_encontrado'
              ? 'aviso'
              : 'erro',
        detalhe:
          resultadoViaCep.status === 'sucesso'
            ? resultadoViaCep.cacheHit
              ? `Dados recuperados do cache local em ${resultadoViaCep.tempoMs} ms (${resultadoViaCep.urlConsultada}).`
              : `Dados recebidos de ${resultadoViaCep.urlConsultada} (HTTP ${resultadoViaCep.httpStatus} em ${resultadoViaCep.tempoMs} ms).`
            : resultadoViaCep.mensagemErro || 'Falha ao consultar ViaCEP.',
      });
    } else if (
      modoConsulta === 'localizacao_para_cep' &&
      localizacaoIdentificada?.prontaParaViaCep &&
      localizacaoIdentificada.uf &&
      localizacaoIdentificada.cidade &&
      localizacaoIdentificada.logradouro
    ) {
      resultadoViaCep = await consultarViaCepPorLocalizacao({
        uf: localizacaoIdentificada.uf,
        cidade: localizacaoIdentificada.cidade,
        logradouro: localizacaoIdentificada.logradouro,
        bairro: localizacaoIdentificada.bairro,
        numero: localizacaoIdentificada.numero,
      });
      apisConsultadas.push(resultadoViaCep.cacheHit ? 'ViaCEP (cache)' : 'ViaCEP');

      etapasExecutadas.push({
        ordem: etapasExecutadas.length + 1,
        nome: 'Consulta à API ViaCEP por endereço (/ws/UF/CIDADE/LOGRADOURO/json/)',
        status:
          resultadoViaCep.status === 'sucesso'
            ? 'sucesso'
            : resultadoViaCep.status === 'nao_encontrado'
              ? 'aviso'
              : 'erro',
        detalhe:
          resultadoViaCep.status === 'sucesso'
            ? resultadoViaCep.cacheHit
              ? `${resultadoViaCep.enderecos.length} resultado(s) recuperado(s) do cache local em ${resultadoViaCep.tempoMs} ms (${resultadoViaCep.urlConsultada}).`
              : `${resultadoViaCep.enderecos.length} resultado(s) retornado(s) por ${resultadoViaCep.urlConsultada} (HTTP ${resultadoViaCep.httpStatus} em ${resultadoViaCep.tempoMs} ms).`
            : resultadoViaCep.mensagemErro || 'Nenhum resultado encontrado na ViaCEP.',
      });
    } else if (modoConsulta === 'localizacao_para_cep') {
      etapasExecutadas.push({
        ordem: etapasExecutadas.length + 1,
        nome: 'Consulta à API ViaCEP por endereço',
        status: 'ignorado',
        detalhe:
          'Não consultada: localização muito genérica ou faltam parâmetros obrigatórios (UF, cidade e logradouro com >= 3 caracteres).',
      });
    } else {
      etapasExecutadas.push({
        ordem: etapasExecutadas.length + 1,
        nome: 'Consulta direta à API ViaCEP',
        status: 'ignorado',
        detalhe: 'Não consultada porque nenhum CEP ou endereço específico foi informado.',
      });
    }

    // 4. Eliminar chamadas desnecessárias ao Gemini quando houver resposta direta/já obtida ou cache
    let resultadoGemini: ResultadoOrganizacaoGemini;
    const respostaDireta = gerarRespostaDiretaSemGemini({
      modoConsulta,
      validacaoCep,
      localizacao: localizacaoIdentificada,
      resultadoViaCep,
    });

    if (respostaDireta) {
      resultadoGemini = {
        texto: respostaDireta,
        statusGemini: 'nao_utilizado',
        erroGemini: null,
        tentativas: tentativasGeminiExtras,
        tempoMs: tempoGeminiExtrasMs,
        cacheHit: false,
      };
    } else if (modoConsulta === 'pergunta_geral' && respostaDiretaInterpretacao) {
      // Aproveita a resposta gerada na etapa única de interpretação, evitando segunda chamada ao Gemini
      resultadoGemini = {
        texto: respostaDiretaInterpretacao,
        statusGemini: 'sucesso',
        erroGemini: null,
        tentativas: tentativasGeminiExtras,
        tempoMs: tempoGeminiExtrasMs,
        cacheHit: false,
      };
    } else if (
      falhaPrevGeminiStatus &&
      (falhaPrevGeminiStatus === 'cota_esgotada' ||
        falhaPrevGeminiStatus === 'limite_atingido' ||
        falhaPrevGeminiStatus === 'indisponivel')
    ) {
      resultadoGemini = {
        texto: gerarRespostaFallbackOrganizada({
          modoConsulta,
          validacaoCep,
          localizacao: localizacaoIdentificada,
          resultadoViaCep,
          motivoFallback: falhaPrevGeminiStatus,
        }),
        statusGemini: falhaPrevGeminiStatus,
        erroGemini: falhaPrevGeminiErro,
        tentativas: tentativasGeminiExtras,
        tempoMs: tempoGeminiExtrasMs,
        cacheHit: false,
      };
    } else {
      resultadoGemini = await organizarRespostaFinal({
        mensagemUsuario: mensagem,
        modoConsulta,
        validacaoCep,
        localizacao: localizacaoIdentificada,
        resultadoViaCep,
        historico: corpo?.historico,
      });
      resultadoGemini.tentativas += tentativasGeminiExtras;
      resultadoGemini.tempoMs += tempoGeminiExtrasMs;
    }

    if (resultadoGemini.statusGemini === 'sucesso') {
      const rotuloGemini = resultadoGemini.cacheHit ? 'Google Gemini (cache)' : 'Google Gemini';
      if (!apisConsultadas.some((a) => a.startsWith('Google Gemini'))) {
        apisConsultadas.push(rotuloGemini);
      }
    } else if (
      resultadoGemini.statusGemini !== 'nao_utilizado' &&
      !apisConsultadas.some((a) => a.startsWith('Google Gemini'))
    ) {
      apisConsultadas.push('Google Gemini (tentativa · fallback acionado)');
    }

    const sufixoTentativas = `${resultadoGemini.tentativas} tentativa(s) · ${resultadoGemini.tempoMs} ms`;
    etapasExecutadas.push({
      ordem: etapasExecutadas.length + 1,
      nome: 'Organização da resposta (Google Gemini)',
      status:
        resultadoGemini.statusGemini === 'sucesso'
          ? 'sucesso'
          : resultadoGemini.statusGemini === 'nao_utilizado'
            ? 'ignorado'
            : 'aviso',
      detalhe:
        resultadoGemini.statusGemini === 'sucesso'
          ? resultadoGemini.cacheHit
            ? 'Resposta recuperada instantaneamente do cache em memória.'
            : `Resposta gerada pelo Gemini (${sufixoTentativas}).`
          : resultadoGemini.statusGemini === 'nao_utilizado'
            ? 'Não utilizado: resposta objetiva exibida diretamente para reduzir tempo de espera.'
            : `${resultadoGemini.erroGemini} (${sufixoTentativas}). Resposta organizada automaticamente via fallback sem interromper o atendimento.`,
    });

    // 5. Classificar o resultado preservando todas as categorias anteriores + novos casos de localização
    let categoriaResultado: CategoriaResultado = 'sucesso';
    if (modoConsulta === 'pergunta_geral') {
      categoriaResultado =
        resultadoGemini.statusGemini === 'limite_atingido' ||
        resultadoGemini.statusGemini === 'cota_esgotada'
          ? 'limite_gemini'
          : 'pergunta_geral';
    } else if (
      modoConsulta === 'localizacao_para_cep' &&
      localizacaoIdentificada &&
      !localizacaoIdentificada.prontaParaViaCep
    ) {
      categoriaResultado = 'localizacao_incompleta';
    } else if (resultadoViaCep.status === 'nao_encontrado') {
      categoriaResultado =
        modoConsulta === 'localizacao_para_cep'
          ? 'endereco_nao_encontrado'
          : 'cep_nao_encontrado';
    } else if (
      resultadoViaCep.status === 'erro_conexao' ||
      resultadoViaCep.status === 'resposta_invalida'
    ) {
      categoriaResultado = 'erro_conexao';
    } else {
      categoriaResultado = 'sucesso';
    }

    const rastreamento: RastreamentoTecnico = {
      perguntaRecebida: mensagem,
      validacaoOcorreu: true,
      origemValidacao: 'servidor',
      algumaApiConsultada: apisConsultadas.length > 0,
      apisConsultadas,
      modoConsulta,
      digitosExtraidos: validacaoCep.digitosExtraidos,
      tipoEntrada: validacaoCep.tipoEntrada,
      cepIdentificado: validacaoCep.cepLimpo,
      cepValido: validacaoCep.valido,
      motivoValidacaoCep: validacaoCep.motivo,
      localizacaoIdentificada,
      totalResultadosViaCep: resultadoViaCep.enderecos.length,
      apiConsultada: resultadoViaCep.urlConsultada,
      statusConsulta: resultadoViaCep.status,
      httpStatus: resultadoViaCep.httpStatus,
      tempoRespostaMs: resultadoViaCep.tempoMs,
      dadosRetornados: resultadoViaCep.dadosBrutos,
      statusGemini: resultadoGemini.statusGemini,
      erroGemini: resultadoGemini.erroGemini,
      tentativasGemini: resultadoGemini.tentativas,
      tempoGeminiMs: resultadoGemini.tempoMs,
      cacheViaCep: Boolean(resultadoViaCep.cacheHit),
      cacheGemini: Boolean(resultadoGemini.cacheHit),
      categoriaResultado,
      etapasExecutadas,
      respostaFinalGemini: resultadoGemini.texto,
      timestamp: new Date().toISOString(),
    };

    const payload: ChatApiResponse = {
      sucesso:
        categoriaResultado === 'sucesso' ||
        categoriaResultado === 'pergunta_geral' ||
        categoriaResultado === 'localizacao_incompleta',
      resposta: resultadoGemini.texto,
      endereco: resultadoViaCep.endereco,
      enderecos: resultadoViaCep.enderecos,
      rastreamento,
    };

    return res.json(payload);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor rodando em http://0.0.0.0:${PORT}`);
  });
}

iniciarServidor().catch((err) => {
  console.error('Falha fatal ao iniciar o servidor:', err);
  process.exit(1);
});

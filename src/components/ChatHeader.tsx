import { memo } from 'react';
import { MapPin, RotateCcw, Code2, MessageSquare } from 'lucide-react';

interface ChatHeaderProps {
  abaAtiva: 'chat' | 'tecnico';
  onTrocarAba: (aba: 'chat' | 'tecnico') => void;
  onNovaConversa: () => void;
  possuiRastreamento: boolean;
}

export const ChatHeader = memo(function ChatHeader({
  abaAtiva,
  onTrocarAba,
  onNovaConversa,
  possuiRastreamento,
}: ChatHeaderProps) {
  return (
    <header className="shrink-0 bg-white border-b border-slate-200 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
            Assistente de CEP
          </h1>
        </div>

        {/* Alternador mobile entre Conversa e Área Técnica */}
        <div
          className="flex lg:hidden items-center bg-slate-100 p-1 rounded-xl shrink-0"
          role="tablist"
          aria-label="Alternar visualização"
        >
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === 'chat'}
            onClick={() => onTrocarAba('chat')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              abaAtiva === 'chat'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chat</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === 'tecnico'}
            onClick={() => onTrocarAba('tecnico')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              abaAtiva === 'tecnico'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Técnico</span>
            {possuiRastreamento && abaAtiva !== 'tecnico' && (
              <span className="sr-only">Dados disponíveis</span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onNovaConversa}
          title="Iniciar nova conversa"
          className="min-h-[44px] px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-medium text-slate-700 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Nova conversa</span>
        </button>
      </div>
    </header>
  );
});

import { memo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { SendHorizontal } from 'lucide-react';

interface ChatComposerProps {
  onEnviar: (mensagem: string) => void;
  carregando: boolean;
}

export const ChatComposer = memo(function ChatComposer({
  onEnviar,
  carregando,
}: ChatComposerProps) {
  const [texto, setTexto] = useState('');

  const podeEnviar = texto.trim().length > 0 && !carregando;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!podeEnviar) return;
    onEnviar(texto.trim());
    setTexto('');
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (podeEnviar) {
        onEnviar(texto.trim());
        setTexto('');
      }
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 bg-white border-t border-slate-200 px-3 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex items-center gap-2.5">
        <label htmlFor="campo-mensagem-cep" className="sr-only">
          Digite sua pergunta ou CEP
        </label>
        <input
          id="campo-mensagem-cep"
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={carregando}
          maxLength={500}
          placeholder="Digite um CEP ou faça uma pergunta..."
          autoComplete="off"
          inputMode="text"
          className="flex-1 min-h-[48px] px-4 rounded-xl bg-slate-100 text-slate-900 placeholder:text-slate-500 text-[15px] border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none transition-colors disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!podeEnviar}
          aria-label="Enviar mensagem"
          className="min-h-[48px] px-4 sm:px-5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <span className="hidden sm:inline">Enviar</span>
          <SendHorizontal className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
});

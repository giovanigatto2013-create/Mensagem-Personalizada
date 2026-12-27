import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ className?: string }> = ({
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-black text-white px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${className}`}
      >
        <Download className="w-3.5 h-3.5" />
        Instalar aplicativo
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${className}`}
        >
          <Download className="w-3.5 h-3.5" />
          Instalar no iPhone/iPad
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/apple-touch-icon.png"
                    alt="Ícone do aplicativo"
                    className="w-11 h-11 rounded-xl shrink-0"
                  />
                  <div>
                    <h3
                      id="ios-install-title"
                      className="text-base font-bold text-slate-900 leading-snug"
                    >
                      Instalar no iPhone ou iPad
                    </h3>
                    <p className="text-xs text-slate-500">
                      Mensagem Personalizada
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono font-semibold text-slate-900">1.</span>
                  <span>
                    Toque no botão <strong>Compartilhar</strong>{' '}
                    <Share className="inline w-3.5 h-3.5 text-slate-600 -mt-0.5" />{' '}
                    na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono font-semibold text-slate-900">2.</span>
                  <span>
                    Role para baixo e toque em{' '}
                    <strong>Adicionar à Tela de Início</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono font-semibold text-slate-900">3.</span>
                  <span>
                    Confirme em <strong>Adicionar</strong> para usar o ícone na
                    sua tela inicial.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-slate-900 hover:bg-black py-2.5 text-sm font-medium text-white transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

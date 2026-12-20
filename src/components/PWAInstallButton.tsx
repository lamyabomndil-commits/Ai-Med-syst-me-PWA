import { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full flex items-center justify-center gap-2 py-2 px-3.5 rounded-xl bg-accent-soft text-accent border border-accent/25 text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        <span>تثبيت التطبيق للعمل دون إنترنت</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full flex items-center justify-center gap-2 py-2 px-3.5 rounded-xl bg-accent-soft text-accent border border-accent/25 text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>تثبيت على iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-label="تثبيت Ai Med système على iOS"
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-surface border border-hairline p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-ink">
                  تثبيت Ai Med système
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-ink-secondary leading-relaxed list-decimal pr-4">
                <li className="flex items-center gap-1.5">
                  <span>اضغط على زر المشاركة</span>
                  <Share className="w-3.5 h-3.5 text-accent inline" />
                  <span>في متصفح Safari.</span>
                </li>
                <li>اختر <strong>إضافة إلى الشاشة الرئيسية</strong> (Add to Home Screen).</li>
                <li>افتح التطبيق لاحقاً لتصفح المحادثات والبطاقات والحاسبة المحلية حتى دون إنترنت.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2 rounded-full bg-accent text-white text-xs font-medium cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

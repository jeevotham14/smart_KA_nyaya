import { AlertTriangle, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function AlertBanner({ compact = false }) {
  const { t, i18n } = useTranslation();
  const isKn = i18n.language === 'kn';

  const HELPLINES = [
    { number: '112', label: isKn ? '112 · ತುರ್ತು' : '112 · Emergency' },
    { number: '181', label: isKn ? '181 · ಮಹಿಳಾ ಸಹಾಯವಾಣಿ' : '181 · Women Helpline' },
    { number: '1098', label: isKn ? '1098 · ಚೈಲ್ಡ್‌ಲೈನ್' : '1098 · Childline' },
  ];

  return (
    <section
      className={`rounded-xl border border-[#E5CECB] bg-[#FAF3F2] text-ink ${
        compact ? 'py-3 px-4' : 'py-3.5 px-5'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-alertRed" aria-hidden="true" />
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="text-sm font-medium text-ink">{t('alert.emergency')}</p>
            <p className="text-xs text-ink-muted">
              {isKn ? 'ತಕ್ಷಣ ಕರೆ ಮಾಡಲು ಆಯ್ಕೆಮಾಡಿ' : 'Tap to call directly'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {HELPLINES.map((item) => (
            <a
              key={item.number}
              href={`tel:${item.number}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DEC0BC] bg-white px-3 py-1.5 text-xs font-medium text-alertRed transition-colors hover:bg-alertRed hover:text-white hover:border-alertRed"
              title={`Call ${item.number}`}
            >
              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

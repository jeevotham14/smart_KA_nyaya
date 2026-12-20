import { Link } from 'react-router-dom';
import { Scale } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function Footer() {
  const { t } = useTranslation();

  const links = [
    [t('footer.aiLegalGuidance'), '/ai-legal-guidance'],
    [t('footer.legalAid'), '/legal-aid'],
    [t('footer.womenProtection'), '/women-protection'],
    [t('footer.directoryLocator'), '/directory'],
  ];

  return (
    <footer className="border-t border-line bg-paper text-ink">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.6fr_1fr_1fr] lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="font-serif text-lg font-medium text-ink">{t('title')}</p>
          </div>
          <p className="mt-4 max-w-md text-sm leading-6 text-ink-muted">{t('disclaimer')}</p>
        </div>

        <div>
          <h3 className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
            {t('footer.usefulLinks')}
          </h3>
          <div className="mt-4 grid gap-2.5 text-sm text-ink-muted">
            {links.map(([label, path]) => (
              <Link className="hover:text-ink transition-colors w-fit" key={path} to={path}>
                {label}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
            {t('footer.contact')}
          </h3>
          <div className="mt-4 space-y-2 text-sm text-ink-muted">
            <p>{t('footer.location')}</p>
            <p>{t('footer.email')}</p>
            <p>{t('footer.helplines')}</p>
          </div>
        </div>
      </div>

      <div className="border-t border-line py-4 text-center text-xs text-ink-subtle">
        {t('footer.copyright')}
      </div>
    </footer>
  );
}

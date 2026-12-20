import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function ServiceCard({ title, description, icon: Icon, path }) {
  const { t } = useTranslation();

  return (
    <Link
      to={path}
      className="group flex h-full flex-col rounded-xl border border-line bg-white p-6 transition-colors hover:border-line-strong"
    >
      <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-paper text-ink">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="font-serif text-lg font-medium text-ink">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-6 text-ink-muted">{description}</p>
      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-ink">
        {t('services.openService')}
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </Link>
  );
}

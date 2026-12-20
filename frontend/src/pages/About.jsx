import { useTranslation } from 'react-i18next';

export default function About() {
  const { t } = useTranslation();

  return (
    <div className="bg-paper">
      <section className="border-b border-line py-16 md:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
            {t('about.eyebrow')}
          </p>
          <h1 className="mt-3 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
            {t('about.title')}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-ink-muted">
            {t('about.desc')}
          </p>
        </div>
      </section>

      <section className="py-14 md:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-5 md:grid-cols-3">
            {[t('about.card1'), t('about.card2'), t('about.card3')].map((item) => (
              <div className="rounded-xl border border-line bg-white p-7" key={item}>
                <p className="font-serif text-xl font-medium text-ink">{item}</p>
                <p className="mt-3 text-sm leading-6 text-ink-muted">{t('about.cardDesc')}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

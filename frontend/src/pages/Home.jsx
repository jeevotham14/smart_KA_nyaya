import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, FileText, Scale, Shield, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import AlertBanner from '../components/AlertBanner.jsx';
import AnimatedSection from '../components/AnimatedSection.jsx';
import { legalApi } from '../services/api.js';

function useCounter(target, duration = 900) {
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true;
          const start = performance.now();
          const step = (now) => {
            const progress = Math.min((now - start) / duration, 1);
            setCount(Math.floor(progress * target));
            if (progress < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [target, duration]);

  return { count, ref };
}

function StatItem({ value, suffix = '', label }) {
  const { count, ref } = useCounter(value);
  return (
    <div ref={ref} className="text-center">
      <p className="font-serif text-3xl font-medium tracking-tight text-ink md:text-4xl">
        {count.toLocaleString()}{suffix}
      </p>
      <p className="mt-1 text-xs uppercase tracking-wider text-ink-subtle">{label}</p>
    </div>
  );
}

export default function Home() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const isKn = i18n.language === 'kn';

  const [situationText, setSituationText] = useState('');
  const [classifying, setClassifying] = useState(false);
  const [classifyResult, setClassifyResult] = useState(null);

  const submitClassification = async (text) => {
    if (!text.trim()) return;
    setClassifying(true);
    setClassifyResult(null);
    try {
      const res = await legalApi.classifyDocument({
        text: text.trim(),
        language: isKn ? 'kn' : 'en',
      });
      setClassifyResult(res);
    } catch (err) {
      console.error('Hero classification failed', err);
      navigate(`/ai-legal-guidance?q=${encodeURIComponent(text)}`);
    } finally {
      setClassifying(false);
    }
  };

  const handleHeroClassify = async (e) => {
    e.preventDefault();
    await submitClassification(situationText);
  };

  const quickPrompts = isKn
    ? [
        'ಮನೆ ಮಾಲೀಕರು ಠೇವಣಿ ಹಿಂತಿರುಗಿಸುತ್ತಿಲ್ಲ',
        'UPI ವಂಚನೆ ದೂರು ದಾಖಲಿಸುವುದು ಹೇಗೆ?',
        'ಉಚಿತ ಕಾನೂನು ನೆರವಿಗೆ ಅರ್ಹತೆ',
      ]
    : [
        'Landlord won’t return my deposit',
        'How to report UPI fraud',
        'Eligibility for free legal aid',
      ];

  const whatWeDo = [
    {
      icon: Scale,
      title: isKn ? 'AI ಕಾನೂನು ಮಾರ್ಗದರ್ಶನ' : 'AI Legal Guidance',
      desc: isKn
        ? 'ನಿಮ್ಮ ಸನ್ನಿವೇಶ ವಿವರಿಸಿ — AI ಅನ್ವಯವಾಗುವ ಕಾನೂನು, ಹಕ್ಕುಗಳು ಮತ್ತು ತಕ್ಷಣದ ಮುಂದಿನ ಹೆಜ್ಜೆಗಳನ್ನು ಸ್ಪಷ್ಟ ಭಾಷೆಯಲ್ಲಿ ವಿವರಿಸುತ್ತದೆ.'
        : 'Describe your situation to understand applicable laws, your rights, and clear next steps in plain language.',
      path: '/ai-legal-guidance',
      cta: isKn ? 'ಮಾರ್ಗದರ್ಶನ ಪಡೆಯಿರಿ' : 'Get guidance',
    },
    {
      icon: Shield,
      title: isKn ? 'ಮಹಿಳಾ ಸಂರಕ್ಷಣೆ' : 'Women Protection',
      desc: isKn
        ? 'DV ಕಾಯ್ದೆ, POCSO, ಗೃಹ ಹಿಂಸೆ — ನಿಮ್ಮ ಜಿಲ್ಲೆಯಲ್ಲಿ ಹತ್ತಿರದ ಸುರಕ್ಷತಾ ಕೇಂದ್ರಗಳು ಮತ್ತು ತುರ್ತು ಸಂಖ್ಯೆಗಳನ್ನು ತಕ್ಷಣ ಪಡೆಯಿರಿ.'
        : 'Find nearby safety centres, DV Act guidance, POCSO resources, and emergency contacts in your district.',
      path: '/women-protection',
      cta: isKn ? 'ಸಹಾಯ ಪಡೆಯಿರಿ' : 'View resources',
    },
    {
      icon: FileText,
      title: isKn ? 'ಉಚಿತ ಕಾನೂನು ನೆರವು' : 'Free Legal Aid',
      desc: isKn
        ? 'Section 12 LSA 1987 ಅಡಿ ಅರ್ಹತೆ ತಕ್ಷಣ ತಿಳಿಯಿರಿ ಮತ್ತು ನಿಮ್ಮ ಜಿಲ್ಲಾ ಕಾನೂನು ಸೇವಾ ಪ್ರಾಧಿಕಾರಕ್ಕೆ DLSA ಅರ್ಜಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.'
        : 'Check eligibility under Section 12 LSA 1987 and prepare a DLSA application for your district.',
      path: '/legal-aid',
      cta: isKn ? 'ಅರ್ಹತೆ ಪರೀಕ್ಷಿಸಿ' : 'Check eligibility',
    },
  ];

  return (
    <>
      {/* ── Minimalist Hero ── */}
      <section className="bg-paper border-b border-line">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 md:py-24 lg:px-8 text-center">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-ink-subtle">
            {isKn ? 'ಕರ್ನಾಟಕ ಸರ್ಕಾರ — ಸಾರ್ವಜನಿಕ ಕಾನೂನು ಸೇವೆ' : 'Government of Karnataka · Public Legal Portal'}
          </p>

          <h1 className="mt-5 font-serif text-4xl font-medium leading-[1.12] tracking-tight text-ink sm:text-5xl md:text-6xl">
            {isKn ? 'ಪ್ರತಿಯೊಬ್ಬ ನಾಗರಿಕನಿಗೂ ಸರಳ ನ್ಯಾಯ ವ್ಯವಸ್ಥೆ' : 'Justice made simple for every citizen.'}
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-ink-muted">
            {isKn
              ? 'ನಿಮ್ಮ ಸನ್ನಿವೇಶವನ್ನು ವಿವರಿಸಿ — ಅನ್ವಯವಾಗುವ ಕಾನೂನು, ದಾಖಲೆ ಮತ್ತು ಮುಂದಿನ ಹೆಜ್ಜೆಗಳನ್ನು ತಕ್ಷಣ ತಿಳಿಯಿರಿ.'
              : 'Describe your legal situation to get relevant laws, recommended documents, and clear next steps.'}
          </p>

          {/* Clean Flat Search / Situation Input */}
          <form onSubmit={handleHeroClassify} className="mt-9 max-w-2xl mx-auto">
            <div className="flex items-center rounded-xl border border-line-strong bg-white p-1.5 transition-colors focus-within:border-ink">
              <input
                type="text"
                value={situationText}
                onChange={(e) => setSituationText(e.target.value)}
                placeholder={
                  isKn
                    ? 'ಉದಾ: ನನ್ನ ಭೂಮಿಯನ್ನು ಬೇರೆಯವರು ಅಕ್ರಮವಾಗಿ ಆಕ್ರಮಿಸಿಕೊಂಡಿದ್ದಾರೆ...'
                    : 'e.g., My landlord refused to return my security deposit…'
                }
                className="flex-1 bg-transparent px-3.5 py-2.5 text-sm md:text-base text-ink placeholder-ink-subtle focus:outline-none"
              />
              <button
                type="submit"
                disabled={classifying || !situationText.trim()}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-ink px-5 text-sm font-medium text-paper transition-colors hover:bg-navy-800 disabled:opacity-40"
              >
                {classifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>{isKn ? 'ವಿಶ್ಲೇಷಿಸಿ' : 'Analyze'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    setSituationText(prompt);
                    submitClassification(prompt);
                  }}
                  className="rounded-md border border-line bg-paper-alt/60 px-2.5 py-1 text-xs text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </form>

          {/* Classification Result */}
          {classifyResult && (
            <div className="mt-8 text-left max-w-2xl mx-auto rounded-xl border border-line bg-white p-6 animate-fade-in">
              <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
                <span className="font-serif text-lg font-medium text-ink">
                  {isKn ? 'ಸನ್ನಿವೇಶ ವಿಶ್ಲೇಷಣೆ' : 'Situation Analysis'}
                </span>
                <span className="rounded-md border border-line bg-paper-alt px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  {classifyResult.urgency_level || 'Normal'} Urgency
                </span>
              </div>

              <p className="text-sm leading-6 text-ink-muted mb-5">
                {classifyResult.reasoning || (isKn ? 'ನಿಮ್ಮ ಸಮಸ್ಯೆಯನ್ನು ವಿಶ್ಲೇಷಿಸಲಾಗಿದೆ.' : 'Your situation has been analyzed.')}
              </p>

              {classifyResult.suggested_docs?.length > 0 && (
                <div className="space-y-2 mb-5">
                  <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
                    {isKn ? 'ಶಿಫಾರಸು ಮಾಡಿದ ದಾಖಲೆಗಳು' : 'Recommended Documents'}
                  </p>
                  {classifyResult.suggested_docs.map((doc, idx) => (
                    <div
                      key={idx}
                      onClick={() => navigate(`/document-generator?doc=${doc.doc_type}`)}
                      className="flex items-center justify-between gap-4 rounded-lg border border-line bg-paper p-3.5 cursor-pointer transition-colors hover:border-line-strong"
                    >
                      <div className="flex items-start gap-3">
                        <FileText className="h-4 w-4 text-ink-muted mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-ink">{doc.title || doc.doc_type}</p>
                          <p className="text-xs text-ink-muted mt-0.5">{doc.reason}</p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-ink-subtle shrink-0">
                        {doc.confidence || 90}%
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2.5 pt-4 border-t border-line">
                <Link
                  to={`/ai-legal-guidance?q=${encodeURIComponent(situationText)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-xs font-medium text-paper transition-colors hover:bg-navy-800"
                >
                  <span>{isKn ? 'ಸಂಪೂರ್ಣ ಮಾರ್ಗದರ್ಶನ' : 'Full AI guidance'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/legal-aid"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-line-strong"
                >
                  <span>{isKn ? 'ಉಚಿತ ಕಾನೂನು ನೆರವು' : 'Free legal aid'}</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Quiet Stats Strip ── */}
      <AnimatedSection>
        <section className="border-b border-line bg-white">
          <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 sm:divide-x sm:divide-line">
              <StatItem value={31} label={isKn ? 'ಒಳಗೊಂಡ ಜಿಲ್ಲೆಗಳು' : 'Districts covered'} />
              <StatItem value={24} suffix="/7" label={isKn ? 'AI ಬೆಂಬಲ' : 'AI guidance'} />
              <StatItem value={100} suffix="%" label={isKn ? 'ಉಚಿತ ಸಾರ್ವಜನಿಕ ಸೇವೆ' : 'Free public access'} />
            </div>
          </div>
        </section>
      </AnimatedSection>

      {/* ── Core Services ── */}
      <AnimatedSection>
        <section className="py-16 md:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-xl">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
                {isKn ? 'ಸೇವೆಗಳು' : 'Core Services'}
              </p>
              <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-ink">
                {isKn ? 'ನಿಮಗೆ ಬೇಕಾದ ಕಾನೂನು ನೆರವು' : 'Legal help that actually reaches you.'}
              </h2>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {whatWeDo.map((card, i) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={i}
                    to={card.path}
                    className="group flex h-full flex-col rounded-xl border border-line bg-white p-7 transition-colors hover:border-line-strong"
                  >
                    <div className="mb-5 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-paper text-ink">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-serif text-xl font-medium text-ink">
                      {card.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-6 text-ink-muted flex-1">
                      {card.desc}
                    </p>
                    <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                      <span>{card.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </AnimatedSection>

      {/* ── Emergency Helplines ── */}
      <section className="pb-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <AlertBanner />
        </div>
      </section>
    </>
  );
}

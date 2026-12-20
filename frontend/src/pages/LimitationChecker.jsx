import { useState } from 'react';
import { Clock } from 'lucide-react';
import AnimatedSection from '../components/AnimatedSection.jsx';
import { legalApi } from '../services/api.js';
import LimitationForm from '../components/LimitationForm.jsx';
import LimitationResult from '../components/LimitationResult.jsx';

export default function LimitationChecker() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleCheck = async (values) => {
    setLoading(true);
    setError(null);
    try {
      const data = await legalApi.checkLimitationPeriod(values);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to check limitation period.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <section className="border-b border-line bg-paper">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16 lg:px-8 text-center">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
            <Clock className="h-3.5 w-3.5" /> Deadlines
          </p>
          <h1 className="mt-3 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
            Limitation Period Checker
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-ink-muted">
            Check the legal time limit to file your case or claim.
          </p>
        </div>
      </section>

      <div className="bg-surface dark:bg-navy-950 min-h-screen py-12">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <AnimatedSection>
            <div className=" rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-6 sm:p-8 shadow-sm glass-panel transition-all duration-300">
              <LimitationForm onSubmit={handleCheck} loading={loading} />
              {error && <div className="mt-4 rounded-xl border border-alertRed/20 bg-alertRed/5 p-4 text-sm text-alertRed">{error}</div>}
              {result && (
                <div className="mt-8">
                  <LimitationResult result={result} />
                </div>
              )}
            </div>
          </AnimatedSection>
        </div>
      </div>
    </>
  );
}

import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { User, Scale, Shield, ArrowRight, BookOpen, Briefcase, FileText } from 'lucide-react';

export default function PortalSelection() {
  const { i18n } = useTranslation();
  const isKn = i18n.language === 'kn';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-paper py-16 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="max-w-3xl w-full">
        <div className="text-center mb-10">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
            {isKn ? 'ಪೋರ್ಟಲ್ ಆಯ್ಕೆ' : 'Sign in'}
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-ink tracking-tight">
            {isKn ? 'ಸ್ಮಾರ್ಟ್ ಕರ್ನಾಟಕ ನ್ಯಾಯ' : 'Choose your portal'}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-ink-muted">
            {isKn ? 'ಮುಂದುವರಿಯಲು ನಿಮ್ಮ ಪೋರ್ಟಲ್ ಆಯ್ಕೆಮಾಡಿ' : 'Select how you would like to continue.'}
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          {/* Citizen Portal */}
          <div className="rounded-xl border border-line bg-white p-7 flex flex-col justify-between transition-colors hover:border-line-strong">
            <div>
              <div className="h-10 w-10 rounded-lg border border-line bg-paper text-ink flex items-center justify-center mb-5">
                <User className="h-5 w-5" />
              </div>
              <h2 className="font-serif text-2xl font-medium text-ink">
                {isKn ? 'ನಾಗರಿಕ ಪೋರ್ಟಲ್' : 'Citizen Portal'}
              </h2>
              <p className="mt-2 text-sm text-ink-muted leading-relaxed">
                {isKn
                  ? 'ಕಾನೂನು ಮಾಹಿತಿ, ಪ್ರಕರಣ ಪರಿಕರಗಳು, ವಕೀಲರ ಸಮಾಲೋಚನೆಗಳು ಮತ್ತು ಸುರಕ್ಷಿತ ದಾಖಲೆ ನಿರ್ವಹಣೆ.'
                  : 'Legal information, case tools, consultations and document management.'}
              </p>

              <ul className="mt-6 space-y-2.5 text-xs text-ink-muted">
                <li className="flex items-center gap-2.5">
                  <BookOpen className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  {isKn ? 'AI ಆಧಾರಿತ ಕಾನೂನು ಮಾರ್ಗದರ್ಶನ' : 'AI-powered legal guidance & rights'}
                </li>
                <li className="flex items-center gap-2.5">
                  <Briefcase className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  {isKn ? 'ನೇರ & ಪ್ರಸಾರ ಸಮಾಲೋಚನೆ ಕೋರಿಕೆಗಳು' : 'Direct & broadcast advocate requests'}
                </li>
                <li className="flex items-center gap-2.5">
                  <FileText className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  {isKn ? 'ಉಚಿತ ಕಾನೂನು ನೆರವು & ದಾಖಲೆಗಳ ಜನರೇಟರ್' : 'Free legal aid & document generator'}
                </li>
              </ul>
            </div>

            <div className="mt-8 pt-5 border-t border-line">
              <Link
                to="/citizen/login"
                id="citizen-login-btn"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-ink hover:bg-navy-800 text-paper px-4 py-2.5 text-sm font-medium transition-colors"
              >
                <span>{isKn ? 'ನಾಗರಿಕ ಲಾಗಿನ್' : 'Citizen Login'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <div className="mt-3 text-center">
                <Link
                  to="/citizen/register"
                  className="text-xs text-ink-muted hover:text-ink underline underline-offset-4 transition-colors"
                >
                  {isKn ? 'ಹೊಸ ಖಾತೆ ತೆರೆಯಿರಿ' : 'New citizen? Create account'}
                </Link>
              </div>
            </div>
          </div>

          {/* Advocate Portal */}
          <div className="rounded-xl border border-line bg-white p-7 flex flex-col justify-between transition-colors hover:border-line-strong">
            <div>
              <div className="h-10 w-10 rounded-lg border border-line bg-paper text-ink flex items-center justify-center mb-5">
                <Scale className="h-5 w-5" />
              </div>
              <h2 className="font-serif text-2xl font-medium text-ink">
                {isKn ? 'ವಕೀಲರ ಪೋರ್ಟಲ್' : 'Advocate Portal'}
              </h2>
              <p className="mt-2 text-sm text-ink-muted leading-relaxed">
                {isKn
                  ? 'ಸಮಾಲೋಚನೆ ಕೋರಿಕೆಗಳು, ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್‌ಗಳು ಮತ್ತು ನಾಗರಿಕ ಕಾನೂನು ಸೇವೆಗಳ ನಿರ್ವಹಣೆ.'
                  : 'Manage consultation requests, appointments, and citizen legal-service interactions.'}
              </p>

              <ul className="mt-6 space-y-2.5 text-xs text-ink-muted">
                <li className="flex items-center gap-2.5">
                  <Shield className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  {isKn ? 'ಪರಿಶೀಲಿಸಿದ ಬಾರ್ ಕೌನ್ಸಿಲ್ ಪ್ರೊಫೈಲ್' : 'Verified Bar Council advocate profile'}
                </li>
                <li className="flex items-center gap-2.5">
                  <Briefcase className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  {isKn ? 'ನೇರ & ಪ್ರಸಾರ ಕೋರಿಕೆಗಳ ಕಾರ್ಯನಿರ್ವಾಹಕ ಕೇಂದ್ರ' : 'Action center for incoming consultations'}
                </li>
                <li className="flex items-center gap-2.5">
                  <FileText className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  {isKn ? 'ಸುರಕ್ಷಿತ ಸಮಾಲೋಚನೆ ದಾಖಲೆ ಹಂಚಿಕೆ' : 'Protected consultation document access'}
                </li>
              </ul>
            </div>

            <div className="mt-8 pt-5 border-t border-line">
              <Link
                to="/advocate/login"
                id="advocate-login-btn"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-ink hover:bg-navy-800 text-paper px-4 py-2.5 text-sm font-medium transition-colors"
              >
                <span>{isKn ? 'ವಕೀಲರ ಲಾಗಿನ್' : 'Advocate Login'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <div className="mt-3 text-center">
                <Link
                  to="/advocate/register"
                  className="text-xs text-ink-muted hover:text-ink underline underline-offset-4 transition-colors"
                >
                  {isKn ? 'ವಕೀಲರಾಗಿ ನೋಂದಾಯಿಸಿ' : 'Register as advocate'}
                </Link>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-8 text-center text-xs text-ink-subtle flex items-center justify-center gap-1.5">
          <Shield className="h-3.5 w-3.5" />
          {isKn
            ? 'ಕರ್ನಾಟಕ ಸರ್ಕಾರದ ಡಿಜಿಟಲ್ ಕಾನೂನು ಸೇವೆಗಳ ನಿಯಮಾವಳಿಗಳಿಗೆ ಬದ್ಧವಾಗಿದೆ.'
            : 'Protected and verified under Karnataka e-Governance and legal aid protocols.'}
        </p>
      </div>
    </div>
  );
}

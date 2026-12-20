import React, { useState } from 'react';
import { Phone, AlertTriangle, Shield, HeartPulse, UserCheck, ShieldAlert, Monitor } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { legalApi } from '../services/api';

export default function EmergencyAssistance() {
  const { t, i18n } = useTranslation();
  const isKn = i18n.language === 'kn';

  const CATEGORIES = [
    { id: 'domestic_violence', label: isKn ? 'ಗೃಹ ಹಿಂಸೆ ತಡೆ ಸಹಾಯ' : 'Domestic Violence', icon: HeartPulse },
    { id: 'cyber_fraud', label: isKn ? 'ಸೈಬರ್ ವಂಚನೆ ನೆರವು' : 'Cyber Fraud', icon: Monitor },
    { id: 'child_abuse', label: isKn ? 'ಮಕ್ಕಳ ಸಂರಕ್ಷಣೆ ಸಹಾಯ' : 'Child Abuse', icon: Shield },
    { id: 'police_harassment', label: isKn ? 'ಪೊಲೀಸ್ ಕುಂದುಕೊರತೆ' : 'Police Harassment', icon: ShieldAlert },
    { id: 'women_safety', label: isKn ? 'ಮಹಿಳಾ ಸುರಕ್ಷತೆ ಕೇಂದ್ರ' : 'Women Safety', icon: UserCheck },
    { id: 'senior_citizen_abuse', label: isKn ? 'ಹಿರಿಯ ನಾಗರಿಕರ ರಕ್ಷಣೆ' : 'Senior Citizen Abuse', icon: AlertTriangle },
  ];

  const [selectedCategory, setSelectedCategory] = useState(null);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchResources = async (category) => {
    setSelectedCategory(category);
    setLoading(true);
    try {
      const data = await legalApi.getEmergencyResources(category);
      setResources(data.resources || data || []);
    } catch (err) {
      console.error(err);
      setResources([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Minimal Hero */}
      <section className="border-b border-line bg-paper">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16 lg:px-8 text-center">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-alertRed">
            <AlertTriangle className="h-3.5 w-3.5" /> {isKn ? 'ತುರ್ತು ಸುರಕ್ಷತೆ ಸೇವೆಗಳು' : 'Emergency Services'}
          </p>
          <h1 className="mt-3 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
            {isKn ? 'ತುರ್ತು ಸಹಾಯ ಮತ್ತು ಸಹಾಯವಾಣಿಗಳು' : 'Emergency Assistance'}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-ink-muted">
            {isKn
              ? 'ತಕ್ಷಣದ ಅಪಾಯವಿದ್ದರೆ ತಕ್ಷಣ ಪೊಲೀಸ್ ಅಥವಾ ತುರ್ತು ಸಹಾಯವಾಣಿಗೆ ಕರೆ ಮಾಡಿ. ನಿರ್ದಿಷ್ಟ ತುರ್ತು ಪರಿಸ್ಥಿತಿಗಳಿಗೆ ಬೆಂಬಲ ಸಂಪನ್ಮೂಲಗಳನ್ನು ಕೆಳಗೆ ಆಯ್ಕೆಮಾಡಿ.'
              : 'If you are in immediate danger, please contact the authorities directly. Find resources for specific emergencies below.'}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="mb-12 rounded-xl bg-[#FAF3F2] border border-[#E5CECB] p-8 sm:p-10 text-center">
          <AlertTriangle className="mx-auto mb-4 h-9 w-9 text-alertRed" />
          <h2 className="mb-2 font-serif text-2xl sm:text-3xl font-medium text-ink">
            {isKn ? 'ರಾಷ್ಟ್ರೀಯ ಮತ್ತು ಕರ್ನಾಟಕ ತುರ್ತು ಸಹಾಯವಾಣಿಗಳು' : 'National Helplines'}
          </h2>
          <p className="mb-7 text-sm sm:text-base text-ink-muted">
            {isKn ? 'ನಿಮ್ಮ ಮೊಬೈಲ್‌ನಿಂದ ತಕ್ಷಣ ಕರೆ ಮಾಡಲು ಸ್ಪರ್ಶಿಸಿ' : 'Tap to call immediately from your device'}
          </p>
          
          <div className="flex flex-wrap justify-center gap-3">
            <a href="tel:112" className="inline-flex items-center gap-2 rounded-lg bg-alertRed px-5 py-3 text-sm sm:text-base font-medium text-white transition-colors hover:bg-[#822820]">
              <Phone className="h-4 w-4" />
              {isKn ? '112 · ರಾಷ್ಟ್ರೀಯ ತುರ್ತು' : '112 · National Emergency'}
            </a>
            <a href="tel:181" className="inline-flex items-center gap-2 rounded-lg border border-[#DEC0BC] bg-white px-5 py-3 text-sm sm:text-base font-medium text-ink transition-colors hover:border-alertRed hover:text-alertRed">
              <Phone className="h-4 w-4" />
              {isKn ? '181 · ಮಹಿಳಾ ಸಹಾಯವಾಣಿ' : '181 · Women Helpline'}
            </a>
            <a href="tel:1098" className="inline-flex items-center gap-2 rounded-lg border border-[#DEC0BC] bg-white px-5 py-3 text-sm sm:text-base font-medium text-ink transition-colors hover:border-alertRed hover:text-alertRed">
              <Phone className="h-4 w-4" />
              {isKn ? '1098 · ಚೈಲ್ಡ್‌ಲೈನ್' : '1098 · Child Helpline'}
            </a>
          </div>
        </div>

        <h2 className="mb-8 text-2xl font-serif font-bold text-navy-900 dark:text-white text-center">
          {isKn ? 'ನಿರ್ದಿಷ್ಟ ತುರ್ತು ಸಂಪನ್ಮೂಲಗಳಿಗಾಗಿ ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ' : 'Select a Category for Specific Resources'}
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                onClick={() => fetchResources(cat.id)}
                className={`flex items-center gap-5 rounded-xl border p-6 text-left transition-all duration-300 ${
                  selectedCategory === cat.id
                    ? 'border-legalGold bg-legalGold/10 dark:bg-legalGold/5 scale-[1.02]'
                    : 'border-line dark:border-slate-800 bg-white dark:bg-navy-900 shadow-sm hover:border-legalGold/50 '
                }`}
              >
                <div className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${selectedCategory === cat.id ? 'bg-legalGold/20 text-legalGold' : 'bg-paper-alt dark:bg-navy-800 text-ink-subtle dark:text-ink-subtle'}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <span className="text-lg font-bold text-navy-900 dark:text-white">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {selectedCategory && (
          <div className="mt-10 rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-8 shadow-sm glass-panel animate-scale-in">
            <h3 className="mb-6 text-2xl font-serif font-bold text-navy-900 dark:text-white border-b border-line dark:border-slate-800 pb-4">
              {isKn ? 'ಲಭ್ಯವಿರುವ ಸಹಾಯ ಸಂಪನ್ಮೂಲಗಳು' : 'Resources Available'}
            </h3>
            {loading ? (
              <div className="flex justify-center p-12 text-legalGold">
                <span className="animate-pulse font-semibold text-lg">{isKn ? 'ಸಂಪನ್ಮೂಲಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...' : 'Loading resources...'}</span>
              </div>
            ) : resources.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2">
                {resources.map((res, idx) => (
                  <div key={idx} className=" rounded-xl border border-line dark:border-slate-700 bg-paper dark:bg-navy-950 p-6 transition-colors hover:border-legalGold/30 hover:shadow-sm">
                    <h4 className="font-bold text-lg text-navy-900 dark:text-white mb-2">{res.name}</h4>
                    <p className="text-base leading-relaxed text-ink dark:text-slate-200">{res.description}</p>
                    {res.contact && (
                      <a href={`tel:${res.contact}`} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-navy-900 dark:bg-navy-800 border border-line dark:border-slate-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-ink hover:border-legalGold transition-all">
                        <Phone className="h-4 w-4" /> {isKn ? 'ಕರೆ ಮಾಡಿ: ' : 'Call: '}{res.contact}
                      </a>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-ink-subtle text-center py-6">{isKn ? 'ಲಭ್ಯವಿರುವ ಸಂಪನ್ಮೂಲಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ.' : 'No resources found for this category.'}</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}

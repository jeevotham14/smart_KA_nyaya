import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { karnatakaDistricts } from '../data/karnatakaDistricts.js';
import { Shield } from 'lucide-react';
const DISTRICT_NAMES = Object.keys(karnatakaDistricts).sort();
import { authApi, getApiError } from '../services/api.js';

export default function LoginRegister() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [loginValues, setLoginValues] = useState({ email: '', password: '' });
  const [registerValues, setRegisterValues] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    language_pref: 'English',
    district: 'Bengaluru Urban',
    taluk: 'Bengaluru North',
  });
  const [loading, setLoading] = useState('');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const updateLogin = (event) => setLoginValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  const updateRegister = (event) => {
    const { name, value } = event.target;
    setRegisterValues((current) => {
      const newValues = { ...current, [name]: value };
      if (name === 'district') newValues.taluk = '';
      return newValues;
    });
  };
  const availableTaluks = registerValues.district && karnatakaDistricts[registerValues.district] ? [...karnatakaDistricts[registerValues.district]].sort() : [];

  const submitLogin = async (event) => {
    event.preventDefault();
    setLoading('login');
    setError('');
    setSuccess('');
    try {
      await authApi.login(loginValues);
      const user = await authApi.me();
      setSuccess(`Welcome back, ${user.name}.`);
      window.setTimeout(() => navigate('/dashboard'), 500);
    } catch (apiError) {
      setError(getApiError(apiError));
    } finally {
      setLoading('');
    }
  };

  const submitRegister = async (event) => {
    event.preventDefault();
    setLoading('register');
    setError('');
    setSuccess('');
    try {
      const user = await authApi.register(registerValues);
      setSuccess(`Registered ${user.name}. You can log in now.`);
      setLoginValues({ email: registerValues.email, password: '' });
    } catch (apiError) {
      setError(getApiError(apiError));
    } finally {
      setLoading('');
    }
  };

  return (
    <>
      <section className="border-b border-line bg-paper">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16 lg:px-8 text-center">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
            <Shield className="h-3.5 w-3.5" /> Authentication
          </p>
          <h1 className="mt-3 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
            {t('auth.title')}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-ink-muted">
            {t('auth.desc')}
          </p>
        </div>
      </section>

      <section className="py-12 md:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {(success || error) ? (
          <div className={`mt-6 rounded-sm p-4 text-sm font-semibold ${success ? 'bg-emerald-50 text-aidGreen' : 'bg-red-50 text-alertRed'}`}>
            {success || error}
          </div>
        ) : null}
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <form className="grid gap-4 rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-6 sm:p-8 shadow-sm glass-panel" onSubmit={submitLogin}>
            <h3 className="font-serif text-2xl font-bold text-navy-900 dark:text-white">{t('auth.loginTitle')}</h3>
            <input className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="email" onChange={updateLogin} placeholder={t('auth.emailPlaceholder')} required type="email" value={loginValues.email} />
            <input className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="password" onChange={updateLogin} placeholder={t('auth.passwordPlaceholder')} required type="password" value={loginValues.password} />
            <button className="rounded-xl bg-navy-800 px-5 py-3 text-sm font-bold text-white transition-all duration-300  disabled:opacity-60" disabled={loading === 'login'} type="submit">
              {loading === 'login' ? t('auth.loggingIn') : t('auth.loginBtn')}
            </button>
          </form>
          <form className="grid gap-4 rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-6 sm:p-8 shadow-sm glass-panel" onSubmit={submitRegister}>
            <h3 className="font-serif text-2xl font-bold text-navy-900 dark:text-white">{t('auth.registerTitle')}</h3>
            <input className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="name" onChange={updateRegister} placeholder={t('auth.fullNamePlaceholder')} required value={registerValues.name} />
            <input className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="email" onChange={updateRegister} placeholder={t('auth.emailPlaceholder')} required type="email" value={registerValues.email} />
            <input className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="phone" onChange={updateRegister} placeholder={t('auth.phonePlaceholder')} value={registerValues.phone} />
            <input className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="password" onChange={updateRegister} placeholder={t('auth.passwordPlaceholder')} required type="password" value={registerValues.password} />
            <select className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="language_pref" onChange={updateRegister} value={registerValues.language_pref}>
              <option>English</option>
              <option>Kannada</option>
              <option>Kannada + English</option>
            </select>
            <select className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="district" onChange={updateRegister} value={registerValues.district}>
              <option value="">Select District</option>
              {DISTRICT_NAMES.map((district) => <option key={district} value={district}>{district}</option>)}
            </select>
            <select className="rounded-xl border border-line-strong dark:border-slate-700 bg-white dark:bg-navy-950 text-ink dark:text-white px-4 py-3 text-sm focus:border-legalGold focus:ring-2 focus:ring-legalGold/20 outline-none transition-all" name="taluk" onChange={updateRegister} value={registerValues.taluk} disabled={availableTaluks.length === 0}>
              <option value="">Select Taluk</option>
              {availableTaluks.map((taluk) => <option key={taluk} value={taluk}>{taluk}</option>)}
            </select>
            <button className="rounded-xl bg-navy-800 px-5 py-3 text-sm font-bold text-white transition-all duration-300  disabled:opacity-60" disabled={loading === 'register'} type="submit">
              {loading === 'register' ? t('auth.registering') : t('auth.registerBtn')}
            </button>
          </form>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link className="rounded-xl border border-navy-800 dark:border-navy-600 px-4 py-2 text-sm font-bold text-navy-800 dark:text-navy-200 transition-all duration-300 hover:bg-navy-50 dark:hover:bg-navy-800" to="/dashboard">{t('auth.openUserDashboard')}</Link>
          <Link className="rounded-xl border border-navy-800 dark:border-navy-600 px-4 py-2 text-sm font-bold text-navy-800 dark:text-navy-200 transition-all duration-300 hover:bg-navy-50 dark:hover:bg-navy-800" to="/admin">{t('auth.openAdminDashboard')}</Link>
        </div>
      </div>
    </section>
    </>
  );
}

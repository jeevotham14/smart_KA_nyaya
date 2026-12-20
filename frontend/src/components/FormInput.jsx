import { useTranslation } from 'react-i18next';

export default function FormInput({ label, name, register, type = 'text', options, error, ...props }) {
  const { t } = useTranslation();

  const fieldClasses =
    'mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder-ink-subtle outline-none transition-colors focus:border-ink focus:ring-0';

  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      {options ? (
        <select className={fieldClasses} {...register(name)} {...props}>
          <option value="">{t('docGen.select')}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <input type={type} className={fieldClasses} {...register(name)} {...props} />
      )}
      {error ? <span className="mt-1 block text-xs font-medium text-alertRed">{error.message}</span> : null}
    </label>
  );
}

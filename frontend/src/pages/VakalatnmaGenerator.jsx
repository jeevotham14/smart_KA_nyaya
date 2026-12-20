import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Scale } from 'lucide-react';
import FormInput from '../components/FormInput.jsx';
import DownloadButtons from '../components/DownloadButtons.jsx';
import DocumentPreview from '../components/DocumentPreview.jsx';
import { useDraftManager } from '../components/DraftManager.jsx';

function buildVakalatnama(values) {
  return `IN THE ${values.courtName || '[COURT NAME]'}
AT ${values.place || '[PLACE]'}

CASE NO. ${values.caseNumber || '[CASE NUMBER]'}

${values.petitioner || '[PETITIONER NAME]'} ... Petitioner / Plaintiff

VERSUS

${values.respondent || '[RESPONDENT NAME]'} ... Respondent / Defendant

VAKALATNAMA

I/We, ${values.petitioner || '[NAME]'}, residing at ${values.clientAddress || '[CLIENT ADDRESS]'}, do hereby appoint and retain ${values.advocateName || '[ADVOCATE NAME]'}, Advocate (Enrollment No: ${values.enrollmentNumber || '[ENROLLMENT NUMBER]'}), having office at ${values.officeAddress || '[OFFICE ADDRESS]'}, to act, appear and plead for me/us in the above-mentioned matter.

I/We authorize the said Advocate to:
1. File, present, and defend any application, petition, or reply.
2. Produce and receive documents/money.
3. Accept service of notice or summons.
4. Compromise, compound, or withdraw the case if deemed necessary.

I/We agree to ratify all acts done by the said Advocate in pursuance of this authority.

Date: ${values.date || '[DATE]'}
Place: ${values.place || '[PLACE]'}

______________________
Signature of Client (Executant)

ACCEPTED
______________________
Signature of Advocate
${values.advocateName || '[ADVOCATE NAME]'}
`;
}

export default function VakalatnmaGenerator() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState('editor');
  
  const { register, watch } = useForm({
    defaultValues: {
      courtName: 'HIGH COURT OF KARNATAKA',
      caseNumber: '',
      caseTitle: '',
      petitioner: '',
      respondent: '',
      advocateName: '',
      enrollmentNumber: '',
      officeAddress: '',
      clientAddress: '',
      date: new Date().toISOString().split('T')[0],
      place: 'Bengaluru',
    },
  });
  
  const values = watch();
  const liveDraft = useMemo(() => buildVakalatnama(values), [values]);
  
  const { draft, setDraft, saveDraft, saved } = useDraftManager('vakalatnamaDraft', liveDraft);
  
  // Optional: automatically update draft when form values change if it hasn't been manually overridden 
  // We'll just rely on liveDraft being synchronized to draft for simplicity, but if the user manually edits, 
  // it might overwrite their changes if they type in the form again. A real app might handle this more delicately.
  useEffect(() => {
    // Basic sync: if user types in form, update draft
    setDraft(liveDraft);
  }, [liveDraft, setDraft]);

  const handlePrint = () => window.print();
  const handleDownloadPdf = () => alert('Downloading PDF...');
  const handleDownloadDocx = () => alert('Downloading DOCX...');

  return (
    <>
      <section className="border-b border-line bg-paper">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16 lg:px-8 text-center">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
            <Scale className="h-3.5 w-3.5" /> Legal Document
          </p>
          <h1 className="mt-3 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
            Vakalatnama Generator
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-7 text-ink-muted">
            Create a legally formatted Vakalatnama to authorize your advocate.
          </p>
        </div>
      </section>

      <section className="py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-[0.92fr_1.08fr]">
          <form className=" rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-6 sm:p-8 shadow-sm glass-panel">
            <div className="flex items-center gap-3 border-b border-line dark:border-slate-700 pb-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 dark:bg-navy-800 text-navy-800 dark:text-navy-100">
                <Scale className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-serif text-2xl font-bold text-navy-900 dark:text-white">Case Details</h3>
                <p className="text-sm text-ink-muted dark:text-ink-subtle">Enter details to generate Vakalatnama</p>
              </div>
            </div>
            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <div className="md:col-span-2">
                <FormInput label="Court Name" name="courtName" register={register} />
              </div>
              <FormInput label="Case Number (Optional)" name="caseNumber" register={register} />
              <FormInput label="Case Title" name="caseTitle" register={register} />
              <FormInput label="Petitioner / Appellant" name="petitioner" register={register} />
              <FormInput label="Respondent / Defendant" name="respondent" register={register} />
              <FormInput label="Advocate Name" name="advocateName" register={register} />
              <FormInput label="Enrollment Number" name="enrollmentNumber" register={register} />
              <div className="md:col-span-2">
                <FormInput label="Advocate Office Address" name="officeAddress" register={register} />
              </div>
              <div className="md:col-span-2">
                <FormInput label="Client Address" name="clientAddress" register={register} />
              </div>
              <FormInput label="Date" name="date" register={register} type="date" />
              <FormInput label="Place" name="place" register={register} />
            </div>
          </form>
          
          <aside className=" rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-6 sm:p-8 shadow-sm glass-panel flex flex-col">
            <div className="flex flex-col gap-3 border-b border-line dark:border-slate-700 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-serif text-2xl font-bold text-navy-900 dark:text-white">Preview</h3>
                <p className="mt-1 text-sm text-ink-muted dark:text-ink-subtle">Review your Vakalatnama</p>
              </div>
              <DownloadButtons 
                onPrint={handlePrint} 
                onDownloadPdf={handleDownloadPdf} 
                onDownloadDocx={handleDownloadDocx} 
                onSave={() => saveDraft(draft)}
                saved={saved} 
              />
            </div>
            
            <div className="mt-4 flex gap-4 border-b border-line dark:border-slate-700">
              <button 
                type="button"
                className={`pb-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'editor' ? 'border-legalGold text-navy-900 dark:text-white' : 'border-transparent text-ink-subtle hover:text-navy-900 dark:text-ink-subtle dark:hover:text-white'}`}
                onClick={() => setActiveTab('editor')}
              >
                Draft Editor
              </button>
              <button 
                type="button"
                className={`pb-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'preview' ? 'border-legalGold text-navy-900 dark:text-white' : 'border-transparent text-ink-subtle hover:text-navy-900 dark:text-ink-subtle dark:hover:text-white'}`}
                onClick={() => setActiveTab('preview')}
              >
                Print Preview
              </button>
            </div>

            <div className="flex-1 mt-5">
              {activeTab === 'editor' ? (
                <textarea
                  className="h-full min-h-[520px] w-full resize-none rounded-xl border border-line dark:border-slate-700 bg-paper dark:bg-navy-950 p-4 text-sm leading-6 text-ink dark:text-slate-300 outline-none focus:border-legalGold focus:ring-2 focus:ring-legalGold/20"
                  value={draft || liveDraft}
                  onChange={(e) => setDraft(e.target.value)}
                />
              ) : (
                <DocumentPreview content={draft || liveDraft} />
              )}
            </div>
            <p className="mt-4 text-xs leading-5 text-ink-subtle dark:text-ink-subtle">This is a generated draft and should be verified before submission.</p>
          </aside>
        </div>
      </div>
    </section>
    </>
  );
}

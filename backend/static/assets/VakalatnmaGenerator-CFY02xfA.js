import{u as g,r as d,j as e,S as m}from"./index-CLwZtYZz.js";import{u as v,F as r}from"./FormInput-CJmbJ83w.js";import{u as j,D as k,a as A}from"./DraftManager-yehlB13I.js";import"./save-CcSQH9L4.js";import"./file-text-D1xmqk-h.js";import"./download-DJK7Jahv.js";function _(t){return`IN THE ${t.courtName||"[COURT NAME]"}
AT ${t.place||"[PLACE]"}

CASE NO. ${t.caseNumber||"[CASE NUMBER]"}

${t.petitioner||"[PETITIONER NAME]"} ... Petitioner / Plaintiff

VERSUS

${t.respondent||"[RESPONDENT NAME]"} ... Respondent / Defendant

VAKALATNAMA

I/We, ${t.petitioner||"[NAME]"}, residing at ${t.clientAddress||"[CLIENT ADDRESS]"}, do hereby appoint and retain ${t.advocateName||"[ADVOCATE NAME]"}, Advocate (Enrollment No: ${t.enrollmentNumber||"[ENROLLMENT NUMBER]"}), having office at ${t.officeAddress||"[OFFICE ADDRESS]"}, to act, appear and plead for me/us in the above-mentioned matter.

I/We authorize the said Advocate to:
1. File, present, and defend any application, petition, or reply.
2. Produce and receive documents/money.
3. Accept service of notice or summons.
4. Compromise, compound, or withdraw the case if deemed necessary.

I/We agree to ratify all acts done by the said Advocate in pursuance of this authority.

Date: ${t.date||"[DATE]"}
Place: ${t.place||"[PLACE]"}

______________________
Signature of Client (Executant)

ACCEPTED
______________________
Signature of Advocate
${t.advocateName||"[ADVOCATE NAME]"}
`}function P(){const{t}=g(),[n,i]=d.useState("editor"),{register:a,watch:x}=v({defaultValues:{courtName:"HIGH COURT OF KARNATAKA",caseNumber:"",caseTitle:"",petitioner:"",respondent:"",advocateName:"",enrollmentNumber:"",officeAddress:"",clientAddress:"",date:new Date().toISOString().split("T")[0],place:"Bengaluru"}}),c=x(),s=d.useMemo(()=>_(c),[c]),{draft:l,setDraft:o,saveDraft:b,saved:p}=j("vakalatnamaDraft",s);d.useEffect(()=>{o(s)},[s,o]);const u=()=>window.print(),f=()=>alert("Downloading PDF..."),h=()=>alert("Downloading DOCX...");return e.jsxs(e.Fragment,{children:[e.jsx("section",{className:"border-b border-line bg-paper",children:e.jsxs("div",{className:"mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16 lg:px-8 text-center",children:[e.jsxs("p",{className:"inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-ink-subtle",children:[e.jsx(m,{className:"h-3.5 w-3.5"})," Legal Document"]}),e.jsx("h1",{className:"mt-3 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl",children:"Vakalatnama Generator"}),e.jsx("p",{className:"mx-auto mt-3 max-w-2xl text-base leading-7 text-ink-muted",children:"Create a legally formatted Vakalatnama to authorize your advocate."})]})}),e.jsx("section",{className:"py-12 md:py-16",children:e.jsx("div",{className:"mx-auto max-w-7xl px-4 sm:px-6 lg:px-8",children:e.jsxs("div",{className:"grid gap-6 lg:grid-cols-[0.92fr_1.08fr]",children:[e.jsxs("form",{className:" rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-6 sm:p-8 shadow-sm glass-panel",children:[e.jsxs("div",{className:"flex items-center gap-3 border-b border-line dark:border-slate-700 pb-5",children:[e.jsx("span",{className:"flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 dark:bg-navy-800 text-navy-800 dark:text-navy-100",children:e.jsx(m,{className:"h-6 w-6","aria-hidden":"true"})}),e.jsxs("div",{children:[e.jsx("h3",{className:"font-serif text-2xl font-bold text-navy-900 dark:text-white",children:"Case Details"}),e.jsx("p",{className:"text-sm text-ink-muted dark:text-ink-subtle",children:"Enter details to generate Vakalatnama"})]})]}),e.jsxs("div",{className:"mt-6 grid gap-5 md:grid-cols-2",children:[e.jsx("div",{className:"md:col-span-2",children:e.jsx(r,{label:"Court Name",name:"courtName",register:a})}),e.jsx(r,{label:"Case Number (Optional)",name:"caseNumber",register:a}),e.jsx(r,{label:"Case Title",name:"caseTitle",register:a}),e.jsx(r,{label:"Petitioner / Appellant",name:"petitioner",register:a}),e.jsx(r,{label:"Respondent / Defendant",name:"respondent",register:a}),e.jsx(r,{label:"Advocate Name",name:"advocateName",register:a}),e.jsx(r,{label:"Enrollment Number",name:"enrollmentNumber",register:a}),e.jsx("div",{className:"md:col-span-2",children:e.jsx(r,{label:"Advocate Office Address",name:"officeAddress",register:a})}),e.jsx("div",{className:"md:col-span-2",children:e.jsx(r,{label:"Client Address",name:"clientAddress",register:a})}),e.jsx(r,{label:"Date",name:"date",register:a,type:"date"}),e.jsx(r,{label:"Place",name:"place",register:a})]})]}),e.jsxs("aside",{className:" rounded-xl border border-line dark:border-slate-800 bg-white dark:bg-navy-900 p-6 sm:p-8 shadow-sm glass-panel flex flex-col",children:[e.jsxs("div",{className:"flex flex-col gap-3 border-b border-line dark:border-slate-700 pb-5 sm:flex-row sm:items-center sm:justify-between",children:[e.jsxs("div",{children:[e.jsx("h3",{className:"font-serif text-2xl font-bold text-navy-900 dark:text-white",children:"Preview"}),e.jsx("p",{className:"mt-1 text-sm text-ink-muted dark:text-ink-subtle",children:"Review your Vakalatnama"})]}),e.jsx(k,{onPrint:u,onDownloadPdf:f,onDownloadDocx:h,onSave:()=>b(l),saved:p})]}),e.jsxs("div",{className:"mt-4 flex gap-4 border-b border-line dark:border-slate-700",children:[e.jsx("button",{type:"button",className:`pb-2 text-sm font-semibold transition-colors border-b-2 ${n==="editor"?"border-legalGold text-navy-900 dark:text-white":"border-transparent text-ink-subtle hover:text-navy-900 dark:text-ink-subtle dark:hover:text-white"}`,onClick:()=>i("editor"),children:"Draft Editor"}),e.jsx("button",{type:"button",className:`pb-2 text-sm font-semibold transition-colors border-b-2 ${n==="preview"?"border-legalGold text-navy-900 dark:text-white":"border-transparent text-ink-subtle hover:text-navy-900 dark:text-ink-subtle dark:hover:text-white"}`,onClick:()=>i("preview"),children:"Print Preview"})]}),e.jsx("div",{className:"flex-1 mt-5",children:n==="editor"?e.jsx("textarea",{className:"h-full min-h-[520px] w-full resize-none rounded-xl border border-line dark:border-slate-700 bg-paper dark:bg-navy-950 p-4 text-sm leading-6 text-ink dark:text-slate-300 outline-none focus:border-legalGold focus:ring-2 focus:ring-legalGold/20",value:l||s,onChange:N=>o(N.target.value)}):e.jsx(A,{content:l||s})}),e.jsx("p",{className:"mt-4 text-xs leading-5 text-ink-subtle dark:text-ink-subtle",children:"This is a generated draft and should be verified before submission."})]})]})})})]})}export{P as default};

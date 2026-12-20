import{c,u as m,j as e,r as d}from"./index-o-nfwfhL.js";import{S as h}from"./save-CjDLa3Ht.js";import{F as u}from"./file-text-4JdlsFZr.js";import{D as p}from"./download-D2g6DtV6.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const x=c("Printer",[["path",{d:"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2",key:"143wyd"}],["path",{d:"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6",key:"1itne7"}],["rect",{x:"6",y:"14",width:"12",height:"8",rx:"1",key:"1ue0tg"}]]);function w({onPrint:t,onDownloadPdf:r,onDownloadDocx:o,onSave:a,saved:l}){const{t:s}=m();return e.jsxs("div",{className:"flex gap-2",children:[a&&e.jsxs("button",{className:"inline-flex h-10 px-3 items-center justify-center rounded-sm border border-line-strong text-navy-800 hover:bg-paper transition-colors",onClick:a,title:s("docGen.saveDraft")||"Save Draft",type:"button",children:[e.jsx(h,{className:"h-4 w-4 mr-2","aria-hidden":"true"}),e.jsx("span",{className:"text-sm font-semibold",children:l?"Saved":"Save"})]}),e.jsx("button",{className:"inline-flex h-10 w-10 items-center justify-center rounded-sm border border-line-strong text-navy-800 hover:bg-paper transition-colors",onClick:t,title:s("docGen.printPlaceholder")||"Print",type:"button",children:e.jsx(x,{className:"h-4 w-4","aria-hidden":"true"})}),e.jsx("button",{className:"inline-flex h-10 w-10 items-center justify-center rounded-sm bg-ink text-paper hover:bg-legalGold/90 transition-colors",onClick:r,title:"Download PDF",type:"button",children:e.jsx(u,{className:"h-4 w-4","aria-hidden":"true"})}),e.jsx("button",{className:"inline-flex h-10 w-10 items-center justify-center rounded-sm bg-navy-800 text-white hover:bg-navy-700 transition-colors",onClick:o,title:"Download DOCX",type:"button",children:e.jsx(p,{className:"h-4 w-4","aria-hidden":"true"})})]})}function j({content:t,isHtml:r=!1}){return e.jsxs("div",{className:"print-ready",children:[e.jsx("div",{className:"mt-5 min-h-[520px] whitespace-pre-wrap rounded-sm border border-line bg-paper p-6 sm:p-8 text-sm leading-6 text-ink shadow-inner font-serif",children:r?e.jsx("div",{dangerouslySetInnerHTML:{__html:t}}):t}),e.jsx("style",{dangerouslySetInnerHTML:{__html:`
        @media print {
          body * {
            visibility: hidden;
          }
          .print-ready, .print-ready * {
            visibility: visible;
          }
          .print-ready {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white;
            border: none;
            padding: 0;
            margin: 0;
            box-shadow: none;
          }
        }
      `}})]})}function S(t,r){const[o,a]=d.useState(()=>{try{const n=window.localStorage.getItem(t);return n?JSON.parse(n):r}catch(n){return console.error("Error reading from localStorage",n),r}}),[l,s]=d.useState(!1);return d.useEffect(()=>{},[r]),{draft:o,setDraft:a,saveDraft:n=>{try{const i=n||o;a(i),window.localStorage.setItem(t,JSON.stringify(i)),s(!0),setTimeout(()=>s(!1),3e3)}catch(i){console.error("Error saving to localStorage",i)}},saved:l}}export{w as D,x as P,j as a,S as u};

const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/ocr-CdfP2ogn.js","assets/epub-TDtrdbi3.js"])))=>i.map(i=>d[i]);
import{_ as m}from"./jspdf-BejGaP0I.js";import{K as p}from"./ScanApp-rPZVSVcc.js";import"./react-DebcDhoa.js";import"./index-C_VtH4ae.js";async function u(i,n){const{createWorker:o}=await m(async()=>{const{createWorker:t}=await import("./ocr-CdfP2ogn.js").then(r=>r.i);return{createWorker:t}},__vite__mapDeps([0,1])),e=await o("por"),a=[];try{await p(i,2,async(t,r,c)=>{const{data:s}=await e.recognize(t);a.push(s.text.trim()),n?.(r+1,c)})}finally{await e.terminate()}return a.map((t,r)=>a.length>1?`— Página ${r+1} —
${t}`:t).join(`

`).trim()}export{u as recognizePDF};

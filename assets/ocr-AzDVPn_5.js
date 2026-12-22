const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./ocr-CdfP2ogn.js","./epub-TDtrdbi3.js"])))=>i.map(i=>d[i]);
import{_ as s}from"./jspdf-BbfUFE2z.js";import{ah as p}from"./ScanApp-BIXCrVun.js";import"./react-BfkS4jAk.js";import"./index-yJHi2Sm4.js";import"./dist-BDbX7_b-.js";async function l(i,o){const{createWorker:n}=await s(async()=>{const{createWorker:t}=await import("./ocr-CdfP2ogn.js").then(r=>r.i);return{createWorker:t}},__vite__mapDeps([0,1]),import.meta.url),e=await n("por"),a=[];try{await p(i,2,async(t,r,m)=>{const{data:c}=await e.recognize(t);a.push(c.text.trim()),o?.(r+1,m)})}finally{await e.terminate()}return a.map((t,r)=>a.length>1?`— Página ${r+1} —
${t}`:t).join(`

`).trim()}export{l as recognizePDF};

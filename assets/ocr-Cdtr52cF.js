const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/ocr-CdfP2ogn.js","assets/epub-TDtrdbi3.js"])))=>i.map(i=>d[i]);
import{_ as m}from"./jspdf-CPoNunLM.js";import{ah as p}from"./ScanApp-NEW1im3t.js";import"./react-BfkS4jAk.js";import"./index-DaItFMmR.js";import"./dist-BDbX7_b-.js";async function y(i,o){const{createWorker:n}=await m(async()=>{const{createWorker:t}=await import("./ocr-CdfP2ogn.js").then(r=>r.i);return{createWorker:t}},__vite__mapDeps([0,1])),e=await n("por"),a=[];try{await p(i,2,async(t,r,c)=>{const{data:s}=await e.recognize(t);a.push(s.text.trim()),o?.(r+1,c)})}finally{await e.terminate()}return a.map((t,r)=>a.length>1?`— Página ${r+1} —
${t}`:t).join(`

`).trim()}export{y as recognizePDF};

import { stripComments } from './src/comment-stripper.js';
import { getProfiles, detectLanguageByContent, detectLanguageByFilename, languageMismatch } from './src/languages.js';
import { renderAdditionalSnippets } from './src/test-snippets.js';

const codeInput=document.querySelector('#codeInput');const output=document.querySelector('#outputCode');const languageSelect=document.querySelector('#languageSelect');const fileInput=document.querySelector('#fileInput');const fileName=document.querySelector('#fileName');const stats=document.querySelector('#stats');const whitespaceToggle=document.querySelector('#trimWhitespace');const wrapToggle=document.querySelector('#wrapText');const copyInputButton=document.querySelector('#copyInputButton');const copyButton=document.querySelector('#copyButton');const downloadButton=document.querySelector('#downloadButton');const swapButton=document.querySelector('#swapButton');const clearButton=document.querySelector('#clearButton');const themeButton=document.querySelector('#themeButton');const sampleButton=document.querySelector('#sampleButton');const languageWarning=document.querySelector('#languageWarning');const useDetectedButton=document.querySelector('#useDetectedLanguage');

const processingStatus = document.querySelector('#processingStatus');
function announceProcessing(message) {
  if (processingStatus && processingStatus.textContent !== message) processingStatus.textContent = message;
}

let currentFileName='';
let pendingDetectedLanguage='';
function languageName(id){return getProfiles().find(p=>p.id===id)?.name||id;}
function hideLanguageWarning(){pendingDetectedLanguage='';languageWarning.hidden=true;languageWarning.textContent='';useDetectedButton.hidden=true;}
function showLanguageWarning(mismatch){pendingDetectedLanguage=mismatch.detected;languageWarning.textContent=`This file looks like ${languageName(mismatch.detected)}, but ${languageName(mismatch.selected)} is selected. Keeping your selection.`;useDetectedButton.textContent=`Use ${languageName(mismatch.detected)}`;languageWarning.hidden=false;useDetectedButton.hidden=false;}
function loadLanguages(){languageSelect.innerHTML='<option value="auto">Auto detect</option>'+getProfiles().filter(p=>p.id!=='generic').map(p=>`<option value="${p.id}">${p.name}</option>`).join('');}
function lineCount(value){return value.length?value.split(/\r\n|\r|\n/).length:0;}
function byteCount(value){return new Blob([value]).size;}
let worker=null;let requestId=0;const WORKER_THRESHOLD=1_000_000;let pendingRequest=null;let workerBusy=false;
function updateStats(source,result,language){const removed=Math.max(0,source.length-result.length);const inputLines=lineCount(source);const outputLines=lineCount(result);const reduction=source.length?Math.round((removed/source.length)*100):0;stats.textContent=`${language} · ${removed.toLocaleString()} chars removed (${reduction}%) · ${inputLines} → ${outputLines} lines · ${byteCount(result).toLocaleString()} bytes`;}
function renderResult(result,language,id,source){if(id!==requestId)return;if(whitespaceToggle.checked)result=result.replace(/^[ \t]+$/gm,'').replace(/\n{3,}/g,'\n\n');output.value=result;updateStats(source,result,language);announceProcessing(pendingRequest.background?'Processing complete.':'');}
function fallbackToMainThread(request){try{renderResult(stripComments(request.source,request.language),request.language,request.id,request.source);}catch(error){if(request.id===requestId){stats.textContent=`Processing failed: ${error.message}. Your input is still available.`;announceProcessing(stats.textContent);}}}
function cancelWorker(){if(worker){worker.terminate();worker=null;}workerBusy=false;}
// Drops the request a newer input replaces. One still waiting is cancelled and the worker is kept; a running scan can only be ended with its worker.
function cancelPendingRequest(){if(!pendingRequest?.background)return;pendingRequest.background=false;if(workerBusy)cancelWorker();else worker?.postMessage({type:'cancel',id:pendingRequest.id});}
function getWorker(){if(!('Worker' in window))return null;if(!worker){try{worker=new Worker(new URL('./src/comment-worker.js',import.meta.url),{type:'module'});worker.addEventListener('message',event=>{const {type,id,result,error,language,source}=event.data;if(type==='started'){workerBusy=true;return;}if(type==='cancelled')return;workerBusy=false;if(id!==requestId)return;if(error){const request={id,source,language};cancelWorker();fallbackToMainThread(request);return;}renderResult(result,language,id,source);pendingRequest.background=false;});worker.addEventListener('error',()=>{const request=pendingRequest;cancelWorker();if(request)fallbackToMainThread(request);});}catch(error){cancelWorker();}}return worker;}
function process(){cancelPendingRequest();const source=codeInput.value;const selected=languageSelect.value;const language=selected==='auto'?detectLanguageByContent(source):selected;const id=++requestId;pendingRequest={id,source,language};if(source.length>=WORKER_THRESHOLD){const activeWorker=getWorker();if(activeWorker){pendingRequest.background=true;stats.textContent='Processing large file…';announceProcessing(stats.textContent);activeWorker.postMessage({type:'strip',id,source,language});return;}}fallbackToMainThread(pendingRequest);}

async function readFile(file) {
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.includes(0)) {
      stats.textContent = 'Binary file rejected (NUL byte found). Choose a text file.';
      return;
    }
  } catch {
    stats.textContent = 'Unable to read file. Choose another text file.';
    return;
  }
  try {
    codeInput.value = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    stats.textContent = `Invalid UTF-8 in ${file.name}. Choose a UTF-8 text file.`;
    return;
  }
  currentFileName = file.name;
  fileName.textContent = file.name;
  const mismatch = languageMismatch(file.name, languageSelect.value, codeInput.value);
  if (mismatch) {
    // Keep the explicit selection; only offer the detected profile.
    showLanguageWarning(mismatch);
  } else {
    hideLanguageWarning();
    const detected = detectLanguageByFilename(file.name, codeInput.value);
    languageSelect.value = detected === 'generic' ? 'auto' : detected;
  }
  process();
}
async function copyText(value, button, label) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    announceProcessing('Could not copy to the clipboard. Select the text and copy it manually.');
    return;
  }
  announceProcessing('');
  const original = button.textContent;
  button.textContent = label;
  setTimeout(() => { button.textContent = original; }, 1200);
}
function readPreference(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The control still works for this session when storage is blocked.
  }
}
function setWrap(){const value=wrapToggle.checked?'pre-wrap':'pre';codeInput.style.whiteSpace=value;output.style.whiteSpace=value;savePreference('ncc-wrap',String(wrapToggle.checked));}
function swap(){hideLanguageWarning();cancelPendingRequest();requestId++;pendingRequest=null;const input=codeInput.value;codeInput.value=output.value;output.value=input;currentFileName='';fileName.textContent='No file selected';const selected=languageSelect.value;const language=selected==='auto'?detectLanguageByContent(codeInput.value):selected;updateStats(codeInput.value,output.value,language);announceProcessing('');}
function clearAll(){hideLanguageWarning();codeInput.value='';output.value='';currentFileName='';fileName.textContent='No file selected';process();codeInput.focus();}
function loadSample(){const sample='// Remove this comment\nconst endpoint = "https://example.com/api//users";\n\n/* Temporary value */\nconst message = "Keep // this string";\nconsole.log(message);';codeInput.value=sample;currentFileName='';fileName.textContent='Sample code';hideLanguageWarning();languageSelect.value='javascript';process();codeInput.focus();}
function downloadOutput(){const base=currentFileName?currentFileName.replace(/\.[^.]+$/,''):'code';const extension=currentFileName&&currentFileName.includes('.')?currentFileName.slice(currentFileName.lastIndexOf('.')):'.txt';const blob=new Blob([output.value],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`${base}-stripped${extension}`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),0);}
function toggleTheme(){const dark=document.body.classList.toggle('dark');themeButton.textContent=dark?'Light mode':'Dark mode';savePreference('ncc-theme',dark?'dark':'light');}
loadLanguages();wrapToggle.checked=readPreference('ncc-wrap')!=='false';setWrap();if(readPreference('ncc-theme')==='dark'){document.body.classList.add('dark');themeButton.textContent='Light mode';}renderAdditionalSnippets();codeInput.addEventListener('input',()=>{hideLanguageWarning();process();});languageSelect.addEventListener('change',()=>{hideLanguageWarning();process();});useDetectedButton.addEventListener('click',()=>{if(!pendingDetectedLanguage)return;languageSelect.value=pendingDetectedLanguage;hideLanguageWarning();process();});whitespaceToggle.addEventListener('change',process);wrapToggle.addEventListener('change',setWrap);document.querySelector('#uploadButton').addEventListener('click',()=>fileInput.click());fileInput.addEventListener('change',e=>{const file=e.target.files?.[0];e.target.value='';if(file)readFile(file);});codeInput.addEventListener('dragover',e=>{e.preventDefault();codeInput.classList.add('drag');});codeInput.addEventListener('dragleave',()=>codeInput.classList.remove('drag'));codeInput.addEventListener('drop',e=>{e.preventDefault();codeInput.classList.remove('drag');const file=e.dataTransfer.files?.[0];if(file)readFile(file);});copyInputButton.addEventListener('click',()=>copyText(codeInput.value,copyInputButton,'Copied'));copyButton.addEventListener('click',()=>copyText(output.value,copyButton,'Copied'));downloadButton.addEventListener('click',downloadOutput);swapButton.addEventListener('click',swap);clearButton.addEventListener('click',clearAll);sampleButton.addEventListener('click',loadSample);themeButton.addEventListener('click',toggleTheme);codeInput.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key==='Enter')process();if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='s'){e.preventDefault();swap();}if(e.ctrlKey&&e.key.toLowerCase()==='d'){e.preventDefault();downloadOutput();}if(e.ctrlKey&&e.key.toLowerCase()==='l'){e.preventDefault();clearAll();}});process();

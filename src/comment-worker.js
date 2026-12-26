import { stripComments } from './comment-stripper.js';

// Requests wait here for a moment, so that a cancel message sent right after one can still remove it.
// A scan that has started cannot be interrupted: the page ends the worker for that.
const queue=[];

function processNext() {
  const request=queue.shift();
  if(!request) return;
  if(queue.length) setTimeout(processNext,0);
  const {type,id,source,language}=request;
  if(type==='strip') self.postMessage({type:'started',id});
  try {
    self.postMessage({id,source,language,result:stripComments(source,language)});
  } catch(error) {
    self.postMessage({id,source,language,error:error instanceof Error?error.message:String(error)});
  }
}

self.addEventListener('message',event=>{
  const request=event.data;
  const type=request?.type;
  if(type==='cancel') {
    const index=queue.findIndex(waiting=>waiting.id===request.id);
    if(index!==-1) {
      queue.splice(index,1);
      self.postMessage({type:'cancelled',id:request.id});
    }
    return;
  }
  // Requests without a type are the original protocol, which has no other messages than the answer.
  if((type!==undefined&&type!=='strip')||typeof request?.source!=='string') {
    self.postMessage({id:request?.id,error:'Malformed worker request'});
    return;
  }
  queue.push(request);
  if(queue.length===1) setTimeout(processNext,0);
});

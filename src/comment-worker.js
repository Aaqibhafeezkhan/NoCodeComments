import { stripComments } from './comment-stripper.js';
import { isKnownLanguage } from './languages.js';

// Requests wait here for a moment, so that a cancel message sent right after one can still remove it.
// A scan that has started cannot be interrupted: the page ends the worker for that.
const queue=[];
const validRequestId = id => typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id));

function isValidRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) return false;
  if (request.id !== undefined && !validRequestId(request.id)) return false;
  if (request.type === 'cancel') return validRequestId(request.id);
  if (request.type !== undefined && request.type !== 'strip') return false;
  if (typeof request.source !== 'string') return false;
  if (request.language !== undefined &&
      (typeof request.language !== 'string' || request.language.trim() !== request.language ||
       !isKnownLanguage(request.language))) return false;
  return true;
}

function postMalformedRequest(request) {
  const response = { error: 'Malformed worker request' };
  if (validRequestId(request?.id)) response.id = request.id;
  self.postMessage(response);
}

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

self.addEventListener('message', event => {
  const request = event.data;
  if (!isValidRequest(request)) {
    postMalformedRequest(request);
    return;
  }
  if (request.type === 'cancel') {
    const index = queue.findIndex(waiting => waiting.id === request.id);
    if (index !== -1) {
      queue.splice(index, 1);
      self.postMessage({ type: 'cancelled', id: request.id });
    }
    return;
  }
  // Requests without a type are the original protocol, which has no other messages than the answer.
  queue.push(request);
  if (queue.length === 1) setTimeout(processNext, 0);
});

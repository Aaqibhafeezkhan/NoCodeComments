import { stripComments } from './comment-stripper.js';

self.addEventListener('message',event=>{
  const {id,source,language}=event.data||{};
  try {
    self.postMessage({id,source,language,result:stripComments(source,language)});
  } catch(error) {
    self.postMessage({id,source,language,error:error instanceof Error?error.message:String(error)});
  }
});

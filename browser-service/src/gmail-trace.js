// Aggregate execution events only; never inspect database names, messages or mail data.
export const gmailDebugConfig={siteFlags:{'^https://mail\\.google\\.com/':{captureErrors:true}}};
export function caughtCategory(error){
 const text=typeof error?.message==='string'?error.message:'';
 if(/Illegal invocation|incompatible receiver/i.test(text))return 'invalid receiver';
 if(/not a function/i.test(text))return 'not callable';
 if(/Cannot read properties|Cannot set properties/i.test(text))return 'missing object';
 if(/is not defined/i.test(text))return 'missing variable';
 if(/Blocked a frame|Permission denied|cross.origin/i.test(text))return 'frame access';
 if(/quota/i.test(text))return 'quota';
 return 'unclassified';
}
export function createGmailTrace(){
 const counts=new Map();let pending=0;
 const add=key=>counts.set(key,(counts.get(key)||0)+1);
 const safeName=error=>['TypeError','SyntaxError','ReferenceError','SecurityError','InvalidStateError','QuotaExceededError','VersionError','AbortError'].includes(error?.name)?error.name:'Other';
 return {
  engineError(error){add('engine error '+safeName(error))},
  install(client,win){
   if(client.url.hostname!=='mail.google.com')return;
   add('Gmail frames initialized');
   // Replace the engine's default console dump before page scripts execute.
   // Preserve thrown/caught behavior: only aggregate a safe category.
   win.$scramerr=error=>add('caught '+safeName(error)+' / '+caughtCategory(error));
   if(win.XMLHttpRequest?.prototype.open)client.Proxy('XMLHttpRequest.prototype.open',{
    apply(ctx){if(ctx.args[2]===false)add('synchronous XHR requested')}
   });
   win.addEventListener('securitypolicyviolation',()=>add('policy violations'));
   win.addEventListener('error',event=>{if(event.target!==win)add('resource load errors')},true);
   // Observe operations made by Gmail. Do not open, delete or alter any database.
   if(win.IDBFactory?.prototype.open)client.Proxy('IDBFactory.prototype.open',{
    apply(ctx){
     let request;try{request=ctx.call()}catch(error){add('database exception '+safeName(error));throw error}
     pending++;add('database opens');let settled=false;
     const finish=kind=>{if(settled)return;settled=true;pending--;add(kind)};
     request.addEventListener('blocked',()=>add('database blocked'));
     request.addEventListener('success',()=>finish('database opened'),{once:true});
     request.addEventListener('error',()=>finish('database failed '+safeName(request.error)),{once:true});
     ctx.return(request);
    }
   });
   for(const name of ['Worker','SharedWorker']){
    if(typeof win[name]!=='function')continue;
    client.Proxy(name,{construct(ctx){
     let worker;try{worker=ctx.call()}catch(error){add(name+' exception '+safeName(error));throw error}
     add(name+' created');worker.addEventListener('error',()=>add(name+' errors'));ctx.return(worker);
    }});
   }
  },
  report(){return 'Gmail execution trace: gmail-caught-errors-5\nDatabase opens pending: '+pending+'\n'+([...counts].map(([key,n])=>key+': '+n).join('\n')||'No Gmail execution events observed in this tab.')}
 };
}

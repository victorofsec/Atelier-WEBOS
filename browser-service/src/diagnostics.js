// In-memory aggregate counts only. No URLs, headers, bodies or error messages.
export function observeTransport(transport, now=()=>Date.now()){
 const groups=new Map();
 const groupFor=remote=>{
  const host=remote.hostname;
  const name=['mail.google.com','accounts.google.com','play.google.com','apis.google.com'].includes(host)?host:
   host==='googlevideo.com'||host.endsWith('.googlevideo.com')?'googlevideo.com':
   host==='youtube.com'||host.endsWith('.youtube.com')?'youtube.com':
   host==='gstatic.com'||host.endsWith('.gstatic.com')?'gstatic.com':'Other hosts';
  if(!groups.has(name))groups.set(name,{pending:new Set(),statuses:new Map(),failed:0,streams:new Set(),completed:0,broken:0,cancelled:0,runtime:new Map()});
  return groups.get(name);
 };
 const request=transport.request.bind(transport);
 transport.request=async function(remote,...args){
  const group=groupFor(remote),item={since:now()};group.pending.add(item);
  try{
   const response=await request(remote,...args);group.statuses.set(response.status,(group.statuses.get(response.status)||0)+1);
   if(!(response.body instanceof ReadableStream))return response;
   const reader=response.body.getReader(),stream={last:now()};group.streams.add(stream);
   let finished=false,cancelRequested=false;
   const finish=kind=>{if(finished)return;finished=true;group.streams.delete(stream);group[kind]++;reader.releaseLock()};
   const body=new ReadableStream({
    async pull(controller){try{const result=await reader.read();if(result.done){finish(cancelRequested?'cancelled':'completed');controller.close()}else{stream.last=now();controller.enqueue(result.value)}}catch(error){finish('broken');controller.error(error)}},
    async cancel(reason){cancelRequested=true;try{await reader.cancel(reason)}finally{finish('cancelled')}}
   },{highWaterMark:0});
   return {...response,body};
  }
  catch(error){group.failed++;throw error}
  finally{group.pending.delete(item)}
 };
 const report=()=>['Browser compatibility: stream-diagnostics-2', 'Requests pending until response headers (not body completion):',
  ...[...groups].map(([host,g])=>`${host}: pending=${g.pending.size}, oldest=${g.pending.size?Math.round((now()-Math.min(...[...g.pending].map(p=>p.since)))/1000):0}s; HTTP ${[...g.statuses].map(([code,n])=>`${code}:${n}`).join(', ')||'none'}; network failures=${g.failed}; bodies active=${g.streams.size}, idle=${g.streams.size?Math.round((now()-Math.min(...[...g.streams].map(s=>s.last)))/1000):0}s, complete=${g.completed}, failed=${g.broken}, cancelled=${g.cancelled}; JS errors=${[...g.runtime].map(([name,n])=>`${name}:${n}`).join(', ')||'none'}`)
 ].join('\n');
 report.runtime=(remote,name)=>{const group=groupFor(remote);const safe=['TypeError','SyntaxError','ReferenceError','RangeError','SecurityError','AbortError'].includes(name)?name:'Other';group.runtime.set(safe,(group.runtime.get(safe)||0)+1)};
 return report;
}

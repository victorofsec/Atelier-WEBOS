// In-memory aggregate counts only. No URLs, headers, bodies or error messages.
export function observeTransport(transport, now=()=>Date.now()){
 const groups=new Map();
 const groupFor=remote=>{
  const host=remote.hostname;
  const name=['mail.google.com','accounts.google.com','play.google.com','apis.google.com'].includes(host)?host:
   host==='googlevideo.com'||host.endsWith('.googlevideo.com')?'googlevideo.com':
   host==='youtube.com'||host.endsWith('.youtube.com')?'youtube.com':
   host==='gstatic.com'||host.endsWith('.gstatic.com')?'gstatic.com':'Other hosts';
  if(!groups.has(name))groups.set(name,{pending:new Set(),statuses:new Map(),failed:0});
  return groups.get(name);
 };
 const request=transport.request.bind(transport);
 transport.request=async function(remote,...args){
  const group=groupFor(remote),item={since:now()};group.pending.add(item);
  try{const response=await request(remote,...args);group.statuses.set(response.status,(group.statuses.get(response.status)||0)+1);return response}
  catch(error){group.failed++;throw error}
  finally{group.pending.delete(item)}
 };
 return ()=>['Browser compatibility: yt-transitions-1', 'Requests pending until response headers (not body completion):',
  ...[...groups].map(([host,g])=>`${host}: pending=${g.pending.size}, oldest=${g.pending.size?Math.round((now()-Math.min(...[...g.pending].map(p=>p.since)))/1000):0}s; HTTP ${[...g.statuses].map(([code,n])=>`${code}:${n}`).join(', ')||'none'}; network failures=${g.failed}`)
 ].join('\n');
}

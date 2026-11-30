export function youtubeEmbed(value,base){
 let url;try{url=new URL(value,base)}catch{return null}
 if(!/^https?:$/.test(url.protocol)||url.username||url.password)return null;
 const host=url.hostname.toLowerCase();let id;
 if(host==='youtu.be')id=url.pathname.split('/')[1];
 else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(host)){
  if(url.pathname==='/watch')id=url.searchParams.get('v');
  else if(/^\/(shorts|live|embed)\//.test(url.pathname))id=url.pathname.split('/')[2];
 }
 if(!/^[a-zA-Z0-9_-]{11}$/.test(id||''))return null;
 const embed=new URL('https://www.youtube-nocookie.com/embed/'+id);
 embed.searchParams.set('playsinline','1');embed.searchParams.set('fs','0');
 const start=url.searchParams.get('start')||url.searchParams.get('t');
 if(start&&/^\d+s?$/.test(start))embed.searchParams.set('start',String(parseInt(start,10)));
 return embed.href;
}

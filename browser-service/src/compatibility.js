// Workaround recommended by Scramjet's maintainer for Chromium crashes:
// https://github.com/MercuryWorkshop/scramjet/issues/222
export function installYouTubeCompatibility(client, win) {
 const host=client.url.hostname;
 if(host!=='youtube.com'&&!host.endsWith('.youtube.com'))return;
 if(typeof win.Document?.prototype.startViewTransition!=='function')return;
 client.Proxy('Document.prototype.startViewTransition',{
  apply(ctx){
   const transition=ctx.call();
   transition.skipTransition();
   // Preserve the native object, update callback and promise semantics.
   ctx.return(transition);
  }
 });
}

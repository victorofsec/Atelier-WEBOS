// Sequential chunks keep memory use independent of the total file size.
async function uploadImportedBlob(file,onProgress=()=>{}){
 const id=[...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join(''),base='/api/uploads/'+id;
 const call=async(url,options)=>{const response=await cloudRequest(url,options,180000);const value=await response.json();if(!response.ok)throw Error(value.error||'Upload failed');return value};
 const started=await call(base+'?action=start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({size:file.size,type:file.type})});
 if(started.url)return started.url;
 try{
  const parts=[],chunkSize=16*1024*1024,total=Math.max(1,Math.ceil(file.size/chunkSize));
  for(let i=0;i<total;i++){
   let result;for(let attempt=0;attempt<3;attempt++){try{result=await call(base+'?part='+(i+1),{method:'PUT',body:file.slice(i*chunkSize,Math.min(file.size,(i+1)*chunkSize))});break}catch(error){if(attempt===2)throw error}}
   parts.push(result);onProgress(Math.round((i+1)/total*100));
  }
  return (await call(base+'?action=complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({parts})})).url;
 }catch(error){await cloudRequest(base,{method:'DELETE'}).catch(()=>{});throw error}
}
let importQueue=Promise.resolve();
readImports=function(list,parent){const input=Array.from(list);const run=()=>performImports(input,parent);const result=importQueue.then(run,run);importQueue=result.catch(()=>{});return result};
async function performImports(list,parent){
 if(parent==='root')parent='documents';let imported=0;const failures=[];
 for(const file of list){
  try{
   if(security.locked||security.busy)throw Error('Unlock your workspace first');
   const owner=cloud.user?.id,guest=cloud.guest;
   const detected=extensions[file.name.split('.').pop().toLowerCase()],type=detected==='code'?'text':detected||(file.type.startsWith('image/')?'image':file.type.startsWith('audio/')?'audio':file.type.startsWith('text/')?'text':'binary');
   toast('Importing '+file.name+'...');
   let content;
   if(type==='text'&&file.size<=4*1024*1024)content=typeof file.text==='function'?await file.text():await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsText(file)});
   else if(guest)content=URL.createObjectURL(file);
   else{if(!cloud.ready)throw Error('Connect to your cloud account before importing this file');content=await uploadImportedBlob(file,percent=>toast('Importing '+file.name+' - '+percent+'%'))}
   if(security.locked||cloud.user?.id!==owner||cloud.guest!==guest)throw Error('Workspace changed during import. Please retry.');
   let name=file.name.replace(/[\\/]/g,'_')||'Download';while(files.some(f=>f.parent===parent&&!f.deleted&&f.name===name))name='Copy of '+name;
   files.push({id:uid(),name,type,parent,content,mime:file.type,size:file.size,imported:true,note:false,modified:Date.now(),externalContent:type==='text'&&file.size>4*1024*1024});imported++;
   refreshFiles();await save();
  }catch(error){failures.push(file.name+': '+error.message)}
 }
 toast(imported+' file'+(imported===1?'':'s')+' imported'+(cloud.guest?' for this guest session':'')+(failures.length?'; '+failures.length+' failed. '+failures[0]:''));
 return {imported,failed:failures.length,failures};
}
const importAwareOpenFile=openFile;
openFile=function(file,w){if(file?.externalContent&&['text','code'].includes(fileKind(file)))return toast('This file is stored safely, but is too large for the built-in text editor. Download it to edit.');return importAwareOpenFile(file,w)};
const importAwareExport=exportFile;
exportFile=function(file){if(file.imported&&/^(?:blob:|\/api\/blob\/)/.test(file.content)){const a=document.createElement('a');a.href=file.content;a.download=file.name;a.click();return}return importAwareExport(file)};

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {withMultipart} from './lib/disk-multipart.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'atelier-upload-'));
const bucket=withMultipart({get:async()=>null},dir);
try {const up=await bucket.createMultipartUpload('owner/file',{httpMetadata:{contentType:'text/plain'}});const a=await up.uploadPart(1,Buffer.from('abc')),b=await up.uploadPart(2,Buffer.from('def'));assert.equal((await up.complete([a,b])).size,6);const obj=await bucket.get('owner/file',{range:new Headers({Range:'bytes=2-4'})});assert.equal(await new Response(obj.body).text(),'cde');await bucket.delete('owner/file');assert.equal(await bucket.get('owner/file'),null);console.log('PASS disk multipart assembly and streaming range download')}finally {for(const file of await fs.readdir(dir))await fs.unlink(path.join(dir,file));await fs.rmdir(dir)}

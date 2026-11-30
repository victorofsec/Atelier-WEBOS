import assert from 'node:assert/strict';
import {test} from 'node:test';
import {youtubeEmbed} from './src/media.js';
test('only real YouTube video addresses use the official player',()=>{
 for(const address of ['https://www.youtube.com/watch?v=M7lc1UVf-VE','https://youtu.be/M7lc1UVf-VE'])assert.equal(new URL(youtubeEmbed(address)).pathname,'/embed/M7lc1UVf-VE');
 assert.equal(new URL(youtubeEmbed('/watch?v=M7lc1UVf-VE&t=30s','https://www.youtube.com/')).searchParams.get('start'),'30');
 for(const address of ['https://www.youtube.com/shorts/M7lc1UVf-VE','https://m.youtube.com/shorts/M7lc1UVf-VE','https://www.youtube.com/results?search_query=music','https://youtube.com.evil.example/watch?v=M7lc1UVf-VE','https://user:password@youtube.com/watch?v=M7lc1UVf-VE','javascript:alert(1)','https://youtube.com/watch?v=invalid'])assert.equal(youtubeEmbed(address),null);
});

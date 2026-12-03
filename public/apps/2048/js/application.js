// Atelier adapter: keep the original engine isolated and persist through the desktop.
let started=false;
function start(state){if(started)return;started=true;if(state&&typeof state==='object')for(const key of ['bestScore','gameState'])if(typeof state[key]==='string')window.fakeStorage._data[key]=state[key];window.requestAnimationFrame(()=>new GameManager(4,KeyboardInputManager,HTMLActuator,LocalStorageManager))}
window.addEventListener('message',event=>{if(event.source===parent&&event.data?.atelierGameInit==='2048')start(event.data.state)});
parent.postMessage({atelierGameReady:'2048'},'*');setTimeout(()=>start(),3000);

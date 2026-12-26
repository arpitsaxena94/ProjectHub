import './style.css';
import { canMoveToken, nextTokenSteps, isSafeSquare, isWinner } from './rules.js';

const COLORS = [
  { id:'saffron', name:'Saffron', hex:'#e56a3a', dark:'#a64023', start:6, base:[[2,2],[4,2],[2,4],[4,4]], lane:[[7,1],[7,2],[7,3],[7,4],[7,5]] },
  { id:'jade', name:'Jade', hex:'#3b9a75', dark:'#23664d', start:19, base:[[10,2],[12,2],[10,4],[12,4]], lane:[[13,7],[12,7],[11,7],[10,7],[9,7]] },
  { id:'indigo', name:'Indigo', hex:'#6576c9', dark:'#3f4d91', start:32, base:[[10,10],[12,10],[10,12],[12,12]], lane:[[7,13],[7,12],[7,11],[7,10],[7,9]] },
  { id:'rose', name:'Rose', hex:'#c65c83', dark:'#883653', start:45, base:[[2,10],[4,10],[2,12],[4,12]], lane:[[1,7],[2,7],[3,7],[4,7],[5,7]] }
];
const PATH = [];
for(let x=1;x<=13;x++) PATH.push([x,0]);
for(let y=1;y<=13;y++) PATH.push([14,y]);
for(let x=13;x>=1;x--) PATH.push([x,14]);
for(let y=13;y>=1;y--) PATH.push([0,y]);
const $ = s => document.querySelector(s);
let playerCount = 4, players = [], current = 0, dice = null, canRoll = true, round = 1, gameOver = false, soundOn = false, audio;
const saved = localStorage.getItem('chausar-match');

function track(event, props={}) {
  try { window.posthog?.capture(event, { game:'chausar', ...props }); } catch {}
}
function initPlayers(count) {
  players = COLORS.slice(0,count).map((c,i)=>({ ...c, label:document.querySelector('#name-'+c.id)?.value.trim() || 'Player '+(i+1), tokens:Array.from({length:4},(_,n)=>({id:n,steps:-1})) }));
}
function playerSetup() {
  $('#playerSetup').innerHTML = COLORS.slice(0,playerCount).map((c,i)=>`<label class="name-field"><i style="--player:${c.hex}"></i><span>${c.name}</span><input id="name-${c.id}" maxlength="16" placeholder="Player ${i+1}" aria-label="${c.name} player name"></label>`).join('');
}
document.querySelectorAll('[data-count]').forEach(btn=>btn.addEventListener('click',()=>{
  playerCount=Number(btn.dataset.count);
  document.querySelectorAll('[data-count]').forEach(b=>b.classList.toggle('selected',b===btn));
  playerSetup();
}));
playerSetup();

function save() {
  if(!players.length || gameOver) return;
  localStorage.setItem('chausar-match',JSON.stringify({players:players.map(p=>({id:p.id,label:p.label,tokens:p.tokens})),current,dice,canRoll,round,playerCount}));
}
function restore() {
  if(!saved) return false;
  try {
    const data=JSON.parse(saved);
    if(!Array.isArray(data.players)||data.players.length<2||data.players.length>4) return false;
    players=data.players.map(p=>{const c=COLORS.find(x=>x.id===p.id);if(!c)throw Error('Invalid saved player');return {...c,label:String(p.label||c.name),tokens:p.tokens.map((t,i)=>({id:i,steps:Number(t.steps)}))};});
    current=Math.max(0,Math.min(players.length-1,data.current||0));dice=data.dice??null;canRoll=data.canRoll!==false;round=data.round||1;playerCount=players.length;gameOver=false;
    $('#setup').hidden=true;$('#game').hidden=false;render();$('#gameMessage').textContent='Welcome back. Your match is ready.';
    return true;
  } catch { localStorage.removeItem('chausar-match');return false; }
}
function posFor(player,token) {
  if(token.steps<0) return player.base[token.id];
  if(token.steps>=57) return [7,7];
  if(token.steps>=52) return player.lane[Math.min(4,token.steps-52)];
  return PATH[(player.start+token.steps)%52];
}
function svgEl(tag,attrs={},text='') {
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));
  if(text) el.textContent=text;
  return el;
}
function renderBoard() {
  const svg=$('#board');svg.replaceChildren();
  svg.append(svgEl('rect',{x:0,y:0,width:600,height:600,rx:24,fill:'#eee1c9'}));
  const cell=40, offset=20, xy=(p)=>[offset+p[0]*cell+cell/2,offset+p[1]*cell+cell/2];
  const zones=[{x:48,y:48,c:COLORS[0].hex},{x:392,y:48,c:COLORS[1].hex},{x:392,y:392,c:COLORS[2].hex},{x:48,y:392,c:COLORS[3].hex}];
  zones.forEach(z=>{svg.append(svgEl('rect',{x:z.x,y:z.y,width:160,height:160,rx:22,fill:z.c,opacity:.14,stroke:z.c,'stroke-width':3}));svg.append(svgEl('rect',{x:z.x+20,y:z.y+20,width:120,height:120,rx:18,fill:'#fffaf0',stroke:z.c,'stroke-width':2,opacity:.94}));});
  svg.append(svgEl('path',{d:'M280 48 L280 552 M48 280 L552 280',stroke:'#c5b394','stroke-width':1.5,'stroke-dasharray':'4 7',opacity:.4}));
  PATH.forEach((p,i)=>{
    const [cx,cy]=xy(p),owner=COLORS.find(c=>c.start===i);
    svg.append(svgEl('rect',{x:cx-18,y:cy-18,width:36,height:36,rx:8,fill:owner?owner.hex:'#fffaf0',stroke:isSafeSquare(i)?'#b38a43':'#d2c3a8','stroke-width':isSafeSquare(i)?3:1.5}));
    if(isSafeSquare(i)) svg.append(svgEl('path',{d:`M ${cx} ${cy-8} l2.6 5.3 5.9.9 -4.3 4.1 1 5.8 -5.2-2.8 -5.2 2.8 1-5.8 -4.3-4.1 5.9-.9z`,fill:'#b38a43'}));
    if(owner) svg.append(svgEl('circle',{cx,cy,r:5,fill:'#fff4dc'}));
  });
  players.forEach(p=>p.lane.forEach((pos,i)=>{const [cx,cy]=xy(pos);svg.append(svgEl('rect',{x:cx-17,y:cy-17,width:34,height:34,rx:8,fill:p.hex,opacity:.28,stroke:p.hex,'stroke-width':1.5}));}));
  svg.append(svgEl('path',{d:'M280 240 L360 280 L280 320 L200 280 Z',fill:'#d5b77f',stroke:'#aa8952','stroke-width':2}));
  svg.append(svgEl('circle',{cx:280,cy:280,r:29,fill:'#fff4dc',stroke:'#b38a43','stroke-width':2}));
  svg.append(svgEl('text',{x:280,y:286,'text-anchor':'middle','font-size':18,fill:'#785b30','font-family':'Georgia','font-weight':'bold'},'ॐ'));
  players.forEach(p=>p.tokens.forEach(t=>{
    const pos=posFor(p,t),[cx,cy]=xy(pos),same=players.flatMap(q=>q.tokens.map(z=>({q,z,pos:posFor(q,z)}))).filter(x=>x.pos[0]===pos[0]&&x.pos[1]===pos[1]);
    const ix=same.findIndex(x=>x.q.id===p.id&&x.z.id===t.id),angle=(Math.PI*2*ix)/Math.max(1,same.length),r=same.length>1?7:0,tx=cx+Math.cos(angle)*r,ty=cy+Math.sin(angle)*r;
    const selectable=!canRoll&&dice!==null&&p.id===players[current].id&&legalTokens().some(x=>x.id===t.id);
    const g=svgEl('g',{class:'token '+(selectable?'selectable':''),tabindex:selectable?0:-1,role:'button','aria-label':p.label+' goti '+(t.id+1)+(t.steps<0?' in courtyard':t.steps>=57?' home':''), 'data-player':p.id,'data-token':t.id});
    g.append(svgEl('circle',{cx:tx,cy:ty,r:13,fill:p.dark,stroke:'#fff5df','stroke-width':2}));
    g.append(svgEl('circle',{cx:tx,cy:ty-1,r:8,fill:p.hex,stroke:'#fff','stroke-width':1}));
    g.append(svgEl('circle',{cx:tx-3,cy:ty-4,r:2.2,fill:'#fff',opacity:.85}));
    if(selectable)g.append(svgEl('circle',{cx:tx,cy:ty,r:17,fill:'none',stroke:p.hex,'stroke-width':3,class:'pulse-ring'}));
    svg.append(g);
  }));
  svg.querySelectorAll('.token.selectable').forEach(g=>{const move=()=>moveToken(Number(g.dataset.token));g.addEventListener('click',move);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();move();}});});
}
function legalTokens() {
  if(dice===null)return [];
  return players[current].tokens.filter(t=>canMoveToken(t.steps,dice));
}
function renderScores() {
  $('#scoreList').innerHTML=players.map((p,i)=>`<div class="score-row ${i===current?'active':''}"><i style="--player:${p.hex}"></i><div class="score-name"><b>${escapeHTML(p.label)}</b><small>${p.tokens.filter(t=>t.steps===57).length} home · ${p.tokens.filter(t=>t.steps>=0&&t.steps<57).length} on board</small></div><div class="score-tokens">${p.tokens.map(t=>`<span class="${t.steps===57?'done':''}"></span>`).join('')}</div></div>`).join('');
  $('#scoreSummary').textContent=players.reduce((n,p)=>n+p.tokens.filter(t=>t.steps===57).length,0)+' / '+(players.length*4)+' home';
}
function renderTurn() {
  const p=players[current];$('#turnName').textContent=p.label;$('#turnSwatch').style.background=p.hex;
  $('#turnHint').textContent=canRoll?'Roll to move your gotis':'Choose a glowing goti';
  $('#diceResult').textContent=dice===null?'TAP TO ROLL':'YOU ROLLED '+dice;
  $('#diceBtn').textContent=dice===null?'⚄':['','⚀','⚁','⚂','⚃','⚄','⚅'][dice];
  $('#rollBtn').disabled=!canRoll||gameOver;$('#diceBtn').disabled=!canRoll||gameOver;
  $('#roundLabel').textContent='ROUND '+String(round).padStart(2,'0');
}
function render(){renderBoard();renderScores();renderTurn();}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function message(s){$('#gameMessage').textContent=s;}
function beep(freq=420,duration=.09){if(!soundOn)return;try{audio??=new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=freq;o.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(.06,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.start();o.stop(audio.currentTime+duration);}catch{}}
function roll() {
  if(!canRoll||gameOver)return;
  dice=Math.floor(Math.random()*6)+1;canRoll=false;beep(dice===6?650:400);
  track('chausar_dice_rolled',{value:dice,player_count:players.length,round});
  const moves=legalTokens();
  if(!moves.length){
    render();message(dice===6?'No goti can enter yet. Roll again.':'No legal move. Turn passes.');
    if(dice===6){canRoll=true;save();}else setTimeout(nextTurn,850);
  }else{
    render();message(moves.length===1?'One goti can move. Tap its glowing token.':'Choose a glowing goti to move.');
  }
  save();
}
function moveToken(tokenId) {
  if(canRoll||dice===null||gameOver)return;
  const p=players[current],token=p.tokens.find(t=>t.id===tokenId);
  if(!token||!legalTokens().some(t=>t.id===tokenId))return;
  const rolled=dice,wasHome=token.steps===-1;
  token.steps=nextTokenSteps(token.steps,rolled);
  let captured=0;
  if(token.steps<52){
    const pos=posFor(p,token);
    if(!isSafeSquare((p.start+token.steps)%52)){
      players.filter(q=>q.id!==p.id).forEach(q=>q.tokens.forEach(t=>{const other=posFor(q,t);if(t.steps>=0&&t.steps<52&&other[0]===pos[0]&&other[1]===pos[1]){t.steps=-1;captured++;}}));
    }
  }
  track('chausar_token_moved',{player:p.id,steps:token.steps,entered_from_courtyard:wasHome,roll:rolled,captured});
  if(captured){track('chausar_token_captured',{player:p.id,count:captured});message('A rival goti was captured! Take another turn.');beep(760,.15);}
  else if(token.steps===57){message(p.label+' brought a goti home!');beep(880,.2);}
  else message(wasHome?'Your goti has entered the board.': 'Goti moved '+rolled+' spaces.');
  dice=null;
  if(isWinner(p.tokens.map(t=>t.steps))){gameOver=true;localStorage.removeItem('chausar-match');track('chausar_game_finished',{winner:p.id,player_count:players.length,round});$('#winnerTitle').textContent=p.label+' wins!';$('#winnerText').textContent='All four gotis have reached home. A brilliant game of Chausar.';$('#winnerDialog').showModal();render();return;}
  if(rolled===6||captured){canRoll=true;message(captured?'Capture bonus! Roll again.':'Six! You get another turn.');}
  else nextTurn(false);
  save();render();
}
function nextTurn(increment=true){if(increment)round++;current=(current+1)%players.length;dice=null;canRoll=true;render();message(players[current].label+', it is your turn. Roll the dice.');save();}
function startGame(){initPlayers(playerCount);current=0;dice=null;canRoll=true;round=1;gameOver=false;$('#setup').hidden=true;$('#game').hidden=false;track('chausar_game_started',{player_count:playerCount});render();message(players[0].label+', roll a six to enter the board.');save();}
function newGame(){if(players.length&&!confirm('Start a new game? Your current match will be replaced.'))return;localStorage.removeItem('chausar-match');$('#game').hidden=true;$('#setup').hidden=false;players=[];dice=null;gameOver=false;playerSetup();}
$('#startBtn').addEventListener('click',startGame);
$('#rollBtn').addEventListener('click',roll);$('#diceBtn').addEventListener('click',roll);
$('#newGameBtn').addEventListener('click',newGame);
$('#rulesBtn').addEventListener('click',()=>$('#rulesDialog').showModal());
$('#closeRules').addEventListener('click',()=>$('#rulesDialog').close());
$('#playAgainBtn').addEventListener('click',()=>{$('#winnerDialog').close();localStorage.removeItem('chausar-match');$('#game').hidden=true;$('#setup').hidden=false;playerSetup();});
$('#soundBtn').addEventListener('click',()=>{soundOn=!soundOn;$('#soundBtn').textContent=soundOn?'♫ Sound on':'♪ Sound off';$('#soundBtn').setAttribute('aria-pressed',String(soundOn));});
$('#rulesDialog').addEventListener('click',e=>{if(e.target===$('#rulesDialog'))$('#rulesDialog').close();});
window.addEventListener('error',e=>{try{window.posthog?.captureException(e.error||new Error(e.message));}catch{}});
window.addEventListener('unhandledrejection',e=>{try{window.posthog?.captureException(e.reason instanceof Error?e.reason:new Error(String(e.reason)));}catch{}});
window.addEventListener('beforeunload',save);
if(!restore())$('#setup').hidden=false;

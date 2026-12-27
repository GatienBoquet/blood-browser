// Runs an instrumented build the way test suites do: Playwright and Puppeteer over CDP, a new context for each test,
// server-rendered and client-rendered React, forms, lists, dialogs, navigation. See README.md. Own pages only.
//   LLVM_PROFILE_FILE=DIR/%8m.profraw node bench/pgo/automation.mjs INSTRUMENTED      after npm ci in tests/cdp
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serve } from '../../tests/cdp/server.mjs';

const need = createRequire(new URL('../../tests/cdp/x.js', import.meta.url));
const puppeteer = need('puppeteer-core'), { chromium } = need('playwright-core');
const bin = path.resolve(process.argv[2] ?? ''), JS = path.join(import.meta.dirname, '../js/fixtures');
const LIBS = ['react', 'react-dom'].map((n) => fs.readFileSync(path.join(JS, n + '.js'), 'utf8'));
const CSS = ':root{--line:#d5d9e0;--ink:#1c2330}*{box-sizing:border-box}body{margin:0;color:var(--ink);font:15px/1.45 sans-serif}header{display:flex;justify-content:space-between;padding:12px 20px;border-bottom:1px solid var(--line)}.board{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;padding:20px}.column{border-radius:8px;background:#f5f6f8;padding:8px}.task{display:flex;gap:6px;margin:6px 0;padding:8px;border:1px solid var(--line);border-radius:6px;background:#fff}.task.done b{text-decoration:line-through;opacity:.6}.task:hover{border-color:#89a}.modal{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.4)}.modal form{width:360px;padding:24px;background:#fff}.error{color:#b00}input,select,textarea{display:block;width:100%;margin:4px 0 12px;padding:6px}button:disabled{opacity:.5}@media(max-width:700px){.board{grid-template-columns:1fr}}';
const APP = `const h=React.createElement,{useState,useEffect,useReducer,useRef,useMemo}=React;
const start=Array.from({length:90},(_,i)=>({id:i,title:'Task '+(i*31%97)+' '+['write','review','ship'][i%3],column:i%3,points:i%8,done:i%5===0}));
function reduce(s,a){switch(a.type){case'add':return[{id:s.length,...a.task},...s];case'move':return s.map(t=>t.id===a.id?{...t,column:(t.column+1)%3}:t);case'toggle':return s.map(t=>t.id===a.id?{...t,done:!t.done}:t);case'remove':return s.filter(t=>t.id!==a.id)}return s}
function Task({task,act}){return h('li',{className:'task'+(task.done?' done':''),'data-id':task.id},h('input',{type:'checkbox',checked:task.done,'aria-label':'Done '+task.title,onChange:()=>act({type:'toggle',id:task.id})}),h('b',null,task.title),h('span',null,task.points+' pt'),h('button',{onClick:()=>act({type:'move',id:task.id})},'Move'),h('button',{'aria-label':'Remove '+task.title,onClick:()=>act({type:'remove',id:task.id})},'x'))}
function Form({done,cancel}){const[v,set]=useState({title:'',owner:'',points:'1',note:''}),[error,fail]=useState(''),first=useRef();useEffect(()=>first.current.focus(),[]);const on=k=>e=>set(o=>({...o,[k]:e.target.value}));
return h('div',{className:'modal'},h('form',{role:'dialog','aria-label':'New task',onSubmit:e=>{e.preventDefault();if(v.title.trim().length<3){fail('Title is too short');return}setTimeout(()=>done({title:v.title,column:0,points:+v.points,done:false}),5)}},h('label',null,'Title',h('input',{ref:first,name:'title',value:v.title,onChange:on('title')})),h('label',null,'Owner',h('input',{name:'owner',type:'email',value:v.owner,onChange:on('owner')})),h('label',null,'Points',h('select',{name:'points',value:v.points,onChange:on('points')},[1,2,3,5,8].map(n=>h('option',{key:n,value:n},n)))),h('textarea',{name:'note',value:v.note,onChange:on('note')}),error&&h('p',{className:'error',role:'alert'},error),h('button',{type:'submit'},'Create'),h('button',{type:'button',onClick:cancel},'Cancel')))}
function Board(){const[tasks,act]=useReducer(reduce,start),[q,find]=useState(''),[open,show]=useState(false),[data,load]=useState(null),[live,alive]=useState(false);
useEffect(()=>{alive(true);const c=new AbortController();fetch('/api/user',{signal:c.signal}).then(r=>r.json()).then(load,()=>{});return()=>c.abort()},[]);
const shown=useMemo(()=>tasks.filter(t=>t.title.toLowerCase().includes(q.toLowerCase())),[tasks,q]);
return h('div',{'data-live':String(live)},h('header',null,h('h1',null,'Board'),h('nav',null,h('a',{href:'/hydrate'},'Server'),' ',h('a',{href:'/client'},'Client')),h('span',{id:'user'},data?data.name:'...')),h('p',{role:'status'},shown.length+' tasks'),h('input',{placeholder:'Search',value:q,onChange:e=>find(e.target.value)}),h('button',{onClick:()=>show(true)},'New task'),h('div',{className:'board'},['Todo','Doing','Done'].map((n,c)=>h('section',{key:n,className:'column'},h('h2',null,n),h('ul',null,shown.filter(t=>t.column===c).map(t=>h(Task,{key:t.id,task:t,act})))))),open&&h(Form,{cancel:()=>show(false),done:t=>{act({type:'add',task:t});show(false)}}))}
const root=document.getElementById('root');if(root.firstChild)ReactDOM.hydrateRoot(root,h(Board));else ReactDOM.createRoot(root).render(h(Board));`;
let markup = '';
const own = http.createServer((q, r) => {
  const at = q.url.split('?')[0], send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); };
  if (at === '/lib.js') return send('text/javascript', LIBS.join('\n'));
  if (at === '/app.js') return send('text/javascript', APP);
  if (at === '/app.css') return send('text/css', CSS);
  if (at === '/api/user') return send('application/json', '{"name":"Ada","roles":["admin","dev"]}');
  send('text/html; charset=utf-8', `<!doctype html><html lang=en><meta charset=utf-8><title>Board</title><link rel=stylesheet href=/app.css><body><div id=root>${at === '/hydrate' ? markup : ''}</div><script src=/lib.js></script><script src=/app.js></script>`);
}).listen(0, '127.0.0.1');
await new Promise((r) => own.once('listening', r));
const board = `http://127.0.0.1:${own.address().port}`, site = await serve();

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgo-')), shim = path.join(tmp, 'graceful.so');
execFileSync(process.env.CC ?? 'cc', ['-shared', '-fPIC', '-O1', '-o', shim, path.join(import.meta.dirname, 'graceful.c')]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function browser(use) {
  const p = spawn(bin, ['--remote-debugging-port=0', 'about:blank'], { env: { ...process.env, LD_PRELOAD: shim }, stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((yes, no) => { let t = ''; p.stderr.on('data', (d) => { t += d; const m = t.match(/ws:\S+/); if (m) yes(m[0]); }); p.on('exit', () => no(Error(t))); });
  await use(ws);
  await wait(1000);
  const gone = new Promise((r) => p.once('exit', r)); p.kill('SIGTERM'); await gone;
  await wait(2000); // page processes write their profiles when the browser has gone
}
const equal = (a, b) => { if (a !== b) throw Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

async function boardTest(b, i) {
  const c = await b.newContext({ viewport: { width: [1280, 1440, 600][i % 3], height: 800 } }), p = await c.newPage();
  p.setDefaultTimeout(20000);
  await p.goto(board + (i % 3 === 2 ? '/client' : '/hydrate'));
  await p.locator('[data-live=true]').waitFor(); await p.locator('#user', { hasText: 'Ada' }).waitFor();
  equal(await p.title(), 'Board'); equal(await p.getByRole('status').textContent(), '90 tasks');
  await p.getByPlaceholder('Search').fill('ship'); await p.getByText('30 tasks').waitFor();
  await p.getByPlaceholder('Search').clear(); await p.getByText('90 tasks').waitFor();
  await p.getByRole('button', { name: 'New task' }).click();
  const form = p.getByRole('dialog');
  await form.getByLabel('Title').fill('ab'); await form.getByRole('button', { name: 'Create' }).click(); await p.getByRole('alert').waitFor();
  await form.getByLabel('Title').pressSequentially('cdef'); // Playwright puts the caret first: cdefab
  await form.getByLabel('Owner').fill('a@b.example'); await form.getByLabel('Points').selectOption('5');
  await p.keyboard.press('Tab'); await form.locator('textarea').fill('Some words about it');
  await form.getByRole('button', { name: 'Create' }).click(); await p.getByText('91 tasks').waitFor();
  const row = p.locator('.task', { hasText: 'cdefab' });
  await row.getByRole('checkbox').check(); equal(await row.getAttribute('class'), 'task done'); await row.getByText('Move').hover(); await row.getByText('Move').click();
  equal(await p.locator('section').nth(1).locator('.task').count(), 31); await row.getByLabel('Remove').click(); await row.waitFor({ state: 'detached' });
  await p.evaluate(() => [...document.querySelectorAll('.task b')].map((e) => [e.textContent, e.getBoundingClientRect().width]));
  if (i % 4 === 0) await p.screenshot();
  await p.getByRole('link', { name: i % 2 ? 'Client' : 'Server' }).click(); await p.locator('[data-live=true]').waitFor();
  await c.close();
}
async function fixtures(b) {
  for (const url of ['/', '/form', '/fetcher', '/assets', '/table', '/spa', '/module', '/late', '/frames', '/boxes', '/lazy', '/roles', '/second']) {
    const c = await b.newContext(), p = await c.newPage();
    await p.goto(site.base + url); await p.locator('body').innerText(); await p.title();
    if (url === '/') { await p.click('#next'); await p.waitForURL('**/second'); await p.goBack(); }
    if (url === '/form') { await p.locator('input').first().fill('abc'); equal(await p.locator('input').first().inputValue(), 'abc'); }
    await c.close();
  }
}
await browser(async (ws) => {
  const b = await chromium.connectOverCDP(ws), c = await b.newContext(), p = await c.newPage();
  await p.goto(board + '/client'); await p.locator('[data-live=true]').waitFor();
  // What a server would have rendered: the same tree before its effects ran.
  markup = (await p.locator('#root').innerHTML()).replace('data-live="true"', 'data-live="false"').replace(/(<span id="user">)[^<]*/, '$1...');
  await c.close(); await b.close();
});
await browser(async (ws) => {
  const b = await chromium.connectOverCDP(ws);
  for (let i = 0; i < 40; i++) await boardTest(b, i);
  for (let i = 0; i < 6; i++) await fixtures(b);
  await b.close();
});
await browser(async (ws) => {
  const b = await chromium.connectOverCDP(ws); // four tests at a time, as test runners do
  await Promise.all([0, 1, 2, 3].map(async (w) => { for (let i = 0; i < 5; i++) await boardTest(b, w + i * 4); }));
  await b.close();
});
await browser(async (ws) => {
  const b = await puppeteer.connect({ browserWSEndpoint: ws });
  for (let i = 0; i < 12; i++) {
    const c = await b.createBrowserContext(), p = await c.newPage();
    await p.goto(board + '/hydrate'); await p.waitForSelector('[data-live=true]');
    await p.type('input[placeholder=Search]', 'review'); await p.waitForFunction(() => document.querySelector('[role=status]').textContent === '30 tasks');
    await p.click('.task button'); await p.$$eval('.task', (l) => l.length); await c.close();
  }
  await b.disconnect();
});
fs.rmSync(tmp, { recursive: true });
console.log('automation: 4 browsers, no failures');
process.exit(0);

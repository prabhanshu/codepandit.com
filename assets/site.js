/* codepandit.com shared helpers: query, safe localStorage, reduced motion, colour tokens for the canvas. */
"use strict";
const $ = (s, r=document) => r.querySelector(s);
const store = {
  get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
  set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
};
const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

function colors(){
  const s = getComputedStyle(document.documentElement), g = n => s.getPropertyValue(n).trim();
  return {paper:g('--paper'), panel:g('--paper-2'), ink:g('--ink'), muted:g('--ink-2'), line:g('--line'), soft:g('--line-soft'), red:g('--red'), amber:g('--amber'), ok:g('--ok'), blue:g('--blue'), rise:g('--coral-mid'), coral:g('--coral'), coralSoft:g('--coral-soft'), mono:g('--f-mono'), disp:g('--f-display')};
}

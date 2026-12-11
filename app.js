/**
 * ArmyChess AI — rules, engine, AI bridge, rendering and page wiring.
 *
 * The module follows one move through the app: board geometry generates legal
 * moves, the rules resolve a battle, the renderer paints the result, and the
 * AI turn validates every model reply against a freshly generated legal list.
 * The built-in engine always exists, so a missing or broken endpoint never
 * leaves the game stuck.
 *
 * @module app
 */
import { t, applyStaticI18n } from './i18n.js';

/* ============================================================ *
 * RULES
 * ============================================================ */
const FILES='abcde';
const NCOLS=5, NROWS=12, NCELLS=60;
const JADE=0, RED=1;

/** @param {number} i @returns {{c:number,r:number}} zero-based file and rank */
const cellOf=function(i){ return {c:i%NCOLS, r:(i/NCOLS)|0}; };
/** @param {number} c @param {number} r @returns {number} flat board index */
const idx=function(c,r){ return r*NCOLS+c; };
/** @param {number} c @param {number} r @returns {boolean} true inside the 5x12 board */
const inB=function(c,r){ return c>=0 && c<NCOLS && r>=0 && r<NROWS; };
/** @param {number} s @returns {number} the opposite side */
const other=function(s){ return s===JADE ? RED : JADE; };
/** @param {number} i @returns {string} algebraic square, e.g. c7 */
const sqName=function(i){ return FILES[i%NCOLS]+((i/NCOLS|0)+1); };
/**
 * Parse an algebraic square. The rank regex deliberately accepts only 1-12.
 * @param {string} name
 * @returns {number} board index, or -1 when the name is invalid
 */
function sqIndex(name){
  const m=/^([a-e])\s*(1[0-2]|[1-9])$/i.exec(String(name||'').trim());
  if(!m) return -1;
  return idx(FILES.indexOf(m[1].toLowerCase()), Number(m[2])-1);
}

/* names are English only: the tiles carry a picture, so nothing on the board
   depends on the reader's script */
const DEF={
  flag:     {en:'Flag',            rank:0, val:3000, mobile:false},
  marshal:  {en:'Field Marshal',   rank:9, val:100,  mobile:true},
  general:  {en:'General',         rank:8, val:82,   mobile:true},
  division: {en:'Major General',   rank:7, val:64,   mobile:true},
  brigade:  {en:'Brigadier General',rank:6, val:50,  mobile:true},
  regiment: {en:'Colonel',         rank:5, val:38,   mobile:true},
  battalion:{en:'Major',           rank:4, val:28,   mobile:true},
  company:  {en:'Captain',         rank:3, val:20,   mobile:true},
  platoon:  {en:'Lieutenant',      rank:2, val:14,   mobile:true},
  engineer: {en:'Engineer',        rank:1, val:11,   mobile:true},
  bomb:     {en:'Bomb',            rank:0, val:34,   mobile:true},
  mine:     {en:'Landmine',        rank:0, val:26,   mobile:false}
};
const ROSTER=[
  ['flag',1],['marshal',1],['general',1],['division',2],['brigade',2],['regiment',2],
  ['battalion',2],['company',3],['platoon',3],['engineer',3],['bomb',2],['mine',3]
];
/**
 * Expand ROSTER into one entry per physical piece, used when shuffling.
 * @returns {string[]} piece kinds, 25 per side
 */
function rosterKinds(){
  const out=[];
  for(const item of ROSTER) for(let k=0;k<item[1];k++) out.push(item[0]);
  return out;
}
const LADDER=['marshal','general','division','brigade','regiment','battalion','company','platoon','engineer'];
const SPECIALS=['bomb','mine','flag'];
/* two-letter codes keep the board grid aligned when the model reads a position */
const CODE={flag:'FL',marshal:'MA',general:'GN',division:'DV',brigade:'BG',regiment:'RG',
  battalion:'BT',company:'CO',platoon:'PL',engineer:'EN',bomb:'BM',mine:'MN'};

/* ------------------------------------------------------------ *
 * Piece art — coloured role insignia drawn once at load and embedded
 * as data URIs, so a piece never leans on a font or on a language.
 * Crown, laurel, stars, eagle, oak leaf, bars and the sapper's spade
 * stand in for the ranks named in the key; the board just draws them.
 * ------------------------------------------------------------ */
const INK='#263128', GOLD='#F4CB68', GOLD_D='#D9A340', SILVER='#DDE7ED',
      CREAM='#FFF6DF', WOOD='#C08E52', C_RED='#E4573E',
      NAVY='#354653', LEAF='#93C67E';
function starD(cx,cy,r){
  let d='';
  for(let k=0;k<10;k++){
    const rr=k%2?r*.44:r, a=(-90+k*36)*Math.PI/180;
    d+=(k?'L':'M')+(cx+rr*Math.cos(a)).toFixed(2)+' '+(cy+rr*Math.sin(a)).toFixed(2);
  }
  return d+'Z';
}
function goldStar(cx,cy,r){
  return '<path d="'+starD(cx,cy,r)+'" fill="'+GOLD+'" stroke="'+INK+'" stroke-width="1.25" stroke-linejoin="round"/>';
}
/**
 * Build every piece icon once, at module load, and cache it as a data URI.
 * The SVG uses only paths and fills, so a piece never depends on a font or on
 * the reader's language. The base64 encoding keeps the app single-file friendly.
 * @type {Object<string,string>}
 */
const ART=(function(){
  const o={};
  /* Field Marshal — rank badge: crown, crossed baton and sword, laurel */
  o.marshal=
    '<g stroke="'+INK+'" stroke-linejoin="round">'
   +'<g transform="translate(0 7)">'
   +'<g transform="rotate(-42 18 18)"><rect x="16.5" y="8" width="3" height="19" rx="1.5" fill="'+GOLD+'"/>'
   +'<circle cx="18" cy="7" r="2.2" fill="'+GOLD_D+'" stroke-width="1.1"/>'
   +'<circle cx="18" cy="27.4" r="1.6" fill="'+GOLD_D+'" stroke-width="1"/></g>'
   +'<g transform="rotate(42 18 18)"><path d="M16.8 7 L19.2 7 L18.7 21.5 L17.3 21.5Z" fill="'+SILVER+'" stroke-width="1"/>'
   +'<rect x="12.8" y="21" width="10.4" height="2.4" rx="1" fill="'+GOLD_D+'" stroke-width="1"/>'
   +'<rect x="16.7" y="23" width="2.6" height="5.2" rx="1.2" fill="'+WOOD+'" stroke-width="1"/></g>'
   +'</g>'
   +'<path d="M11.5 12 L12 4.5 L15 8 L18 2.2 L21 8 L24 4.5 L24.5 12 Z" fill="'+GOLD+'" stroke-width="1.2"/>'
   +'<rect x="11.2" y="11.2" width="13.6" height="3.4" rx="1.2" fill="'+GOLD_D+'" stroke-width="1.2"/>'
   +'<circle cx="18" cy="8.4" r="1.3" fill="'+C_RED+'" stroke-width=".8"/>'
   +'</g>'
   +'<path d="M9 32C4.5 27.5 4.5 21.5 8.5 18" fill="none" stroke="'+GOLD_D+'" stroke-width="2.2" stroke-linecap="round"/>'
   +'<path d="M27 32C31.5 27.5 31.5 21.5 27.5 18" fill="none" stroke="'+GOLD_D+'" stroke-width="2.2" stroke-linecap="round"/>'
   +'<ellipse cx="6.9" cy="27" rx="2.3" ry="1.1" transform="rotate(-48 6.9 27)" fill="'+GOLD+'"/>'
   +'<ellipse cx="6.2" cy="22.3" rx="2.3" ry="1.1" transform="rotate(-15 6.2 22.3)" fill="'+GOLD+'"/>'
   +'<ellipse cx="29.1" cy="27" rx="2.3" ry="1.1" transform="rotate(48 29.1 27)" fill="'+GOLD+'"/>'
   +'<ellipse cx="29.8" cy="22.3" rx="2.3" ry="1.1" transform="rotate(15 29.8 22.3)" fill="'+GOLD+'"/>';
  /* General — star in a laurel wreath */
  o.general=
    '<path d="M9.5 30C3.8 24.4 4.4 13.8 11 8.2" fill="none" stroke="'+LEAF+'" stroke-width="2.8" stroke-linecap="round"/>'
   +'<path d="M26.5 30C32.2 24.4 31.6 13.8 25 8.2" fill="none" stroke="'+LEAF+'" stroke-width="2.8" stroke-linecap="round"/>'
   +'<ellipse cx="6.8" cy="23.6" rx="2.7" ry="1.4" transform="rotate(-42 6.8 23.6)" fill="'+LEAF+'" stroke="'+INK+'" stroke-width=".8"/>'
   +'<ellipse cx="6.2" cy="17.2" rx="2.7" ry="1.4" transform="rotate(-12 6.2 17.2)" fill="'+LEAF+'" stroke="'+INK+'" stroke-width=".8"/>'
   +'<ellipse cx="9.2" cy="11.8" rx="2.7" ry="1.4" transform="rotate(28 9.2 11.8)" fill="'+LEAF+'" stroke="'+INK+'" stroke-width=".8"/>'
   +'<ellipse cx="29.2" cy="23.6" rx="2.7" ry="1.4" transform="rotate(42 29.2 23.6)" fill="'+LEAF+'" stroke="'+INK+'" stroke-width=".8"/>'
   +'<ellipse cx="29.8" cy="17.2" rx="2.7" ry="1.4" transform="rotate(12 29.8 17.2)" fill="'+LEAF+'" stroke="'+INK+'" stroke-width=".8"/>'
   +'<ellipse cx="26.8" cy="11.8" rx="2.7" ry="1.4" transform="rotate(-28 26.8 11.8)" fill="'+LEAF+'" stroke="'+INK+'" stroke-width=".8"/>'
   +goldStar(18,18,7.8);
  /* Major General — two stars, Brigadier General — one star */
  o.division=goldStar(11.4,18,7.2)+goldStar(24.6,18,7.2);
  o.brigade=goldStar(18,18,10.5);
  /* Colonel — heraldic eagle */
  o.regiment=
    '<path d="M16.4 20.2C12.4 15.2 7.4 13.4 2.4 14.2l4.2 2.4-3.6 1.6 5.2 1.4-3.8 2.2 5.8.4-2 2.6 6-1.6 2.2 3.4Z" fill="'+GOLD+'" stroke="'+INK+'" stroke-width="1.15" stroke-linejoin="round"/>'
   +'<path d="M19.6 20.2C23.6 15.2 28.6 13.4 33.6 14.2l-4.2 2.4 3.6 1.6-5.2 1.4 3.8 2.2-5.8.4 2 2.6-6-1.6-2.2 3.4Z" fill="'+GOLD+'" stroke="'+INK+'" stroke-width="1.15" stroke-linejoin="round"/>'
   +'<path d="M16 20.5 18 31 20 20.5Z" fill="'+GOLD_D+'" stroke="'+INK+'" stroke-width="1.1" stroke-linejoin="round"/>'
   +'<path d="M18.6 9.2c-3.4 0-5.4 2.3-5.4 5 0 2.4 1.7 4.2 3.8 4.6l-.6 2.6 2.6-1.4 2.6 1.4-.6-2.6c2.1-.4 3.8-2.2 3.8-4.6 0-2.7-2-5-5.4-5Z" fill="'+GOLD+'" stroke="'+INK+'" stroke-width="1.2" stroke-linejoin="round"/>'
   +'<path d="M13.4 13.2 10 14.4l3.4 1.2Z" fill="'+C_RED+'" stroke="'+INK+'" stroke-width=".9" stroke-linejoin="round"/>'
   +'<circle cx="17" cy="13" r=".95" fill="'+INK+'"/>';
  /* Major — serrated oak leaf */
  o.battalion=
    '<path d="M18 32C14 29.8 10.4 27.2 9 22.8c2.4.6 4 .2 5-1-3.2-1.2-5.2-4-5.2-7.2 1.9.8 3.4.6 4.4-.4C10.2 10.6 9.6 7.6 11 4.6c1.8 2.1 3.6 2.6 5 1.8.4-1.4 1.1-2.2 2-2.4.9.2 1.6 1 2 2.4 1.4.8 3.2.3 5-1.8 1.4 3 .8 6-1.2 9.6 1 1 2.5 1.2 4.4.4 0 3.2-2 6-5.2 7.2 1 1.2 2.6 1.6 5 1-1.4 4.4-5 7-9 9.2Z" fill="'+GOLD+'" stroke="'+INK+'" stroke-width="1.35" stroke-linejoin="round"/>'
   +'<path d="M18 6.5 17.4 29 M17.2 12 12.2 8.6 M17 17 11.3 15.4 M17.1 22 12.4 22.2 M18.8 12 23.8 8.6 M19 17 24.7 15.4 M18.9 22 23.6 22.2" fill="none" stroke="'+GOLD_D+'" stroke-width="1.35" stroke-linecap="round"/>';
  /* Captain and Lieutenant — silver bars */
  o.company=
    '<rect x="5.4" y="11.6" width="25.2" height="5.8" rx="2.2" fill="'+SILVER+'" stroke="'+INK+'" stroke-width="1.4"/>'
   +'<rect x="5.4" y="20.2" width="25.2" height="5.8" rx="2.2" fill="'+SILVER+'" stroke="'+INK+'" stroke-width="1.4"/>'
   +'<path d="M8.4 13.3h19.2 M8.4 21.9h19.2" stroke="#FFFFFF" stroke-width="1" opacity=".55" stroke-linecap="round"/>';
  o.platoon=
    '<rect x="4.4" y="15.2" width="27.2" height="6.2" rx="2.4" fill="'+SILVER+'" stroke="'+INK+'" stroke-width="1.5"/>'
   +'<path d="M8 17h20" stroke="#FFFFFF" stroke-width="1.1" opacity=".6" stroke-linecap="round"/>';
  /* Engineer / Sapper — helmeted soldier holding a spanner */
  o.engineer=
    '<circle cx="18" cy="18" r="15.5" fill="#F8E9B8"/>'
   +'<path d="M4 34c1-7 6.5-11 14-11s13 4 14 11Z" fill="#2E9C72" stroke="'+INK+'" stroke-width="1"/>'
   +'<path d="M11 12h14v7c0 3-3.1 5-7 5s-7-2-7-5Z" fill="#F3B49B" stroke="'+INK+'" stroke-width="1"/>'
   +'<rect x="10.5" y="12" width="15" height="5" rx="2" fill="#7ED08A" stroke="'+INK+'" stroke-width="1"/>'
   +'<path d="M7 11c0-5 4.5-8.5 11-8.5S29 6 29 11v1H7Z" fill="#11A26C" stroke="'+INK+'" stroke-width="1.2"/>'
   +'<rect x="5.5" y="11" width="25" height="2.5" rx="1.2" fill="#0E8B5D" stroke="'+INK+'" stroke-width="1"/>'
   +'<rect x="16" y="4.5" width="4" height="5" rx="1" fill="#0B7F54" opacity=".7"/>'
   +'<g transform="translate(26.5 25) scale(.9)">'
   +'<rect x="-1.4" y="-4" width="2.8" height="13" rx="1.4" fill="'+SILVER+'" stroke="'+INK+'" stroke-width="1.3"/>'
   +'<path d="M-1.05-10.7L-2.15-10.7L-4.3-7L-2.15-3.3L2.15-3.3L4.3-7L2.15-10.7L1.05-10.7L1.05-8.8L2.1-7L1.05-5.2L-1.05-5.2L-2.1-7L-1.05-8.8Z" fill="'+SILVER+'" stroke="'+INK+'" stroke-width="1.3" stroke-linejoin="round"/>'
   +'<path d="M-.4-2.4V7.4" stroke="#FFFFFF" stroke-width=".85" opacity=".6" stroke-linecap="round"/>'
   +'</g>'
   +'<rect x="23.2" y="24.6" width="6.6" height="5.6" rx="2.8" fill="#F3B49B" stroke="'+INK+'" stroke-width="1"/>';
  /* Bomb — dark sphere, lit fuse */
  o.bomb=
    '<circle cx="15.8" cy="22.6" r="9.7" fill="'+NAVY+'" stroke="'+CREAM+'" stroke-width="1.7"/>'
   +'<path d="M10.2 20.2c1.1-2.9 3.4-4.8 6.2-5.4" fill="none" stroke="'+SILVER+'" stroke-width="1.7" opacity=".65" stroke-linecap="round"/>'
   +'<path d="M21.2 15.4c1.7-3.4 4-4.5 5.6-7.4" fill="none" stroke="'+WOOD+'" stroke-width="2.8" stroke-linecap="round"/>'
   +'<circle cx="28" cy="6" r="2.7" fill="'+GOLD+'" stroke="'+C_RED+'" stroke-width="1.2"/>';
  /* Landmine — disc with the blast bursting above it */
  const blast=[[18,1.6],[20.8,6],[25.6,4.4],[23.8,9.4],[30.4,10.2],[25.2,13.6],[28.2,18.6],[22.2,16.6],
               [18,20.6],[13.8,16.6],[7.8,18.6],[10.8,13.6],[5.6,10.2],[12.2,9.4],[10.4,4.4],[15.2,6]];
  o.mine=
      '<path d="M4.5 24v3c0 2.6 6 4.6 13.5 4.6S31 29.6 31 27v-3Z" fill="'+NAVY+'" stroke="'+CREAM+'" stroke-width="1.5" stroke-linejoin="round"/>'
     +'<ellipse cx="18" cy="24" rx="13.5" ry="4.5" fill="#63705A" stroke="'+CREAM+'" stroke-width="1.5"/>'
     +'<ellipse cx="18" cy="23.8" rx="8.6" ry="2.6" fill="#485342" stroke="'+CREAM+'" stroke-width="1.1"/>'
     +'<path d="M'+blast.map(function(q){return q[0]+' '+q[1];}).join(' L')+'Z" fill="#F4A23E" stroke="'+INK+'" stroke-width="1.2" stroke-linejoin="round"/>'
     +'<path d="M18 6.4 20.2 10 23.8 9 21.6 12.2 24.4 15 20.2 14.2 18 17.4 15.8 14.2 11.6 15 14.4 12.2 12.2 9 15.8 10Z" fill="'+GOLD+'"/>'
     +'<circle cx="6.6" cy="5.2" r="1.3" fill="'+GOLD+'"/>'
     +'<circle cx="29.4" cy="5.2" r="1.3" fill="'+GOLD+'"/>';
  /* Flag — red banner, gold pole */
  o.flag=
    '<rect x="8.8" y="3.4" width="2.9" height="28.6" rx="1.45" fill="'+GOLD+'" stroke="'+INK+'" stroke-width="1.2"/>'
   +'<path d="M11.7 6.2c4.4-1.9 8.9 1.7 14 0v12.6c-5.1 1.7-9.6-1.9-14 0Z" fill="'+C_RED+'" stroke="'+INK+'" stroke-width="1.4" stroke-linejoin="round"/>'
   +'<path d="m16.2 10.1 1.1 2.4 2.6.4-1.9 1.8.4 2.6-2.2-1.3-2.2 1.3.4-2.6-1.9-1.8 2.6-.4z" fill="'+GOLD+'"/>';
  for(const k in o){
    o[k]='data:image/svg+xml;base64,'
      +btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">'+o[k]+'</svg>');
  }
  return o;
})();
/* one place that builds a piece image; `deco` drops the alt text where a name sits beside it */
/**
 * Render one cached piece image. Decorative uses drop the alt text so screen
 * readers do not repeat a name that already sits next to the icon.
 * @param {string} kind piece kind from DEF
 * @param {boolean} [deco] true when a visible label accompanies the icon
 * @returns {string} HTML for an img element
 */
function pieceArt(kind,deco){
  return '<img src="'+ART[kind]+'" alt="'+(deco?'':t('piece.'+kind))+'" draggable="false">';
}
/** Fill the rules legend and the sidebar rank ladder with the same cached icons. */
function paintPieceKey(){
  $$('.pk i[data-kind]').forEach(function(el){ el.innerHTML=pieceArt(el.dataset.kind,true); });
  const row=function(list){
    return '<div class="rtRow">'+list.map(function(k){
      return '<i class="rt" title="'+t('piece.'+k)+'">'+pieceArt(k,true)+'</i>';
    }).join('')+'</div>';
  };
  $('#rankLadder').innerHTML=row(LADDER)+row(SPECIALS);
}

/* A camp is a safe square: pieces there cannot be attacked, and camps must be
   left empty during deployment. Diagonal links are the only diagonals on the
   board and exist solely between a camp and its four neighbours. */
const CAMP=new Set([
  idx(1,2),idx(3,2),idx(2,3),idx(1,4),idx(3,4),
  idx(1,9),idx(3,9),idx(2,8),idx(1,7),idx(3,7)
]);
const CAMP_BY_SIDE=[
  new Set([idx(1,2),idx(3,2),idx(2,3),idx(1,4),idx(3,4)]),
  new Set([idx(1,9),idx(3,9),idx(2,8),idx(1,7),idx(3,7)])
];
const HQ=new Set([idx(1,0),idx(3,0),idx(1,11),idx(3,11)]);
function hqOf(side){ return side===JADE ? [idx(1,0),idx(3,0)] : [idx(1,11),idx(3,11)]; }
function hqSide(i){ const r=(i/NCOLS)|0; return r===0 ? JADE : (r===11 ? RED : -1); }

/* Rows 2, 6, 7 and 11 (zero-based 1, 5, 6, 10) are full-width railways;
   files a and e are vertical railways. railEdge() checks that two adjacent
   points are actually joined by a line, not merely neighbouring squares. */
const RAIL_ROWS=new Set([1,5,6,10]);
function isRailPoint(i){
  const o=cellOf(i);
  if(RAIL_ROWS.has(o.r)) return true;
  return (o.c===0||o.c===4) && o.r>=1 && o.r<=10;
}
function railEdge(i,j){
  const a=cellOf(i), b=cellOf(j);
  if(Math.abs(a.c-b.c)+Math.abs(a.r-b.r)!==1) return false;
  if(a.r===b.r) return RAIL_ROWS.has(a.r);
  const c=a.c, lo=Math.min(a.r,b.r);
  if((c===0||c===4) && lo>=1 && lo<=9) return true;
  if(c===2 && lo===5) return true;
  return false;
}
function roadAdj(i,j){
  const a=cellOf(i), b=cellOf(j);
  const dc=Math.abs(a.c-b.c), dr=Math.abs(a.r-b.r);
  if(dc+dr===1){
    if(dr===1){
      const lo=Math.min(a.r,b.r);
      if(lo===5 && (a.c===1||a.c===3)) return false;
    }
    return true;
  }
  if(dc===1 && dr===1) return CAMP.has(i)||CAMP.has(j);
  return false;
}

const ADJ=[];
for(let i=0;i<NCELLS;i++) ADJ.push([]);
for(let i=0;i<NCELLS;i++){
  for(let j=i+1;j<NCELLS;j++){
    if(roadAdj(i,j)){ ADJ[i].push(j); ADJ[j].push(i); }
  }
}
const DIRS=[[1,0],[-1,0],[0,1],[0,-1]];

const isMobile=function(p,i){ return DEF[p.kind].mobile && !HQ.has(i); };

/**
 * Generate every legal move for a side. Rail runs are expanded one step at a
 * time and stop at the first occupied point, because pieces never jump and
 * only engineers may turn a corner.
 * @param {Array<Object|null>} b 60-cell board
 * @param {number} side JADE or RED
 * @returns {Array<{from:number,to:number}>}
 */
function legalMoves(b,side){
  const out=[];
  const seen=new Set();
  for(let i=0;i<NCELLS;i++){
    const p=b[i];
    if(!p || p.side!==side || !isMobile(p,i)) continue;
    seen.clear();
    const add=function(j){
      if(seen.has(j)) return;
      const t=b[j];
      if(t){
        if(t.side===side) return;
        if(CAMP.has(j)) return;
        seen.add(j);
        out.push({from:i,to:j});
      }else{
        seen.add(j);
        out.push({from:i,to:j});
      }
    };
    for(let k=0;k<ADJ[i].length;k++) add(ADJ[i][k]);
    if(!isRailPoint(i)) continue;
    const o=cellOf(i);
    for(let d=0;d<4;d++){
      if(p.kind==='engineer') continue;
      const dc=DIRS[d][0], dr=DIRS[d][1];
      let cc=o.c, rr=o.r;
      for(;;){
        const nc=cc+dc, nr=rr+dr;
        if(!inB(nc,nr)) break;
        const j=idx(nc,nr);
        if(!railEdge(idx(cc,rr),j)) break;
        const t=b[j];
        if(t){
          if(t.side!==side && !CAMP.has(j)) add(j);
          break;
        }
        add(j);
        cc=nc; rr=nr;
      }
    }
    if(p.kind==='engineer'){
      const queue=[i];
      const vis=new Set([i]);
      while(queue.length){
        const cur=queue.shift();
        const cc=cur%NCOLS, rr=(cur/NCOLS)|0;
        for(let d=0;d<4;d++){
          const nc=cc+DIRS[d][0], nr=rr+DIRS[d][1];
          if(!inB(nc,nr)) continue;
          const j=idx(nc,nr);
          if(vis.has(j) || !railEdge(cur,j)) continue;
          vis.add(j);
          const t=b[j];
          if(t){
            if(t.side!==side && !CAMP.has(j)) add(j);
            continue;
          }
          add(j);
          queue.push(j);
        }
      }
    }
  }
  return out;
}

/**
 * Resolve a battle. The attacker and defender are revealed by the caller so
 * the result can be shown; the board itself is not mutated here.
 * @returns {'flag'|'both'|'att'|'def'}
 */
function fight(att,def){
  if(def.kind==='flag') return 'flag';
  if(att.kind==='bomb' || def.kind==='bomb') return 'both';
  if(def.kind==='mine') return att.kind==='engineer' ? 'att' : 'def';
  if(DEF[att.kind].rank > DEF[def.kind].rank) return 'att';
  if(DEF[att.kind].rank < DEF[def.kind].rank) return 'def';
  return 'both';
}

function makeSetup(side,rand){
  const rnd=rand||Math.random;
  const b=new Array(NCELLS).fill(null);
  const backR=side===JADE ? 0 : 11;
  const secondR=side===JADE ? 1 : 10;
  const rows=[];
  for(let k=0;k<6;k++) rows.push(side===JADE ? k : 11-k);
  const cells=[];
  for(const r of rows){
    for(let c=0;c<NCOLS;c++){
      const i=idx(c,r);
      if(!CAMP_BY_SIDE[side].has(i)) cells.push(i);
    }
  }
  const hq=hqOf(side);
  const flagCell=hq[rnd()<0.5?0:1];
  const otherHQ=hq[0]===flagCell?hq[1]:hq[0];
  b[flagCell]={side,kind:'flag',revealed:false};
  const free=cells.filter(function(i){ return i!==flagCell; });
  const shuffle=function(a){
    for(let i=a.length-1;i>0;i--){ const j=(rnd()*(i+1))|0; const t=a[i]; a[i]=a[j]; a[j]=t; }
    return a;
  };
  let rest=shuffle(free.slice());
  const take=function(pred,n){
    const picked=[];
    for(let k=0;k<rest.length && picked.length<n;k++){
      if(pred(rest[k])) picked.push(rest[k]);
    }
    rest=rest.filter(function(i){ return picked.indexOf(i)<0; });
    return picked;
  };
  for(const i of take(function(i){
    const r=(i/NCOLS)|0;
    return (r===backR||r===secondR) && i!==otherHQ;
  },3)) b[i]={side,kind:'mine',revealed:false};
  for(const i of take(function(i){
    const r=(i/NCOLS)|0;
    return r!==backR && i!==otherHQ;
  },2)) b[i]={side,kind:'bomb',revealed:false};

  const restKinds=rosterKinds();
  for(const item of [['flag',1],['mine',3],['bomb',2]]){
    for(let k=0;k<item[1];k++) restKinds.splice(restKinds.indexOf(item[0]),1);
  }
  shuffle(restKinds);
  const spots=shuffle(rest.slice());
  for(let k=0;k<restKinds.length;k++){
    b[spots[k]]={side,kind:restKinds[k],revealed:false};
  }
  return b;
}

/**
 * Validate a deployment: flag in a headquarters, mines in the last two rows,
 * bombs off the back row, camps empty, and every piece in its own half.
 * @returns {boolean}
 */
function setupValid(b,side){
  let flags=0;
  for(let i=0;i<NCELLS;i++){
    const p=b[i];
    if(!p) continue;
    if(p.side!==side) continue;
    if(CAMP.has(i)) return false;
    if(p.kind==='flag'){
      flags++;
      if(!HQ.has(i) || hqSide(i)!==side) return false;
    }
    if(p.kind==='mine'){
      const r=(i/NCOLS)|0;
      if(side===JADE ? r>1 : r<10) return false;
    }
    if(p.kind==='bomb'){
      const r=(i/NCOLS)|0;
      if(side===JADE ? r===0 : r===11) return false;
    }
  }
  return flags===1;
}
/* ===== RULES END ===== */

/* ------------------------------------------------------------ *
 * Config
 * ------------------------------------------------------------ */
/** @param {string} s @param {ParentNode} [r] @returns {Element|null} */
const $=function(s,r){ return (r||document).querySelector(s); };
/** @param {string} s @param {ParentNode} [r] @returns {Element[]} */
const $$=function(s,r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); };
/** Escape text inserted into innerHTML. @param {*} s @returns {string} */
const esc=function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
/** @param {number} ms @returns {Promise<void>} */
const sleep=function(ms){ return new Promise(function(r){ setTimeout(r,ms); }); };

const LS_KEY='aikit.armychess';
const DEFAULT_CFG={baseUrl:'',apiKey:'',model:'',temperature:0.2};
const S={cfg:Object.assign({},DEFAULT_CFG)};

function saveCfg(){ try{ localStorage.setItem(LS_KEY,JSON.stringify({cfg:S.cfg})); }catch(e){} }
function loadCfg(){
  let d=null;
  try{ d=JSON.parse(localStorage.getItem(LS_KEY)||'null'); }catch(e){ d=null; }
  if(d && d.cfg) S.cfg=Object.assign({},DEFAULT_CFG,d.cfg);
}
/**
 * A model is usable only when both an endpoint and a model id are set. OpenAI
 * additionally needs a key; local servers such as Ollama do not.
 * @returns {boolean}
 */
function modelReady(){
  const c=S.cfg;
  if(!String(c.baseUrl||'').trim() || !String(c.model||'').trim()) return false;
  if(c.apiKey && c.apiKey.trim()) return true;
  return !/api\.openai\.com/i.test(c.baseUrl);
}
/**
 * Accept a base URL, a /v1 URL or a full chat/completions URL and always
 * return the chat-completions endpoint the API expects.
 * @param {string} raw
 * @returns {string}
 */
function resolveEndpoint(raw){
  let u=String(raw||'').trim().replace(/\s+/g,'');
  if(!u) return '';
  u=u.replace(/\/+$/,'');
  if(/\/chat\/completions$/i.test(u)) return u;
  if(/\/v\d+[a-z0-9]*$/i.test(u)) return u+'/chat/completions';
  return u+'/v1/chat/completions';
}
function modelsEndpoint(){ return resolveEndpoint(S.cfg.baseUrl).replace(/\/chat\/completions$/i,'')+'/models'; }
function authHeaders(cfg){
  const h={'Content-Type':'application/json'};
  if(cfg.apiKey && cfg.apiKey.trim()) h.Authorization='Bearer '+cfg.apiKey.trim();
  return h;
}
/**
 * Turn a fetch failure into a short, user-facing message. A TypeError almost
 * always means CORS or an unreachable host, which is worth saying explicitly.
 * @param {Error & {status?:number}} err
 * @returns {string}
 */
function describeFetchError(err){
  if(err && err.name==='AbortError') return t('err.timeout');
  if(err && err.status) return err.message;
  if(err instanceof TypeError) return t('err.cors');
  return (err && err.message) || t('err.generic');
}

/**
 * POST a chat-completions request. A 25s abort keeps a silent endpoint from
 * freezing the AI turn; non-2xx replies surface the server's short detail.
 * @param {Array<{role:string,content:string}>} messages
 * @param {{temperature?:number,maxTokens?:number}} [opts]
 * @returns {Promise<string>} the model's text reply
 */
async function chat(messages,opts){
  opts=opts||{};
  const url=resolveEndpoint(S.cfg.baseUrl);
  if(!url) throw new Error(t('err.noEndpoint'));
  const body={
    model:S.cfg.model,
    messages:messages,
    temperature: opts.temperature!=null ? opts.temperature : Number(S.cfg.temperature),
    max_tokens: opts.maxTokens || 260,
    stream:false
  };
  const ctrl=typeof AbortController!=='undefined' ? new AbortController() : null;
  const timer=ctrl ? setTimeout(function(){ ctrl.abort(); },25000) : null;
  let res;
  try{
    res=await fetch(url,{method:'POST',headers:authHeaders(S.cfg),body:JSON.stringify(body),signal:ctrl?ctrl.signal:undefined});
  }catch(err){
    if(timer) clearTimeout(timer);
    throw new Error(describeFetchError(err));
  }
  if(timer) clearTimeout(timer);
  if(!res.ok){
    let detail='';
    try{
      const txt=await res.text();
      try{
        const j=JSON.parse(txt);
        detail=(j && j.error && (j.error.message||j.error)) || j.message || '';
      }catch(e2){ detail=txt; }
    }catch(e3){}
    const err=new Error(t('err.request',{status:res.status,detail:detail?': '+String(detail).slice(0,240):''}));
    err.status=res.status;
    throw err;
  }
  let data;
  try{ data=await res.json(); }
  catch(e4){ throw new Error(t('err.noJson')); }
  const msg=data && data.choices && data.choices[0] && data.choices[0].message;
  let content=msg ? msg.content : '';
  if(Array.isArray(content)) content=content.map(function(c){ return (c && (c.text||c.content)) || ''; }).join('');
  content=String(content||'').trim();
  if(!content) throw new Error(t('err.emptyReply'));
  return content;
}

/* ------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------ */
const halves=(function(){
  const a=new Array(NCELLS);
  for(let i=0;i<NCELLS;i++) a[i]=(i/NCOLS|0)<6 ? JADE : RED;
  return a;
})();

const G={
  b:new Array(NCELLS).fill(null),
  phase:'setup',
  turn:JADE,
  player:JADE,
  sel:-1,
  swapSel:-1,
  moves:[],
  thinking:false,
  over:false,
  winner:null,
  lastBattle:'',
  quiet:0
};
let aiTimer=null;

/** English side name for the model prompt; UI text uses uiSideName(). @returns {string} */
function sideName(s){ return s===JADE ? 'Jade' : 'Red'; }
/** @returns {string} translated side name for visible text */
function uiSideName(s){ return t(s===JADE?'side.jade':'side.red'); }

/* ------------------------------------------------------------ *
 * Board art
 * ------------------------------------------------------------ */
/**
 * Draw the 5x12 board once as SVG. Roads come from roadAdj(), railway strokes
 * from railEdge(); camps and headquarters are marked separately and keep their
 * original Chinese glyphs out of the UI.
 * @returns {void}
 */
function buildArt(){
  const P=100, M=50;
  const pt=function(i){ const o=cellOf(i); return {x:M+o.c*P, y:M+(11-o.r)*P}; };
  let roads='', rails='', sleepers='';
  for(let i=0;i<NCELLS;i++){
    for(let j=i+1;j<NCELLS;j++){
      if(!roadAdj(i,j)) continue;
      const a=pt(i), b=pt(j);
      const line='<line x1="'+a.x+'" y1="'+a.y+'" x2="'+b.x+'" y2="'+b.y+'"/>';
      if(railEdge(i,j)){ rails+=line; sleepers+=line; }
      else roads+=line;
    }
  }
  let camps='';
  CAMP.forEach(function(i){
    const p=pt(i);
    camps+='<circle class="camp" cx="'+p.x+'" cy="'+p.y+'" r="39"/>';
    camps+='<circle class="campIn" cx="'+p.x+'" cy="'+p.y+'" r="27"/>';
  });
  let hqs='';
  HQ.forEach(function(i){
    const p=pt(i);
    const cls=hqSide(i)===JADE ? 'hqJ' : 'hqR';
    hqs+='<rect class="'+cls+'" x="'+(p.x-44)+'" y="'+(p.y-44)+'" width="88" height="88" rx="12"/>';
    hqs+='<path class="hqMark" d="M'+(p.x-21)+' '+(p.y+15)+' L'+p.x+' '+(p.y-15)
      +' L'+(p.x+21)+' '+(p.y+15)+' Z M'+(p.x-5)+' '+(p.y+15)+' L'+p.x+' '+(p.y+2)
      +' L'+(p.x+5)+' '+(p.y+15)+'"/>';
  });
  const front='<line class="front" x1="50" y1="600" x2="450" y2="600"/>'
    +'<path class="mtn" d="M138 606 l12 -20 l12 20"/>'
    +'<path class="mtn" d="M338 606 l12 -20 l12 20"/>';
  $('#boardArt').innerHTML='<svg viewBox="0 0 500 1200" preserveAspectRatio="none" aria-hidden="true">'
    +camps+hqs
    +'<g class="roads">'+roads+'</g>'
    +'<g class="rails">'+rails+'</g>'
    +'<g class="sleepers">'+sleepers+'</g>'
    +front
    +'</svg>';
}

/* ------------------------------------------------------------ *
 * Render
 * ------------------------------------------------------------ */
function posStyle(c,r){
  return 'left:'+((c+0.5)/NCOLS*100).toFixed(4)+'%;top:'+(((11-r)+0.5)/NROWS*100).toFixed(4)+'%';
}
function countPieces(side){
  let n=0;
  for(let i=0;i<NCELLS;i++){ const p=G.b[i]; if(p&&p.side===side) n++; }
  return n;
}

/**
 * Paint the whole board from G: pieces, legal-move marks, hit targets,
 * status, battle note and log. Every mutation of game state calls this once.
 * @returns {void}
 */
function render(){
  const marks={};
  const active=G.phase==='play' && !G.over && !G.thinking && G.turn===G.player && G.sel>=0;
  if(active){
    const list=legalMoves(G.b,G.turn);
    for(let k=0;k<list.length;k++){
      if(list[k].from===G.sel) marks[list[k].to]=!!G.b[list[k].to];
    }
  }
  let pieces='';
  for(let i=0;i<NCELLS;i++){
    const p=G.b[i];
    if(!p) continue;
    const o=cellOf(i);
    const mine=p.side===G.player;
    const face=mine||p.revealed;
    let cls='pt pc '+(p.side===JADE?'jade':'red');
    if(!face) cls+=' back';
    if(i===G.sel) cls+=' sel';
    const rev=(!mine && p.revealed) ? '<span class="rev"></span>' : '';
    pieces+='<div class="'+cls+'" data-i="'+i+'" style="'+posStyle(o.c,o.r)+'">'
      +(face?pieceArt(p.kind):'<b>?</b>')+rev+'</div>';
  }
  let markHtml='';
  Object.keys(marks).forEach(function(k){
    const i=Number(k), o=cellOf(i);
    markHtml+='<span class="pt mk'+(marks[k]?' cap':'')+'" style="'+posStyle(o.c,o.r)+'"></span>';
  });
  $('#pieces').innerHTML=pieces;
  $('#marks').innerHTML=markHtml;
  $('#board').classList.toggle('deploying', G.phase==='setup' && !G.over);
  const hits=$$('#hits .hit');
  for(let k=0;k<hits.length;k++){
    const i=Number(hits[k].dataset.i), p=G.b[i];
    let label=sqName(i);
    if(p) label+=' '+(p.side===G.player||p.revealed?t('piece.'+p.kind):t('aria.hidden'));
    else if(CAMP.has(i)) label+=' '+t('aria.camp');
    else if(HQ.has(i)) label+=' '+t('aria.hq');
    hits[k].setAttribute('aria-label',label);
  }
  renderStatus();
  renderLog();
}

function buildHits(){
  let hits='';
  for(let i=0;i<NCELLS;i++){
    const o=cellOf(i);
    hits+='<button type="button" class="pt hit" data-i="'+i+'" style="'+posStyle(o.c,o.r)+'" aria-label="'+sqName(i)+'"></button>';
  }
  $('#hits').innerHTML=hits;
}

function renderStatus(){
  const dot=$('#turnDot');
  const chip=$('#turnChip'), sub=$('#turnSub');
  if(G.phase==='setup'){
    chip.textContent=t('turn.deploy');
    sub.textContent=t('turn.setup');
    dot.className='turnDot';
  }else if(G.over){
    chip.textContent=G.winner===null ? t('status.draw') : (G.winner===G.player ? t('status.youWin') : t('status.aiWins'));
    sub.textContent=t('turn.over');
    dot.className='turnDot done';
  }else{
    const yours=G.turn===G.player;
    chip.textContent=yours ? t('status.yourMove') : (G.thinking?t('status.aiThinking'):t('status.aiToMove'));
    sub.textContent=uiSideName(G.turn)+' · '+countPieces(JADE)+'/'+countPieces(RED);
    dot.className='turnDot '+(G.turn===JADE?'jade':'red')+(G.thinking?' thinking':'');
  }
  const box=$('#battleBox');
  if(G.lastBattle && G.phase!=='setup'){
    box.hidden=false;
    box.innerHTML='<b>'+t('log.last')+'</b>'+esc(G.lastBattle);
  }else if(box.dataset.note!=='1'){
    box.hidden=true;
  }
  $('#deployPane').hidden=G.phase!=='setup';
  $('#playActions').hidden=G.phase==='setup';
  $('#startBtn').disabled=G.phase!=='setup';
}

function renderLog(){
  const list=$('#moveList');
  if(!G.moves.length){
    list.innerHTML='<li class="mvEmpty">'+t('log.empty')+'</li>';
  }else{
    const rows=G.moves.map(function(m,k){
      const open=m.side===G.player||m.revealed;
      const label=open?pieceArt(m.kind,true):'?';
      return '<li class="mv"><span class="mvNo">'+(k+1)+'</span>'
        +'<span class="mvSide '+(m.side===JADE?'jade':'red')+(open?'':' unk')+'">'+label+'</span>'
        +'<span class="mvTxt">'+esc(sqName(m.from)+'→'+sqName(m.to))+(m.res?' <span class="mvRes">'+esc(m.res)+'</span>':'')+'</span></li>';
    });
    list.innerHTML=rows.join('');
    list.scrollTop=list.scrollHeight;
  }
  $('#moveCount').textContent=String(G.moves.length);
}

/* ------------------------------------------------------------ *
 * Play
 * ------------------------------------------------------------ */
function flashBad(i){
  const o=cellOf(i);
  const d=document.createElement('span');
  d.className='pt cellbad';
  d.style.cssText='width:15%;aspect-ratio:1;border-radius:4px;z-index:9;pointer-events:none;'+posStyle(o.c,o.r);
  $('#marks').appendChild(d);
  setTimeout(function(){ if(d.parentNode) d.parentNode.removeChild(d); },440);
}

/**
 * Build the full sentence used in the battle note. Short forms in the move
 * list are produced separately by doMove() to keep that column narrow.
 * @param {Object} res result returned by applyMove()
 * @param {number} side attacking side
 * @returns {string} localised battle description
 */
function battleLine(res,side){
  if(!res || res.type==='move') return '';
  const a=t('piece.'+res.p.kind), d=t('piece.'+res.t.kind);
  if(res.type==='flag') return t('battle.flag',{side:uiSideName(side),piece:a});
  if(res.res==='both') return t('battle.both',{a:a,b:d});
  if(res.res==='att') return t('battle.win',{a:a,b:d});
  return t('battle.lost',{a:a,b:d});
}

function applyMove(mv){
  const b=G.b;
  const p=b[mv.from], t=b[mv.to];
  if(!t){
    b[mv.to]=p; b[mv.from]=null;
    return {type:'move',p:p,t:null};
  }
  p.revealed=true; t.revealed=true;
  const r=fight(p,t);
  if(r==='flag'){
    b[mv.from]=null; b[mv.to]=p;
    return {type:'flag',p:p,t:t,res:r};
  }
  if(r==='att'){ b[mv.to]=p; b[mv.from]=null; }
  else if(r==='def'){ b[mv.from]=null; }
  else { b[mv.from]=null; b[mv.to]=null; }
  return {type:'battle',p:p,t:t,res:r};
}

function doMove(mv,side){
  const box=$('#battleBox');
  delete box.dataset.note;
  const p=G.b[mv.from];
  if(!p) return;
  const kind=p.kind;
  const res=applyMove(mv);
  let resTxt='';
  if(res.type==='flag') resTxt=t('log.takesFlag');
  else if(res.type==='battle'){
    const d=t('piece.'+res.t.kind);
    if(res.res==='both') resTxt=t('log.bothRemoved',{piece:d});
    else if(res.res==='att') resTxt=t('log.takes',{piece:d});
    else resTxt=t('log.lostTo',{piece:d});
  }
  G.moves.push({from:mv.from,to:mv.to,side:side,kind:kind,revealed:p.revealed,res:resTxt});
  if(res.t) G.lastBattle=battleLine(res,side);
  G.sel=-1; G.swapSel=-1;
  G.quiet = res.t ? 0 : G.quiet+1;
  G.turn=other(side);
  render();

  if(res.type==='flag'){ endGame(side,'flag'); return; }
  if(G.quiet>170){ endGame(null,'draw'); return; }
  if(!legalMoves(G.b,G.turn).length){ endGame(side,'stuck'); return; }
  if(res.t) toast(battleLine(res,side),3400);
  if(G.turn!==G.player) maybeAI();
}

/* Deployment move: swap two of your pieces, or move one to an empty point.
   Used by both the tap flow and drag-and-drop. */
function setupSwap(from,to){
  if(G.phase!=='setup'||G.over) return false;
  const a=G.b[from];
  if(!a||a.side!==G.player) return false;
  const bb=G.b[to];
  if(bb){
    if(bb.side!==G.player){ toast(t('deploy.swapOnly')); return false; }
    G.b[from]=bb; G.b[to]=a;
    if(setupValid(G.b,G.player)) toast(t('deploy.swapped'));
    else{
      G.b[from]=a; G.b[to]=bb;
      toast(t('deploy.badSwap'));
    }
  }else{
    if(CAMP.has(to)){ toast(t('deploy.campEmpty')); return false; }
    if(halves[to]!==G.player){ toast(t('deploy.ownHalf')); return false; }
    G.b[from]=null; G.b[to]=a;
    if(setupValid(G.b,G.player)) toast(t('deploy.moved'));
    else{
      G.b[from]=a; G.b[to]=null;
      toast(t('deploy.badMove'));
    }
  }
  G.swapSel=-1;
  render();
  return true;
}

function attempt(i){
  if(G.over) return;
  if(G.phase==='setup') return;          // deployment is drag and drop only
  if(G.thinking || G.turn!==G.player) return;
  const p=G.b[i];
  if(G.sel>=0){
    const list=legalMoves(G.b,G.turn);
    const mv=list.filter(function(m){ return m.from===G.sel && m.to===i; })[0];
    if(mv){ doMove(mv,G.player); return; }
    if(G.sel===i){ G.sel=-1; render(); return; }
  }
  if(p && p.side===G.player){ G.sel=i; render(); return; }
  if(G.sel>=0){ toast(t('move.illegal')); flashBad(i); }
}

function endGame(winner,why){
  G.over=true;
  G.thinking=false;
  G.winner=winner;
  clearTimeout(aiTimer);
  render();
  const you=winner===G.player;
  let body='';
  if(why==='flag'){
    body=t('end.body.flag',{side:uiSideName(winner)});
  }else if(why==='stuck'){
    body=t('end.body.stuck',{side:uiSideName(G.turn)});
  }else{
    body=t('end.body.draw');
  }
  $('#endKicker').textContent = why==='flag' ? t('end.kicker.flag') : (why==='draw' ? t('end.kicker.draw') : t('end.kicker.stuck'));
  $('#endHeadline').textContent = winner===null ? t('status.draw') : (you?t('status.youWin'):t('status.aiWins'));
  $('#endBody').textContent=body;
  $('#endDialog').hidden=false;
  $('#endClose').focus();
  toast(winner===null ? t('end.toast.draw') : (you?t('end.toast.win'):t('end.toast.lose')),3200);
}

/* ------------------------------------------------------------ *
 * AI
 * ------------------------------------------------------------ */
function maybeAI(){
  if(G.over || G.thinking) return;
  if(G.turn===G.player) return;
  clearTimeout(aiTimer);
  aiTimer=setTimeout(function(){ aiTurn(); },480);
}

async function aiTurn(){
  if(G.over || G.thinking || G.turn===G.player) return;
  const legal=legalMoves(G.b,G.turn);
  if(!legal.length){ endGame(G.player,'stuck'); return; }
  const started=performance.now();
  G.thinking=true;
  renderStatus();

  let mv=null, thought='', warn='';
  if(modelReady()){
    try{
      const reply=await requestModelMove(legal);
      if(reply){ mv=reply.mv; thought=reply.thought; }
      else{
        warn=t('ai.noLegal');
        toast(t('ai.toastReject'));
      }
    }catch(err){
      warn=t('ai.endpointError',{detail:describeFetchError(err)});
      toast(t('ai.toastEndpoint'));
    }
  }
  if(G.over || G.turn===G.player){ G.thinking=false; render(); return; }
  if(!mv){
    await sleep(30);
    if(G.over || G.turn===G.player){ G.thinking=false; render(); return; }
    mv=chooseLocal(legalMoves(G.b,G.turn));
  }

  const wait=Math.max(0,480-(performance.now()-started));
  if(wait>0) await sleep(wait);
  if(G.over || G.turn===G.player){ G.thinking=false; render(); return; }
  G.thinking=false;

  const now=legalMoves(G.b,G.turn);
  let chosen=null;
  for(let k=0;k<now.length;k++) if(mv && now[k].from===mv.from && now[k].to===mv.to){ chosen=now[k]; break; }
  if(!chosen){
    if(mv) warn=t('ai.stale');
    chosen=chooseLocal(now) || now[0];
    if(!chosen){ G.thinking=false; render(); return; }
  }
  if(!G.b[chosen.from]){ G.thinking=false; render(); return; }
  if(thought) G.lastBattle=thought;
  doMove(chosen,RED);
  if(warn && !G.over){
    const box=$('#battleBox');
    box.dataset.note='1';
    box.hidden=false;
    box.innerHTML='<b>'+t('log.note')+'</b>'+esc(warn);
  }
}

/* ----- belief and scoring ----- */
function beliefs(){
  const out={};
  for(let i=0;i<NCELLS;i++){
    const p=G.b[i];
    if(!p || p.side!==G.player || p.revealed) continue;
    out[p.kind]=(out[p.kind]||0)+1;
  }
  return out;
}
function fightDelta(attKind,defKind){
  if(defKind==='flag') return 3000;
  if(attKind==='bomb'||defKind==='bomb') return DEF[defKind].val - DEF[attKind].val;
  if(defKind==='mine') return attKind==='engineer' ? DEF.mine.val : -DEF[attKind].val;
  const ar=DEF[attKind].rank, dr=DEF[defKind].rank;
  if(ar>dr) return DEF[defKind].val;
  if(ar<dr) return -DEF[attKind].val;
  return DEF[defKind].val - DEF[attKind].val;
}
function expectedFight(attKind,targetIsHQ,list){
  let total=0, weight=0;
  for(const k in list){
    if(k==='flag' && !targetIsHQ) continue;
    const n=list[k];
    weight+=n;
    total += n*fightDelta(attKind,k);
  }
  return weight ? total/weight : 0;
}
function posEval(b,side){
  let s=0, flag=-1;
  for(let i=0;i<NCELLS;i++){ const p=b[i]; if(p&&p.side===side&&p.kind==='flag'){ flag=i; break; } }
  for(let i=0;i<NCELLS;i++){
    const p=b[i];
    if(!p||p.side!==side||p.kind==='flag') continue;
    const o=cellOf(i);
    if(CAMP.has(i)) s+=6;
    if(HQ.has(i)) s-=4;
    const goalR = side===RED ? 0 : 11;
    const dr=Math.abs(o.r-goalR);
    const dc=Math.min(Math.abs(o.c-1),Math.abs(o.c-3));
    s += Math.max(0, 10-(dr+dc))*0.85;
    if(flag>=0){
      const f=cellOf(flag);
      const d=Math.max(Math.abs(o.c-f.c),Math.abs(o.r-f.r));
      if(d<=2) s+=2.6;
    }
  }
  return s;
}
function scoreMove(mv,list){
  const p=G.b[mv.from], t=G.b[mv.to];
  if(!p) return -1e9;
  let s=Math.random()*1.4;
  const b2=G.b.slice();
  if(t && t.revealed){
    const r=fight(p,t);
    if(r==='flag') return 1e6;
    s += fightDelta(p.kind,t.kind);
    if(r==='att'){ b2[mv.to]=p; b2[mv.from]=null; }
    else if(r==='both'){ b2[mv.to]=null; b2[mv.from]=null; }
    else { b2[mv.from]=null; }
  }else if(t){
    s += expectedFight(p.kind,HQ.has(mv.to),list);
    b2[mv.to]=p; b2[mv.from]=null;
  }else{
    b2[mv.to]=p; b2[mv.from]=null;
  }
  s += (posEval(b2,RED)-posEval(G.b,RED));
  return s;
}
function chooseLocal(legal){
  if(!legal||!legal.length) return null;
  const list=beliefs();
  let best=null, bestScore=-Infinity;
  for(let k=0;k<legal.length;k++){
    const s=scoreMove(legal[k],list);
    if(s>bestScore){ bestScore=s; best=legal[k]; }
  }
  return best;
}

/* ----- model ----- */
const AI_SYSTEM=[
  'You are a strong ArmyChess AI player — an expert at Luzhanqi (Chinese army chess).',
  'The board is 5 files (a-e) by 12 ranks. Rank 1 is Jade\'s back row, rank 12 is Red\'s back row. You are Red.',
  'Ranks high to low: marshal, general, division, brigade, regiment, battalion, company, platoon, engineer. A higher rank takes a lower one; equal ranks remove both.',
  'A bomb removes both pieces against anything, landmines included. A landmine cannot move; only an engineer removes it — any other piece dies on it.',
  'The flag cannot move and sits in one of the two headquarters. Enter the enemy headquarters that holds the flag to win. You can also win by leaving the enemy with no legal move.',
  'Roads move one point. Railways (rows 2, 6, 7, 11; files a and e from row 2 to row 11; the three front crossings at a, c, e between rows 6 and 7) let a piece run any distance straight, never jumping. Only an engineer may turn corners on railways.',
  'A piece in a camp cannot be attacked, and no piece may enter an occupied camp. A piece that enters a headquarters never moves again.',
  'You do not know the enemy ranks, except the pieces listed as revealed. Choose exactly one move from the legal list and copy it verbatim.',
  'Reply with one JSON object and nothing else: {"from":"c5","to":"c6","thought":"12 words at most"}'
].join('\n');

function boardTextForAI(){
  const rows=['      a    b    c    d    e'];
  for(let r=NROWS-1;r>=0;r--){
    let line=(' '+String(r+1)).padEnd(5,' ')+'  ';
    for(let c=0;c<NCOLS;c++){
      const i=idx(c,r), p=G.b[i];
      let tok;
      if(p){
        if(p.side===RED || p.revealed) tok=CODE[p.kind];
        else tok='??';
      }else if(CAMP.has(i)) tok='CAMP';
      else if(HQ.has(i)) tok='HQ';
      else tok='..';
      line+=tok.padEnd(5,' ');
    }
    rows.push(line.replace(/\s+$/,''));
  }
  return rows.join('\n');
}

function aiPrompt(legal){
  const own=[], seen=[];
  for(let i=0;i<NCELLS;i++){
    const p=G.b[i];
    if(!p) continue;
    if(p.side===RED) own.push(DEF[p.kind].en+' '+sqName(i));
    else if(p.revealed) seen.push(DEF[p.kind].en+' '+sqName(i));
  }
  let unknown=0;
  for(let i=0;i<NCELLS;i++){ const p=G.b[i]; if(p&&p.side===JADE&&!p.revealed) unknown++; }
  const list=legal.map(function(m){ return sqName(m.from)+'-'+sqName(m.to); }).join(' ');
  return [
    'POSITION — your pieces are Red, file a on the left, rank 12 at the top. CAMP = camp, HQ = headquarters, ?? = unknown Jade piece.',
    'CODES — MA field marshal(9), GN general(8), DV major general(7), BG brigadier general(6), RG colonel(5), BT major(4), CO captain(3), PL lieutenant(2), EN engineer(1), BM bomb, MN landmine, FL flag.',
    boardTextForAI(),
    '',
    'YOUR PIECES: '+(own.join(', ')||'(none)'),
    'REVEALED JADE PIECES: '+(seen.join(', ')||'(none)'),
    'UNKNOWN JADE PIECES: '+unknown,
    'LAST MOVES: '+(G.moves.slice(-8).map(function(m){ return sideName(m.side)+' '+sqName(m.from)+'-'+sqName(m.to); }).join(', ')||'(none)'),
    '',
    'LEGAL MOVES (copy exactly one):',
    list,
    '',
    'Reply with JSON only: {"from":"<square>","to":"<square>","thought":"<12 words>"}'
  ].join('\n');
}

function parseReply(raw){
  const s=String(raw||'').replace(/```(?:json)?/gi,'');
  let obj=null;
  const start=s.indexOf('{');
  if(start>=0){
    let depth=0, end=-1;
    for(let i=start;i<s.length;i++){
      if(s[i]==='{') depth++;
      else if(s[i]==='}'){ depth--; if(!depth){ end=i; break; } }
    }
    if(end>start){ try{ obj=JSON.parse(s.slice(start,end+1)); }catch(e){ obj=null; } }
  }
  let from=obj && (obj.from||obj.start||obj.source);
  let to=obj && (obj.to||obj.end||obj.dest||obj.target||obj.move);
  const thought=obj && (obj.thought||obj.reason||obj.why||'');
  if(!from || !to){
    const m=s.match(/([a-e])\s*(1[0-2]|[1-9])\s*(?:-|–|—|>|to|→)\s*([a-e])\s*(1[0-2]|[1-9])/i);
    if(m){ from=m[1]+m[2]; to=m[3]+m[4]; }
  }
  return {from:String(from||'').trim(),to:String(to||'').trim(),thought:String(thought||'').slice(0,200)};
}
function matchLegal(parsed,legal){
  const f=sqIndex(parsed.from), t=sqIndex(parsed.to);
  if(f<0||t<0) return null;
  for(let k=0;k<legal.length;k++) if(legal[k].from===f && legal[k].to===t) return legal[k];
  return null;
}
async function requestModelMove(legal){
  const msgs=[
    {role:'system',content:AI_SYSTEM},
    {role:'user',content:aiPrompt(legal)}
  ];
  const example=sqName(legal[0].from)+'-'+sqName(legal[0].to);
  for(let attempt=1;attempt<=3;attempt++){
    const raw=await chat(msgs,{temperature:Number(S.cfg.temperature),maxTokens:240});
    const parsed=parseReply(raw);
    const mv=matchLegal(parsed,legal);
    if(mv) return {mv:mv,thought:parsed.thought};
    msgs.push({role:'assistant',content:String(raw).slice(0,400)});
    msgs.push({role:'user',content:t('err.retry',{example:example})});
  }
  return null;
}

/* ------------------------------------------------------------ *
 * Toast & settings
 * ------------------------------------------------------------ */
let toastTimer=null;
function toast(msg,ms){
  const el=$('#toast');
  el.textContent=msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){ el.classList.remove('show'); },ms||2600);
}

function syncAiLabels(){
  const ready=modelReady();
  const name=ready ? String(S.cfg.model||'AI') : t('opp.builtin');
  $('#statusText').textContent=name;
  $('#statusPill').classList.toggle('on',ready);
  $('#statusPill').hidden=!ready;
  $('#settingsBtn').hidden=!ready;
  $('#connectBtn').hidden=ready;
  $('#aiState').textContent=ready?t('opp.model'):t('opp.local');
  $('#aiLine').textContent=ready
    ? t('opp.lineModel',{name:name})
    : t('opp.lineRed');
}

function openSettings(){
  $('#cfgUrl').value=S.cfg.baseUrl||'';
  $('#cfgKey').value=S.cfg.apiKey||'';
  $('#cfgModel').value=S.cfg.model||'';
  $('#cfgTemp').value=String(S.cfg.temperature);
  $('#cfgTempVal').textContent=Number(S.cfg.temperature).toFixed(2);
  $('#cfgResolved').textContent=resolveEndpoint(S.cfg.baseUrl)||'—';
  $('#testResult').textContent='';
  $('#testResult').className='testResult';
  $('#modelChips').hidden=true;
  $('#modelChips').innerHTML='';
  $('#cfgKey').type='password';
  $('#toggleKey').textContent=t('settings.show');
  $('#settingsSheet').hidden=false;
  $('#cfgUrl').focus();
}
function closeSettings(){ $('#settingsSheet').hidden=true; }
function openRules(){ $('#rulesSheet').hidden=false; $('#rulesSheet .sheetPanel').scrollTop=0; }
function closeRules(){ $('#rulesSheet').hidden=true; }

function saveSettings(){
  S.cfg={
    baseUrl:$('#cfgUrl').value.trim(),
    apiKey:$('#cfgKey').value,
    model:$('#cfgModel').value.trim(),
    temperature:Number($('#cfgTemp').value)
  };
  saveCfg();
  syncAiLabels();
  renderStatus();
  closeSettings();
  toast(modelReady() ? t('settings.aiSet',{model:S.cfg.model}) : t('settings.engineSet'));
}

async function testConnection(){
  const btn=$('#testConn'), out=$('#testResult');
  const cfg={baseUrl:$('#cfgUrl').value.trim(),apiKey:$('#cfgKey').value,model:$('#cfgModel').value.trim(),temperature:0.2};
  if(!cfg.baseUrl || !cfg.model){
    out.textContent=t('settings.needCfg');
    out.className='testResult bad';
    return;
  }
  const prev=Object.assign({},S.cfg);
  S.cfg=cfg;
  btn.disabled=true;
  out.textContent=t('settings.testing');
  out.className='testResult';
  try{
    await chat([{role:'user',content:'Reply with the single word: ready'}],{maxTokens:12,temperature:0});
    out.textContent=t('settings.connected');
    out.className='testResult ok';
  }catch(err){
    out.textContent=describeFetchError(err);
    out.className='testResult bad';
  }finally{
    S.cfg=prev;
    btn.disabled=false;
  }
}

async function fetchModels(){
  const btn=$('#fetchModels'), box=$('#modelChips');
  btn.disabled=true;
  try{
    const res=await fetch(modelsEndpoint(),{headers:authHeaders(S.cfg)});
    if(!res.ok) throw new Error('Request failed ('+res.status+')');
    const data=await res.json();
    const ids=(data && data.data ? data.data : []).map(function(m){ return m && m.id; }).filter(Boolean).slice(0,60);
    if(!ids.length){ toast(t('settings.noModels')); return; }
    box.innerHTML=ids.map(function(id){ return '<button type="button" data-model="'+esc(id)+'">'+esc(id)+'</button>'; }).join('');
    box.hidden=false;
    $$('#modelChips button').forEach(function(b){ b.onclick=function(){ $('#cfgModel').value=b.dataset.model; }; });
  }catch(err){
    toast(describeFetchError(err));
  }finally{
    btn.disabled=false;
  }
}

/* ------------------------------------------------------------ *
 * New game, deployment, wiring
 * ------------------------------------------------------------ */
function newGame(){
  clearTimeout(aiTimer);
  const p=makeSetup(JADE), r=makeSetup(RED);
  G.b=new Array(NCELLS).fill(null);
  for(let i=0;i<NCELLS;i++){
    if(p[i]) G.b[i]=p[i];
    if(r[i]) G.b[i]=r[i];
  }
  G.phase='setup';
  G.turn=JADE;
  G.sel=-1;
  G.swapSel=-1;
  G.moves=[];
  G.thinking=false;
  G.over=false;
  G.winner=null;
  G.lastBattle='';
  G.quiet=0;
  delete $('#battleBox').dataset.note;
  $('#endDialog').hidden=true;
  render();
}

function shuffleSetup(){
  if(G.phase!=='setup') return;
  const s=makeSetup(JADE);
  for(let i=0;i<NCELLS;i++){
    const r=(i/NCOLS)|0;
    if(r<=5) G.b[i]=s[i];
  }
  G.swapSel=-1;
  G.sel=-1;
  render();
  toast(t('deploy.new'));
}

function startBattle(){
  if(G.phase!=='setup') return;
  if(!setupValid(G.b,G.player)){ toast(t('deploy.illegal')); return; }
  G.phase='play';
  G.turn=JADE;
  G.sel=-1;
  G.swapSel=-1;
  render();
  toast(t('deploy.battle'));
}


/**
 * Begin a new game with the chosen side. The deployment phase is still the
 * first playable phase — the overlay only picks which half belongs to the user.
 * @param {string} side 'jade' or 'red'
 * @returns {void}
 */
function startGame(side) {
  G.player = side === 'red' ? RED : JADE;
  const overlay = $('#startOverlay');
  if (overlay) overlay.hidden = true;
  newGame();
}

/** Return to the side picker and reset the board. @returns {void} */
function resetToStart() {
  const overlay = $('#startOverlay');
  if (overlay) overlay.hidden = false;
  newGame();
}

/**
 * Compose and open the contact sheet. The opener is also present in the
 * footer, so this is wired by data attribute rather than by a single id.
 * @returns {void}
 */
function wireContact() {
  const sheet = $('#contactSheet');
  const form = $('#contactForm');
  const status = $('#contactStatus');
  const send = $('#cfSend');
  if (!sheet || !form || !status) return;

  const close = () => { sheet.hidden = true; };
  $$('[data-contact-open]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      status.hidden = true;
      status.textContent = '';
      status.className = 'cStatus';
      sheet.hidden = false;
      const n = $('#cfName');
      if (n) n.focus();
    });
  });
  $$('[data-close-contact]').forEach(function (el) { el.addEventListener('click', close); });

  form.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (send.disabled) return;
    /** Show validation or delivery feedback inside the sheet. */
    function note(msg, ok) {
      status.hidden = false;
      status.textContent = msg;
      status.className = 'cStatus ' + (ok ? 'ok' : 'err');
    }
    const name = $('#cfName').value.trim();
    const email = $('#cfEmail').value.trim();
    const message = $('#cfMessage').value.trim();
    if (!name) { note(t('contact.errName'), false); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { note(t('contact.errEmail'), false); return; }
    if (message.length < 10) { note(t('contact.errMessage'), false); return; }
    send.disabled = true;
    const label = send.querySelector('span');
    const old = label ? label.textContent : '';
    if (label) label.textContent = t('contact.sending');
    try {
      const body = new URLSearchParams({
        name: name, email: email, message: message,
        website: form.querySelector('[name="website"]').value || ''
      });
      const res = await fetch('https://jctansg.alwaysdata.net/contact/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: body
      });
      const data = await res.json().catch(function () { return {}; });
      if (res.ok && data.ok) {
        form.reset();
        note(t('contact.success'), true);
        setTimeout(close, 2200);
      } else note(t('contact.error'), false);
    } catch (e) {
      note(t('contact.error'), false);
    } finally {
      send.disabled = false;
      if (label) label.textContent = old;
    }
  });
}

/** Share the current page, falling back to clipboard copy. @returns {Promise<void>} */
async function sharePage() {
  try {
    if (navigator.share) await navigator.share({ title: document.title, url: location.href });
    else { await navigator.clipboard.writeText(location.href); toast(t('nav.copied')); }
  } catch (e) { /* share sheet dismissed */ }
}

/** Mark the current page in the header language menu. @returns {void} */
function markLang() {
  const cur = location.pathname.split('/').pop() || 'index.html';
  const full = $('#langFull'), code = $('#langCode');
  $$('#langMenu li').forEach(function (li) {
    const on = li.dataset.value === cur;
    li.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on && full && code) {
      full.textContent = li.dataset.full || '';
      code.textContent = li.dataset.code || '';
    }
  });
}

/** Wire the language selector: toggle, navigate, outside click and Escape. @returns {void} */
function wireLang() {
  const btn = $('#langBtn'), menu = $('#langMenu');
  if (!btn || !menu) return;
  markLang();
  btn.addEventListener('click', function (ev) {
    ev.stopPropagation();
    const open = menu.hidden;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  $$('#langMenu li').forEach(function (li) {
    li.addEventListener('click', function () { location.href = li.dataset.value; });
  });
  document.addEventListener('click', function (ev) {
    if (!menu.hidden && !btn.contains(ev.target) && !menu.contains(ev.target)) {
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !menu.hidden) {
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    }
  });
}

/**
 * Attach every listener once, after the static translation pass.
 * @returns {void}
 */
function wire(){
  $('#settingsBtn').onclick=openSettings;
  $('#aiSettingsBtn').onclick=openSettings;
  $('#statusPill').onclick=openSettings;
  $('#connectBtn').onclick=openSettings;
  $('#rulesBtn').onclick=openRules;
  $('#shuffleBtn').onclick=shuffleSetup;
  $('#startBtn').onclick=startBattle;
  $('#newBtn').onclick=resetToStart;
  /* ---- deployment drag and drop ---- */
  const boardEl=$('#board');
  let drag=null, dragEndT=0;

  function cellAt(ev){
    const r=boardEl.getBoundingClientRect();
    const c=Math.floor((ev.clientX-r.left)/r.width*NCOLS);
    const rr=NROWS-1-Math.floor((ev.clientY-r.top)/r.height*NROWS);
    if(c<0||rr<0||c>=NCOLS||rr>=NROWS) return -1;
    return idx(c,rr);
  }
  function dropOk(from,to){
    const a=G.b[from], bb=G.b[to];
    if(!a) return false;
    if(bb){ if(bb.side!==G.player) return false; }
    else if(CAMP.has(to)||halves[to]!==G.player) return false;
    G.b[from]=bb; G.b[to]=a;
    const ok=setupValid(G.b,G.player);
    G.b[from]=a; G.b[to]=bb;
    return ok;
  }
  function showDrop(i){
    if(!drag||!drag.ghost) return;
    if(!drag.mark){
      drag.mark=document.createElement('div');
      drag.mark.className='pt dropMark';
      drag.mark.hidden=true;
      boardEl.appendChild(drag.mark);
    }
    if(i<0||i===drag.from){ drag.mark.hidden=true; return; }
    const o=cellOf(i);
    drag.mark.style.left=((o.c+0.5)/NCOLS*100).toFixed(3)+'%';
    drag.mark.style.top=(((11-o.r)+0.5)/NROWS*100).toFixed(3)+'%';
    drag.mark.classList.toggle('bad',!dropOk(drag.from,i));
    drag.mark.hidden=false;
  }
  function stopDrag(){
    document.removeEventListener('pointermove',onDragMove);
    document.removeEventListener('pointerup',onDragUp);
    document.removeEventListener('pointercancel',onDragCancel);
    if(drag && drag.ghost && drag.ghost.parentNode) drag.ghost.parentNode.removeChild(drag.ghost);
    if(drag && drag.mark && drag.mark.parentNode) drag.mark.parentNode.removeChild(drag.mark);
    if(drag){
      const src=$('#pieces .pc[data-i="'+drag.from+'"]');
      if(src) src.classList.remove('dragging');
    }
    drag=null;
  }
  function onDragMove(ev){
    if(!drag) return;
    if(!drag.moved){
      if(Math.abs(ev.clientX-drag.x)+Math.abs(ev.clientY-drag.y)<7) return;
      drag.moved=true;
      const g=document.createElement('div');
      g.className='pt pc jade ghost';
      g.innerHTML=pieceArt(drag.kind,true);
      boardEl.appendChild(g);
      drag.ghost=g;
      const src=$('#pieces .pc[data-i="'+drag.from+'"]');
      if(src) src.classList.add('dragging');
    }
    if(ev.cancelable) ev.preventDefault();
    const r=boardEl.getBoundingClientRect();
    drag.ghost.style.left=((ev.clientX-r.left)/r.width*100).toFixed(3)+'%';
    drag.ghost.style.top=((ev.clientY-r.top)/r.height*100).toFixed(3)+'%';
    showDrop(cellAt(ev));
  }
  function onDragUp(ev){
    if(!drag) return;
    const d=drag, to=cellAt(ev);
    const moved=d.moved;
    stopDrag();
    if(!moved) return;                 // a simple tap: let the click handler select
    dragEndT=Date.now();               // swallow the click that follows this drop
    if(to>=0 && to!==d.from) setupSwap(d.from,to);
  }
  function onDragCancel(){ stopDrag(); }

  $('#hits').addEventListener('pointerdown',function(ev){
    if(G.phase!=='setup'||G.over||ev.button>0) return;
    const b=ev.target.closest ? ev.target.closest('.hit') : null;
    if(!b) return;
    const i=Number(b.dataset.i), p=G.b[i];
    if(!p||p.side!==G.player) return;
    stopDrag();
    drag={from:i,x:ev.clientX,y:ev.clientY,moved:false,ghost:null,kind:p.kind};
    document.addEventListener('pointermove',onDragMove);
    document.addEventListener('pointerup',onDragUp);
    document.addEventListener('pointercancel',onDragCancel);
  });

  $('#hits').addEventListener('click',function(ev){
    if(Date.now()-dragEndT<400) return;
    const b=ev.target.closest ? ev.target.closest('.hit') : null;
    if(!b) return;
    attempt(Number(b.dataset.i));
  });
  $$('[data-close-settings]').forEach(function(b){ b.onclick=closeSettings; });
  $$('[data-close-rules]').forEach(function(b){ b.onclick=closeRules; });
  $$('[data-close-end]').forEach(function(b){ b.onclick=function(){ $('#endDialog').hidden=true; }; });
  $('#settingsForm').addEventListener('submit',function(ev){ ev.preventDefault(); saveSettings(); });
  $('#toggleKey').onclick=function(){
    const k=$('#cfgKey');
    k.type = k.type==='password' ? 'text' : 'password';
    $('#toggleKey').textContent = k.type==='password' ? t('settings.show') : t('settings.hide');
  };
  $('#cfgTemp').oninput=function(){ $('#cfgTempVal').textContent=Number($('#cfgTemp').value).toFixed(2); };
  $('#cfgUrl').oninput=function(){ $('#cfgResolved').textContent=resolveEndpoint($('#cfgUrl').value)||'—'; };
  $('#testConn').onclick=testConnection;
  $('#fetchModels').onclick=fetchModels;
  $('#endClose').onclick=function(){ $('#endDialog').hidden=true; };
  $('#endNew').onclick=function(){ resetToStart(); };
  const shareBtn=$('#shareBtn');
  if(shareBtn) shareBtn.onclick=sharePage;
  const footShare=$('#footShare');
  if(footShare) footShare.onclick=sharePage;
  document.addEventListener('keydown',function(ev){
    if(ev.key!=='Escape') return;
    if(!$('#settingsSheet').hidden){ closeSettings(); return; }
    if(!$('#rulesSheet').hidden){ closeRules(); return; }
    if(!$('#endDialog').hidden){ $('#endDialog').hidden=true; }
    if(!$('#contactSheet').hidden){ $('#contactSheet').hidden=true; }
  });
  $$('.startBtns [data-side]').forEach(function (b) {
    b.onclick = function () { startGame(b.dataset.side); };
  });
  wireContact();
  wireLang();
}

/* Boot: translate static markup first, then build the dynamic parts. */
applyStaticI18n();
loadCfg();
buildArt();
buildHits();
paintPieceKey();
syncAiLabels();
wire();
resetToStart();


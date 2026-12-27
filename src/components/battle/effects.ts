import { art } from '../../data/townData';
import type { VfxEffect } from '../../types/game';
import type { Camera } from './camera';
import { image } from './sprites';
import { draw, glow, gold, label, oval, white, type Ctx, type Scene } from './art';
import { tr } from '../../i18n/domTranslate';

function burst(c:Ctx,p:number,color:string,count:number) {
  c.save();
  oval(c,0,0,10+64*p,6+35*p,'',color,1+5*(1-p));
  for(let i=0;i<count;i++){
    c.rotate(2.4);
    c.save();
    c.translate(6+Math.sqrt(p)*(25+i%5*14),0);
    c.scale(1-p*.6,.6+i%3*.4);
    draw(c,'M-16 0L0 -3 6 0 0 2Z',i%3?color:white,'');
    c.restore();
  }
  c.restore();
}

/** Where a painted effect sits: its size on the stage, and which height of its cell lands on the ground or on the blow. */
interface Sheet { size: number; at: number; ground?: boolean; from?: [number, number] }
export const SHEETS: Partial<Record<VfxEffect['kind'], Sheet>> = {
  slash: { size: 330, at: 0.6 },
  meteor: { size: 290, at: 0.78, ground: true, from: [130, -190] },
  blessing: { size: 250, at: 0.86, ground: true },
  frenzy: { size: 300, at: 0.48 },
  hit: { size: 230, at: 0.5 },
  thunder: { size: 300, at: 0.92, ground: true },
  ult_knight: { size: 360, at: 0.82, ground: true, from: [0, -120] },
  ult_berserker: { size: 330, at: 0.47 },
  ult_mage: { size: 350, at: 0.83, ground: true },
  ult_shadow: { size: 360, at: 0.5 },
};
const GROUND = 298;
const CELL = 512;
const FRAMES = 4;

/** Plays the four painted moments of an effect, melting each into the next. `from` is where the first one flies in from. */
function play(c: Ctx, kind: VfxEffect['kind'], { size, at, ground, from }: Sheet, y: number, p: number) {
  const img = image(art.fx(kind));
  if (!img) return;
  const time = p * FRAMES;
  const frame = Math.min(FRAMES - 1, Math.floor(time));
  const part = time - frame;
  const last = frame === FRAMES - 1;
  const melt = last ? 0 : Math.max(0, (part - 0.65) / 0.35);
  const cell = (n: number, alpha: number, dx = 0, dy = 0) => {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.drawImage(img, (n % 2) * CELL, Math.floor(n / 2) * CELL, CELL, CELL, dx - size / 2, dy - size * at, size, size);
  };
  if (ground) c.translate(0, GROUND - y);
  const away = frame === 0 && from ? 1 - part : 0;
  cell(frame, last ? 1 - part : 1 - melt, (from?.[0] ?? 0) * away, (from?.[1] ?? 0) * away);
  cell(frame + 1, melt);
  // A second, additive pass makes the peak shine even over a bright sky
  c.globalCompositeOperation = 'lighter';
  cell(frame, last ? 0 : 0.45 * (1 - melt), (from?.[0] ?? 0) * away, (from?.[1] ?? 0) * away);
}

export function effects(c:Ctx,s:Scene,calm:boolean, cam: Camera) {
  for(const fx of s.vfx){
    const p=Math.min(1,Math.max(0,1-fx.life/fx.maxLife));
    const color=fx.color;
    c.save();
    c.translate(fx.x,fx.y);
    c.globalAlpha=calm?.38*(1-p):1-p*p;
    if(calm && fx.kind!=='loot' && fx.kind!=='coin') {
      oval(c,0,0,34,26,'',color);
      c.restore();
      continue;
    }
    const sheet=SHEETS[fx.kind];
    if(sheet) {
      play(c,fx.kind,sheet,fx.y,p);
      c.restore();
      continue;
    }
    switch(fx.kind){
      case 'coin':
        c.translate(0,-p*42);
        oval(c,0,0,2+Math.abs(Math.cos(8*p))*5,8,gold,white);
        break;
      case 'loot':
      case 'levelup': {
        const loot=fx.kind==='loot';
        const beam=c.createLinearGradient(0,-190,0,0);
        beam.addColorStop(0,'transparent');
        beam.addColorStop(1,color);
        c.fillStyle=beam;
        const width=loot?16:62;
        c.fillRect(-width/2,-190,width,190);
        oval(c,0,0,width,6,'',color,3);
        if(loot) draw(c,'M0 -33L10 -20 0 -7 -10 -20Z',color,white);
        else burst(c,p,color,14);
        break;
      }
      case 'death':
        burst(c,p,color,26);
        break;
    }
    if(!calm) glow(c,0,0,36,color,.45);
    c.restore();
  }
  for(const ft of s.floatingTexts){
    const text = tr(ft.text);
    c.globalAlpha=Math.max(0,Math.min(1,ft.life/ft.maxLife*1.4));
    // Half a line of text either side has to stay in view on narrow phones
    const half=text.length*ft.size*.36;
    label(c,text,Math.max(cam.x+half,Math.min(cam.x+cam.w-half,ft.x)),ft.y,ft.color,ft.size);
  }
  c.globalAlpha=1;
}

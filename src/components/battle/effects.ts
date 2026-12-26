import type { Camera } from './camera';
import { draw, glow, gold, label, oval, white, type Ctx, type Scene } from './art';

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
      case 'meteor':
        if(p<.65) {
          c.translate((.65-p)*160,(p-.65)*310);
          draw(c,'M-18 -10L77 -132 16 8Z',color,'');
          glow(c,0,0,49,color);
          oval(c,0,0,18,18,white,color,5);
        } else burst(c,(p-.65)/.35,color,22);
        break;
      case 'slash':
      case 'ult_shadow':
        for(let i=0;i<(fx.kind==='slash'?1:5);i++){
          c.rotate(i?2.4:p-.6);
          draw(c,'M-86 44Q18 20 86 -56Q30 30 -86 44Z',white,color,3);
        }
        burst(c,p,color,7);
        break;
      case 'thunder':
      case 'ult_mage':
        for(let i=0;i<(fx.kind==='thunder'?1:4);i++){
          c.rotate(i?Math.PI/2:0);
          draw(c,'M30 -230L-25 -94 4 -99 -21 -48 0 -50 -5 10 31 -75 9 -70 39 -121 7 -113Z',white,color,4);
        }
        burst(c,p,color,15);
        break;
      case 'blessing':
        draw(c,'M0 -43V-8M-17 -26H17','',color,8);
        oval(c,0,0,25+p*48,12+p*18,'',color,4);
        break;
      case 'ult_knight': {
        const fall=Math.min(1,p/.3);
        if(fall===1) burst(c,(p-.3)/.7,color,22);
        c.translate(0,(fall-1)*190);
        draw(c,'M0 50L-13 24V-92H-40V-106H-7V-142H7V-106H40V-92H13V24Z',white,color,5);
        break;
      }
      case 'ult_berserker':
        c.rotate(p*5);
        draw(c,'M-72 -64L72 64M72 -64L-72 64','',color,12);
        burst(c,p,color,28);
        break;
      case 'death':
        burst(c,p,color,26);
        break;
      case 'frenzy':
        c.rotate(2*p);
        burst(c,p,color,15);
        break;
      case 'hit':
        if(p<.35) oval(c,0,0,30*(1-p),24*(1-p),white);
        c.scale(.8,.8);
        burst(c,p,color,10);
        break;
    }
    if(!calm && fx.kind!=='meteor') glow(c,0,0,36,color,.45);
    c.restore();
  }
  for(const ft of s.floatingTexts){
    c.globalAlpha=Math.max(0,Math.min(1,ft.life/ft.maxLife*1.4));
    // Half a line of text either side has to stay in view on narrow phones
    const half=ft.text.length*ft.size*.36;
    label(c,ft.text,Math.max(cam.x+half,Math.min(cam.x+cam.w-half,ft.x)),ft.y,ft.color,ft.size);
  }
  c.globalAlpha=1;
}

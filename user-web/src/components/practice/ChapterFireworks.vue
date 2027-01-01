<script setup lang="ts">
import type { ChapterSound } from '../../utils/chapterSound';
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';

const props = defineProps<{ count: number; sound?: ChapterSound }>();
const canvas = useTemplateRef<HTMLCanvasElement>('sky');
const visible = ref(true);
let frame = 0;

function finish() {
  visible.value = false;
  props.sound?.stop();
  cancelAnimationFrame(frame);
  window.removeEventListener('keydown', finish);
}
onBeforeUnmount(finish);

onMounted(() => {
  const sky = canvas.value;
  const context = sky?.getContext('2d');
  if (!sky || !context || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
  const ctx = context;
  window.addEventListener('keydown', finish);
  const w = sky.clientWidth, h = sky.clientHeight;
  const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3000000 / (w * h)));
  sky.width = w * scale;
  sky.height = h * scale;
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';

  const rand = Math.random;
  const unit = Math.min(w, h);
  const wide = w > h;
  const gold = ['#ffac42', '#ffe38a', '#fff2ce'];
  const rose = ['#ff578c', '#ff966c', '#ffc9ae'];
  const blue = ['#599aff', '#6cecff', '#c7eaff'];
  const violet = ['#9968ff', '#ff95eb', '#e0cdff'];
  // Cache soft halos so each frame only needs small sprite blits.
  const halos = new Map<string, HTMLCanvasElement>();
  for (const color of [...gold, ...rose, ...blue, ...violet]) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 32;
    const pen = sprite.getContext('2d')!;
    const light = pen.createRadialGradient(16,16,0,16,16,16);
    light.addColorStop(0, color);
    light.addColorStop(.28, color + '69');
    light.addColorStop(1, color + '00');
    pen.fillStyle = light;
    pen.fillRect(0,0,32,32);
    halos.set(color, sprite);
  }
  const stars = Array.from({ length: 130 }, () => ({ x: rand()*w, y: rand()*h, r: rand()*.95, phase: rand()*7 }));

  // Sample a sphere. A second, slower shell gives each bloom a golden core.
  function shell(time: number, x: number, y: number, size: number, palette: string[]) {
    const count = Math.round(size * (wide ? 165 : 134));
    const sparks = Array.from({ length: count }, (_, i) => {
      const angle = i * 2.39996 + rand()*.08;
      const depth = (i+.5) / count * 2 - 1;
      const core = i % 4 === 0;
      const radius = Math.sqrt(1-depth*depth) * unit * size * (core ? .15 : .34) * (.86 + rand()*.18);
      return {
        dx: radius*Math.cos(angle), dy: radius*Math.sin(angle),
        life: .78 + rand()*.77, phase: rand()*7, width: .7 + rand()*1.35,
        color: core ? gold[i%3] : palette[i%3]
      };
    });
    return { time, x: x*w, y: y*h, sparks, tint: palette[0] };
  }
  const shells = [
    shell(.42, wide ? .24 : .19, .28, .96, blue),
    shell(.64, wide ? .76 : .83, .22, 1.1, rose),
    shell(.98, .5, wide ? .13 : .18, .92, gold),
    shell(1.38, .12, .69, .84, violet),
    shell(1.55, .88, .73, .98, blue),
    shell(1.99, .25, .24, 1.16, gold),
    shell(2.15, .76, .32, 1.21, gold),
    shell(2.34, .5, .83, .84, rose)
  ];
  function glow(x: number, y: number, radius: number, color: string, alpha: number) {
    const light = ctx.createRadialGradient(x,y,0,x,y,radius);
    light.addColorStop(0, color);
    light.addColorStop(1, color + '00');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = light;
    ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  void props.sound?.play();
  const start = performance.now();
  function render(now: number) {
    const t = (now-start)/1000;
    if (t >= 4.1) return finish();
    const c = ctx;
    c.clearRect(0,0,w,h);
    c.fillStyle = '#c5e2ff';
    for (const s of stars) {
      c.globalAlpha = .48 + .33*Math.sin(t*3+s.phase);
      c.fillRect(s.x,s.y,s.r*1.6,s.r*1.6);
    }
    for (const b of shells) {
      const age = t-b.time;
      if (age < -.4 || age > 1.56) continue;
      if (age < 0) {
        const u = 1 + age/.4;
        for (let j=0; j<28; j++) {
          const f = u-j*.009;
          if (f<0) break;
          const x = b.x + (w*.5-b.x)*.45*(1-f);
          const y = b.y + (h-b.y)*(1-f)**1.6;
          c.globalAlpha = (1-j/28)**2;
          c.fillStyle = '#ffda80';
          c.fillRect(x+Math.sin(j*24)*j*.17,y,2.3,3);
          if (!j) glow(x,y,12,'#ffb54d',.85);
        }
        continue;
      }
      glow(b.x,b.y,unit*.5,b.tint,.42*Math.exp(-age*3));
      if (age<.18) glow(b.x,b.y,unit*.11,'#fff0cc',1-age/.18);
      // Exponential drag on the initial impulse, followed by a slow gravitational fall.
      const distance = 1-Math.exp(-3.6*age);
      const past = Math.max(0,age-.10);
      const trail = 1-Math.exp(-3.6*past);
      for (const p of b.sparks) {
        if (age>=p.life) continue;
        const x = b.x+p.dx*distance;
        const y = b.y+p.dy*distance+unit*.082*age*age;
        const fade = Math.min(1,(p.life-age)*2.2);
        const twinkle = .5+.5*Math.sin(29*age+p.phase);
        c.strokeStyle = c.fillStyle = p.color;
        c.globalAlpha = fade*(age<.42 ? .8 : .23+.65*twinkle);
        c.lineWidth = p.width*.72;
        c.beginPath();
        c.moveTo(b.x+p.dx*trail,b.y+p.dy*trail+unit*.082*past*past);
        c.lineTo(x,y);
        c.stroke();
        const r = p.width*(.7+twinkle*.6);
        c.fillRect(x-r/2,y-r/2,r,r);
        const halo = r*5;
        c.drawImage(halos.get(p.color)!, x-halo, y-halo, halo*2, halo*2);
        // Falling embers trace each arc behind the brighter head.
        for (let j=1; j<=5; j++) {
          const a = age-.1-j*.044;
          if (a <= 0) break;
          const d = 1-Math.exp(-3.6*a);
          c.globalAlpha = fade*(6-j)*.10;
          c.fillRect(b.x+p.dx*d,b.y+p.dy*d+unit*.082*a*a,1.2,1.2);
        }
        c.globalAlpha = fade;
        if (twinkle>.92 && p.width>1.45) {
          c.fillRect(x-2*r,y-.45,4*r,.9);
          c.fillRect(x-.45,y-2*r,.9,4*r);
        }
      }
    }
    frame = requestAnimationFrame(render);
  }
  frame = requestAnimationFrame(render);
});
</script>

<template>
  <div v-if="visible" class="celebration" aria-hidden="true" @click="finish">
    <canvas ref="sky" />
    <div class="award">
      <svg viewBox="0 0 100 32" width="105" fill="currentColor">
        <path v-for="i in 3" :key="i" :transform="'translate(' + (50+(i-2)*32) + ',' + (i===2?14:21) + ') scale(' + (i===2?1:.6) + ')'"
          d="M0-13 4-4 14-3 7 4 9 14 0 9-9 14-7 4-14-3-4-4Z" />
      </svg>
      <div class="score">100<small>%</small></div>
      <strong>全章答对</strong>
      <span>共 {{ count }} 道计分题，全部正确</span>
    </div>
    <div class="skip">轻点查看练习总结</div>
  </div>
</template>

<style scoped>
.celebration {
  position: fixed; inset: 0; z-index: 100;
  display: grid; place-items: center; text-align: center;
  background: radial-gradient(ellipse at 50% 115%, #3847a4, transparent 58%),
              radial-gradient(ellipse at 30% 20%, #192866, #090e2b 75%);
  color: white;
  animation: curtain 4.1s both;
}
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.award {
  position: relative; display: grid; justify-items: center;
  width: 100%; padding: 4vh 0;
  background: radial-gradient(closest-side, #101639ef, transparent);
  animation: reveal .68s .32s cubic-bezier(.18,.88,.3,1.18) both;
}
svg { color: #ffdb82; filter: drop-shadow(0 0 12px #ffb54370); width: min(25vw, 12vh, 110px); }
.score {
  font: 800 clamp(56px, min(26vw, 16vh), 138px)/1.15 'DM Sans Variable', sans-serif;
  letter-spacing: -.065em;
  background: linear-gradient(175deg,#fff7cb 20%,#ffbd52 53%,#fff2b4 72%,#ffc153);
  background-clip: text; color: transparent; padding-inline: .08em;
  filter: drop-shadow(0 4px 20px #ffc46935);
}
small { font-size: .52em; letter-spacing: -.04em; margin-left: .06em; }
strong { font-size: clamp(23px, 4.2vh, 36px); letter-spacing: .16em; padding-left: .16em; }
.award span { margin-top: 10px; color: #d4deff; font-size: 15px; }
.skip { position: absolute; bottom: max(6%, env(safe-area-inset-bottom)); color: #d4deff; font-size: 13px; }
@keyframes curtain { 0%,100% { opacity: 0; } 6%,87% { opacity: 1; } }
@keyframes reveal { from { opacity: 0; transform: translateY(14px) scale(.7); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .celebration { display: none; } }
</style>

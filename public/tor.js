// Das Stadiontor: App-Symbol und leere Ansicht. open: 0 = zu, 1 = offen
export function tor(open){
  const steps=[...Array(11)].map((_,i)=>{const y=300-i*15,w=196-i*11,c=34+i*11;return `<path d="M${200-w} ${y}h${w*2}l-11 -9h-${w*2-22}z" fill="rgb(${c+22},${c+21},${c+19})"/><path d="M${211-w} ${y-9}h${w*2-22}v-6h-${w*2-22}z" fill="rgb(${c},${c},${c-1})"/>`}).join('');
  const ribs=x=>[...Array(12)].map((_,i)=>`<path d="M${x+i*17+8} 0v300" stroke="#242426" stroke-width="7"/><path d="M${x+i*17+12} 0v300" stroke="#3a3a3d" stroke-width="1"/>`).join('');
  return `<svg class="tor" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="--p:${open}">
  <path d="M0 0h400v300H0z" fill="#2c2c2d"/><path d="M0 0l92 34v108L0 300z" fill="#39393a"/><path d="M400 0l-92 34v108l92 158z" fill="#333334"/><path d="M0 0h400l-92 34H92z" fill="#222223"/>
  <path d="M92 34h216v112H92z" fill="#e6dfcd"/><path d="M92 122l216-14v38H92z" fill="#a9a49a"/><path d="M92 130l216-12M92 138l216-10" stroke="#8b877f" stroke-width="1.500"/><path d="M92 34h216v13L92 62z" fill="#6d6a65"/><path d="M262 50v62" stroke="#6d6a65" stroke-width="3"/>
  ${steps}<path d="M34 240L112 108M366 240L288 108" stroke="#8b8983" stroke-width="3" fill="none"/>
  <g class="leaf l" style="transform:translateX(calc(var(--p)*-190px))"><path d="M-4 0h204v300H-4z" fill="#2f2f32"/>${ribs(-4)}<path d="M199 0v300" stroke="#4b4b4f" stroke-width="2"/><path d="M-4 104h204M-4 208h204" stroke="#202022" stroke-width="5"/><path d="M186 138v36" stroke="#7b7b80" stroke-width="4" stroke-linecap="round"/></g>
  <g class="leaf r" style="transform:translateX(calc(var(--p)*190px))"><path d="M200 0h204v300H200z" fill="#2b2b2e"/>${ribs(200)}<path d="M201 0v300" stroke="#454549" stroke-width="2"/><path d="M200 104h204M200 208h204" stroke="#1d1d1f" stroke-width="5"/><path d="M214 138v36" stroke="#75757a" stroke-width="4" stroke-linecap="round"/></g></svg>`;
}

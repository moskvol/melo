import { argbFromHex, hexFromArgb, themeFromSourceColor, sourceColorFromImage } from '@material/material-color-utilities'
export const presets=[{name:'Melo Purple',color:'#6558b8'},{name:'Ocean Blue',color:'#276d84'},{name:'Mint Green',color:'#437549'},{name:'Peach',color:'#a45f22'},{name:'Rose',color:'#9b466d'},{name:'Red',color:'#b3261e'}] as const
export const modes=[['system','Система'],['light','Светлая'],['dark','Тёмная'],['amoled','AMOLED']] as const
export const validMode=(mode:string)=>modes.some(([v])=>v===mode)?mode:'system'
export const validSeed=(seed:string)=>/^#[0-9a-f]{6}$/i.test(seed)?seed:presets[0].color
export function palette(seed:string,dark:boolean,amoled=false){
 const theme=themeFromSourceColor(argbFromHex(validSeed(seed)))
 const scheme=dark?theme.schemes.dark:theme.schemes.light
 const colors=Object.fromEntries(Object.entries(scheme.toJSON()).map(([k,v])=>[k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),hexFromArgb(v)]))
 const n=theme.palettes.neutral,t=(tone:number)=>hexFromArgb(n.tone(tone))
 return {...colors,'surface':amoled?'#000000':t(dark?6:98),'surface-container-lowest':dark?'#000000':t(100),'surface-container-low':t(dark?10:96),'surface-container':t(dark?12:94),'surface-container-high':t(dark?17:92),'surface-container-highest':t(dark?22:90)}
}
export function applyPalette(seed:string,mode:string){
 const root=document.documentElement,dark=mode==='dark'||mode==='amoled'||(mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)
 root.dataset.theme=validMode(mode);root.dataset.colorMode=dark?'dark':'light';root.style.colorScheme=dark?'dark':'light'
 const effectiveSeed=root.classList.contains('melo-android')&&localStorage.getItem('melo-dynamic-color')==='true'&&root.dataset.dynamicSeed?validSeed(root.dataset.dynamicSeed):seed
 const tokens=palette(effectiveSeed,dark,mode==='amoled')
 for(const [role,value] of Object.entries(tokens))root.style.setProperty('--md-'+role,value)
 root.style.setProperty('--seed',validSeed(effectiveSeed))
 const meta=document.querySelector('meta[name="theme-color"]');meta?.setAttribute('content',tokens.surface)
}
export async function seedFromFile(file:File){
 if(!file.type.startsWith('image/')||file.size>12*1024*1024)throw Error('Выберите изображение до 12 МБ')
 const url=URL.createObjectURL(file)
 try{
 const img=new Image();img.src=url;await img.decode()
 const scale=Math.min(1,256/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Не удалось прочитать изображение');ctx.drawImage(img,0,0,canvas.width,canvas.height)
 const sample=new Image();sample.src=canvas.toDataURL('image/png');await sample.decode();return hexFromArgb(await sourceColorFromImage(sample))
 }finally{URL.revokeObjectURL(url)}
}
export const spring={type:'spring' as const,stiffness:420,damping:32,mass:.8}

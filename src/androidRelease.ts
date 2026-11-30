const base='https://github.com/moskvol/melo/releases/'
export type AndroidRelease={version:string;url:string;size:number}
export function parseAndroidRelease(value:unknown):AndroidRelease|null{
 if(!value||typeof value!=='object')return null
 const r=value as Record<string,unknown>
 if(r.draft!==false||r.prerelease!==false||typeof r.tag_name!=='string'||!/^android-v\d+\.\d+\.\d+$/.test(r.tag_name)||!Array.isArray(r.assets))return null
 const url=base+'download/'+r.tag_name+'/Melo-release.apk'
 const a=r.assets.find((a:unknown)=>a&&typeof a==='object'&&(a as Record<string,unknown>).name==='Melo-release.apk'&&(a as Record<string,unknown>).state==='uploaded'&&(a as Record<string,unknown>).browser_download_url===url)
 if(!a||typeof a.size!=='number'||!Number.isSafeInteger(a.size)||a.size<=0)return null
 return {version:r.tag_name.slice(9),url,size:a.size}
}
export async function fetchAndroidRelease(signal:AbortSignal){
 const r=await fetch('https://api.github.com/repos/moskvol/melo/releases/latest',{signal,headers:{Accept:'application/vnd.github+json'},credentials:'omit'})
 if(r.status===404)return null
 if(!r.ok)throw Error('Release lookup failed')
 return parseAndroidRelease(await r.json())
}

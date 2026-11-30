import {describe,it,expect} from 'vitest'
import {parseAndroidRelease} from './androidRelease'
const tag_name='android-v1.0.0',browser_download_url='https://github.com/moskvol/melo/releases/download/android-v1.0.0/Melo-release.apk'
const release={tag_name,draft:false,prerelease:false,assets:[{name:'Melo-release.apk',state:'uploaded',browser_download_url,size:9000000}]}
describe('Public Android download',()=>{
 it('returns a versioned verified release URL',()=>expect(parseAndroidRelease(release)).toEqual({version:'1.0.0',url:browser_download_url,size:9000000}))
 it('rejects drafts, pre-releases, missing APKs, debug builds and external URLs',()=>{for(const r of [{...release,draft:true},{...release,prerelease:true},{...release,assets:[]},{...release,tag_name:'v1.0.0'},{...release,assets:[{...release.assets[0],name:'Melo-debug.apk'}]},{...release,assets:[{...release.assets[0],browser_download_url:'https://example.com/Melo-release.apk'}]}])expect(parseAndroidRelease(r)).toBeNull()})
})

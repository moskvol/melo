import { describe,it,expect } from 'vitest'
import { palette,presets,validSeed,validMode } from './tokens'
function luminance(hex:string){const c=hex.slice(1).match(/../g)!.map(x=>{const n=parseInt(x,16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]}
function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
describe('Melo semantic color roles',()=>{
 it('validates stored preferences',()=>{expect(validMode('broken')).toBe('system');expect(validMode('amoled')).toBe('amoled');expect(validSeed('invalid')).toBe(presets[0].color)})
 it('uses a true black AMOLED base',()=>expect(palette('#6558b8',true,true).surface).toBe('#000000'))
 it('keeps foreground/background contrast at least 4.5:1 for preset palettes',()=>{for(const p of presets)for(const dark of [false,true]){const colors:Record<string,string>=palette(p.color,dark);for(const [bg,fg] of [['primary','on-primary'],['secondary-container','on-secondary-container'],['tertiary-container','on-tertiary-container'],['primary-container','on-primary-container'],['surface','on-surface'],['error','on-error']])expect(contrast(colors[bg],colors[fg])).toBeGreaterThanOrEqual(4.5)}})
})

import {fileURLToPath} from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
export const tool=path.resolve(fileURLToPath(new URL('../',import.meta.url)))
export const home=path.resolve(tool,'../../artifacts/driving-classroom')
export const production=path.join(home,'production')
// Keep assembled shots and the original voice take immutable.
export const soundFile=file=>path.join(production,'voice-v7',file)
export const vehiclePack='mobile-fittings-b'
export const sources=path.join(home,'sources')
export const reviews=path.join(home,'reviews')
export const out=path.join(tool,'dist')
export function write(file, s) {
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,s)
}

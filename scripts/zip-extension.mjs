// Package the built extension for the Chrome Web Store.
// The archive is named after the version, which must match the manifest.
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdirSync,rmSync,statSync} from 'node:fs'

const {version}=JSON.parse(readFileSync('package.json','utf8'))
const manifest=JSON.parse(readFileSync('dist-extension/manifest.json','utf8'))
if(manifest.version!==version){
  console.error(`package.json is ${version} but the manifest is ${manifest.version}. Set both to the same version.`)
  process.exit(1)
}
mkdirSync('store',{recursive:true})
const out=`store/roadrage-${version}.zip`
rmSync(out,{force:true})
// Zip the contents, not the folder: the manifest has to sit at the root.
execFileSync('zip',['-r','-X','-q',`../${out}`,'.','-x','*.DS_Store'],{cwd:'dist-extension',stdio:'inherit'})
console.log(`${out}  ${(statSync(out).size/1e6).toFixed(1)} MB`)

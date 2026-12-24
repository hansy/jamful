import {readFileSync,writeFileSync} from 'node:fs'
const read = path => readFileSync(path,'utf8')
const result = await Bun.build({entrypoints:['app.js'],minify:true,format:'iife'})
if (!result.success) throw result.logs
const font=readFileSync('node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2').toString('base64')
writeFileSync('studio.html',read('index.html').replace('/* styles */',()=>read('style.css').replace('FONT',font)).replace('/* script */', (await result.outputs[0].text()).replaceAll('$','$$$$')))
const notices = ['three','lucide','@fontsource-variable/nunito'].map(name=>name+'\n'+read('node_modules/'+name+'/LICENSE')).join('\n\n')
writeFileSync('studio.html',read('studio.html')+'\n<!--\n'+notices+'\n-->')

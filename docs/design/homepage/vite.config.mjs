import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const H=import.meta.dirname, R=resolve(H,"../../.."), X=R+"/apps/extension";
const req=createRequire(X+"/package.json");
const load=async(n)=>import(pathToFileURL(req.resolve(n)).href);
const react=(await load("@vitejs/plugin-react").catch(()=>null))?.default;
const tailwind=(await load("@tailwindcss/vite")).default;
// The real popup runs here with the browser and the server faked.
const shim={name:"shim",enforce:"pre",resolveId(id,from){
  if(id==="wxt/browser")return H+"/src/browser.ts";
  if(/\/covers$/.test(id)&&from?.startsWith(X))return H+"/src/covers.ts";
}};
export default {root:H,base:"./",plugins:[shim,react?.(),tailwind()].filter(Boolean),
 resolve:{alias:[
  {find:"@x",replacement:X},{find:/^@jamful\/avatar$/,replacement:R+"/packages/avatar/src/catalog.ts"},
  {find:/^@jamful\/avatar\/(engine|react|collection|retry)$/,replacement:R+"/packages/avatar/src/$1"},
  {find:/^@jamful\/(shared|extension-core|extension-api)$/,replacement:R+"/packages/$1/src/index.ts"},
  ...["react","react-dom","lucide-react"].map(n=>({find:new RegExp(`^${n}(/.*)?$`),replacement:X+`/node_modules/${n}$1`})),
 ]},
 define:{"import.meta.env.WXT_SITE_URL":'"https://jamful.social"'},
 server:{port:8861,strictPort:true,fs:{strict:false}},cacheDir:H+"/.vite",
 build:{outDir:H+"/dist",emptyOutDir:true}};

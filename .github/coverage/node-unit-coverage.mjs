import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {registerHooks,stripTypeScriptTypes} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import instrument from 'istanbul-lib-instrument';
import {scope} from './scope.mjs';
import {save} from './save-unit-coverage.mjs';
const urls=new Set(scope.map(x=>pathToFileURL(resolve(x)).href));
registerHooks({load(url,ctx,next){
 if(!urls.has(url))return next(url,ctx);
 const source=fileURLToPath(url);
 const inst=instrument.createInstrumenter({esModules:true,parserPlugins:['typescript','jsx'],compact:false,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false});
 const code=inst.instrumentSync(readFileSync(source,'utf8'),source);
 return {format:'module',source:stripTypeScriptTypes(code,{mode:'strip'}),shortCircuit:true};
}});
process.on('exit',save);

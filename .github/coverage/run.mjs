import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import cov from 'istanbul-lib-coverage';
import instrument from 'istanbul-lib-instrument';
import {scope} from './scope.mjs';
const root=fileURLToPath(new URL('../..',import.meta.url));
process.chdir(root);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'portal-coverage-'));
const cases=fs.mkdtempSync(path.resolve('.coverage-cases-'));
try {
 const raw=path.join(tmp,'raw');
 fs.mkdirSync(raw);
 const run=args=>{
  const result=spawnSync(process.execPath,args,{cwd:root,env:{...process.env,SUDOKU_COVERAGE_RAW:raw},stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('Instrumented unit tests did not pass: '+(result.status??result.signal));
 };
 const rawCount=()=>fs.readdirSync(raw).length;
 run(['--import',new URL('./node-unit-coverage.mjs',import.meta.url).href,'--test','tests/game.test.ts', fileURLToPath(new URL('./audio.case.mjs', import.meta.url))]);
 if(!rawCount())throw Error('No unit coverage was produced');
 const nUnit=rawCount();
 const n="browser.spec.ts";
 const src=fs.readFileSync(path.join('tests',n),'utf8');
 const target=/^(import\s+\{[^\n}]*\btest\b[^\n}]*\}\s+from\s+)["']@playwright\/test["'];?$/gm;
 if([...src.matchAll(target)].length!==1)throw Error('Unexpected browser test import: '+n);
 fs.writeFileSync(path.join(cases,n),src.replace(target,(_line,prefix)=>prefix+"'../.github/coverage/browser-fixture.mjs';")
   .replace(/^([ \t]*)await page\.reload\(\);[ \t]*$/gm,(line,indent)=>
    indent+"await page.evaluate(async () => { const g = globalThis as any; if (!g.__coverage__) throw new Error('No coverage before reload'); await g.__sudokuCoverageSave(g.__coverage__); });\n"+line),{flag:'wx'});
 const r=spawnSync(process.execPath,[path.resolve('node_modules/@playwright/test/cli.js'),'test','--config=.github/coverage/playwright.config.mjs'],{cwd:root,env:{...process.env,SUDOKU_COVERAGE_RAW:raw,SUDOKU_COVERAGE_CASES:cases,SUDOKU_COVERAGE_OUTPUT:path.join(tmp,'output')},stdio:'inherit'});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error('Browser tests failed: '+(r.status??r.signal));
 if(rawCount()<=nUnit)throw Error('Browser did not return coverage');
 const measured=cov.createCoverageMap({});
 const known=new Set(scope.map(p=>path.resolve(p)));
 for(const n of fs.readdirSync(raw).sort()){
  const data=JSON.parse(fs.readFileSync(path.join(raw,n),'utf8'));
  for(const k of Object.keys(data))if(!known.has(k)||data[k].path!==k)throw Error('Unexpected coverage path: '+k);
  measured.merge(data);
 }
 const totals=cov.createCoverageSummary();
 for(const file of scope){
  const absolute=path.resolve(file);
  const ins=instrument.createInstrumenter({esModules:true,parserPlugins:['typescript','jsx'],compact:false,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false});
  ins.instrumentSync(fs.readFileSync(absolute,'utf8'),absolute);
  const exists=measured.files().includes(absolute);
  const hit=exists?measured.fileCoverageFor(absolute):cov.createFileCoverage(ins.lastFileCoverage());
  if(exists)for(const key of ['statementMap','fnMap','branchMap'])if(JSON.stringify(hit[key])!==JSON.stringify(ins.lastFileCoverage()[key]))throw Error('Unexpected source coordinates: '+file+' '+key);
  const sum=hit.toSummary();totals.merge(sum);
  const lines=hit.getLineCoverage();
  const missing=Object.keys(lines).filter(n=>lines[n]===0).map(Number).sort((a,b)=>a-b);
  const branches=Object.entries(hit.b).filter(([,hits])=>hits.includes(0)).map(([id])=>hit.branchMap[id].line);
  console.log('uncovered lines:',missing.join(',')||'none','; branch groups:',[...new Set(branches)].sort((a,b)=>a-b).join(',')||'none');
  console.log(file,exists?'measured':'unloaded',sum.lines.covered+'/'+sum.lines.total,sum.branches.covered+'/'+sum.branches.total);
 }
 if(process.env.COVERAGE_OUTPUT)fs.writeFileSync(process.env.COVERAGE_OUTPUT,JSON.stringify(measured.toJSON()));
 console.log('TOTAL',totals.lines.covered+'/'+totals.lines.total,totals.branches.covered+'/'+totals.branches.total);
 if(!measured.files().length)throw Error('Browser did not return coverage');
} finally {
 fs.rmSync(cases,{recursive:true,force:true});
 fs.rmSync(tmp,{recursive:true,force:true});
}

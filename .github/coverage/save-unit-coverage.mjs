import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
export function save(){
 const dir=process.env.SUDOKU_COVERAGE_RAW;
 if(dir && globalThis.__coverage__)writeFileSync(join(dir,randomUUID()+'.json'),JSON.stringify(globalThis.__coverage__),{flag:'wx'});
}

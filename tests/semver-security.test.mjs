import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const projects=['','examples/frameworks/vue/','examples/frameworks/svelte/','examples/frameworks/angular/'];
const copies=lock=>Object.entries(lock.packages).filter(([path])=>path.endsWith('/semver'));

test('application and downloadable framework locks retain patched semver major lines',async()=>{
 // GHSA-rfgr-cjwv-66j6 fixes comparator normalization in each supported major.
 const floors={5:[7,3],6:[3,2],7:[8,6]};
 let count=0;
 for(const project of projects){
  const lock=JSON.parse(await readFile(resolve(root,project,'package-lock.json'),'utf8'));
  for(const [path,item] of copies(lock)){
   const name=project+path;
   assert.match(item.version,/^\d+\.\d+\.\d+$/,name);
   const [major,minor,patch]=item.version.split('.').map(Number),floor=floors[major];
   assert(floor,name+': an unreviewed semver major requires compatibility review');
   assert(minor>floor[0]||(minor===floor[0]&&patch>=floor[1]),name+': vulnerable range parser');
   assert.equal(item.resolved,`https://registry.npmjs.org/semver/-/semver-${item.version}.tgz`,name);
   assert.match(item.integrity,/^sha512-[A-Za-z0-9+/]+=*$/,name);
   count++;
  }
 }
 assert(count>0,'The dependency inventory must include the range parser');
});

test('installed build parsers reject adversarial comparator prefixes within a bounded process',async()=>{
 const lock=JSON.parse(await readFile(resolve(root,'package-lock.json'),'utf8'));
 const paths=copies(lock).map(([path])=>resolve(root,path));
 const output=execFileSync(process.execPath,['--input-type=module','-e',`
  import assert from 'node:assert/strict';
  import {createRequire} from 'node:module';
  const load=createRequire(import.meta.url);
  for(const path of process.argv.slice(1)){
   const semver=load(path);
   for(const prefix of ['v','='])assert.equal(semver.validRange(prefix.repeat(128000)+'!'),null);
   assert(semver.satisfies('1.5.0','>=1.2.3 <2.0.0'));
   assert(!semver.satisfies('2.0.0','>=1.2.3 <2.0.0'));
  }
  console.log('BOUNDED_SEMVER_OK '+process.argv.slice(1).length);
 `,...paths],{cwd:root,encoding:'utf8',timeout:5000,maxBuffer:65536});
 assert.equal(output.trim(),'BOUNDED_SEMVER_OK '+paths.length);
});

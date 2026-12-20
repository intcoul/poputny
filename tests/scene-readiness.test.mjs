import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync('src/world.ts','utf8');
const code=source.slice(source.indexOf('  function meshReadyForScene('),source.indexOf('  scene.onAfterRenderObservable.add(() => {\n    if (!preparingScene)'));
const check=new Function(ts.transpileModule(`${code};return meshReadyForScene;`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText)();
function mesh(geometry,textures,effect){return{isReady(full){assert.equal(full,false);return geometry;},subMeshes:[{getMaterial:()=>({getActiveTextures:()=>textures.map(ready=>({isReadyOrNotBlocking:()=>ready}))}),effect:effect===null?null:{isReady:()=>effect}}]};}
assert.equal(check(mesh(false,[true],true)),false);
assert.equal(check(mesh(true,[false],true)),false);
assert.equal(check(mesh(true,[true],false)),false);
assert.equal(check(mesh(true,[true],null)),true);
assert.equal(check(mesh(true,[true],true)),true);
console.log('Scene readiness: blocks missing geometry/textures and pending visible effects; ignores uncompiled offscreen variants; no complete shader checks.');

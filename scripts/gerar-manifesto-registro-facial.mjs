import fs from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const hash=b=>createHash('sha256').update(b).digest('hex');
const ler=f=>fs.readFileSync(new URL(f,root));
const versao=JSON.parse(ler('versao.json')).versao;
const arquivos=['index.html','sw.js','versao.json','bf-estetmapa-1520.js','bf-registro-facial-1520.js',
 'registro-facial/camera.html','registro-facial/camera.css','registro-facial/camera.mjs','registro-facial/pose.mjs','registro-facial/analise.mjs','registro-facial/arquivo.mjs','registro-facial/medicoes.mjs',
 'laboratorio-facial/runtime.mjs','laboratorio-facial/vendor/vision_bundle.mjs','laboratorio-facial/vendor/face_landmarker.task.gz',
 ...['vision_wasm_internal','vision_wasm_nosimd_internal'].flatMap(f=>['.js','.wasm.gz'].map(s=>'laboratorio-facial/vendor/wasm/'+f+s)),
 'sql/bf_registro_facial_os003.sql','sql/bf_registro_facial_adendo_151.sql','sql/bf_registro_facial_medidas_151.sql',
 'supabase/functions/bf-registro-facial/index.ts','supabase/functions/bf-registro-facial/handler.mjs',
 // Pareamento por QR Code, 1.51.6. Entram na conferencia de integridade pela
 // mesma razao dos demais: o celular que le o QR executa este codigo.
 'registro-facial/entrada.html','registro-facial/entrada.mjs','registro-facial/entrada.css',
 'registro-facial/par.mjs','registro-facial/nuvem.json','vendor/qrcode/qrcode.mjs',
 'registro-facial/ensaio.html','registro-facial/ensaio.mjs',
 'sql/bf_registro_facial_pareamento_1511.sql',
 'supabase/functions/bf-registro-facial-par/index.ts','supabase/functions/bf-registro-facial-par/handler.mjs'];
arquivos.push('registro-facial/estabilidade.mjs','registro-facial/plano-ensaio.mjs','registro-facial/interativo-clinico.html','registro-facial/interativo-clinico.mjs','registro-facial/interativo.css','registro-facial/interativo.mjs','sql/bf_registro_facial_protocolo_7_candidato.sql','sql/bf_registro_facial_protocolo_7_validacao.sql');
const sha256=Object.fromEntries(arquivos.map(f=>[f,hash(ler(f))]));
const id=hash(JSON.stringify({versao,sha256}));
const path=new URL('registro-facial/manifesto.json',root);
const obj=JSON.stringify({versao,id,sha256},null,2)+'\n';
if(process.argv.includes('--check')){
 if(ler('registro-facial/manifesto.json').toString()!==obj)throw Error('Manifesto do Registro Facial desatualizado.');
}else fs.writeFileSync(path,obj);
console.log(id);

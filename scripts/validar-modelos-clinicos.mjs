import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
const dir=process.argv[2]||'modelos-clinicos';
const files=fs.readdirSync(dir).filter(f=>f.endsWith('.glb'));
if(files.length<8)throw Error('Pacote de modelos incompleto');
const result={versao:1,arquivos:{}};
for(const name of files){
 const b=fs.readFileSync(path.join(dir,name));
 if(b.length>40*1024*1024||b.length<1000||b.readUInt32LE(0)!==0x46546c67||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length||b.readUInt32LE(16)!==0x4e4f534a)throw Error('GLB inválido: '+name);
 const json=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString('utf8'));
 if(!json.meshes?.length||[...(json.buffers||[]),...(json.images||[])].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('Modelo depende de rede ou não tem malha: '+name);
 const accepted=new Set(['KHR_mesh_quantization','KHR_materials_unlit','KHR_texture_transform','KHR_materials_clearcoat','KHR_materials_specular','KHR_materials_sheen','KHR_materials_transmission','KHR_materials_ior','KHR_materials_emissive_strength','KHR_materials_volume']);
 for(const e of json.extensionsRequired||[])if(!accepted.has(e))throw Error('Extensão não homologada: '+name+' '+e);
 result.arquivos[name]={bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex'),malhas:json.meshes.length,texturas:json.textures?.length||0,nos:json.nodes?.length||0};
 console.log(name,JSON.stringify(result.arquivos[name]),'morphs',JSON.stringify(json.meshes.flatMap(m=>m.extras?.targetNames||[]).filter(x=>/gender/.test(x)).slice(0,10)));
}
fs.writeFileSync(path.join(dir,'manifesto.json'),JSON.stringify(result,null,2)+'\n');

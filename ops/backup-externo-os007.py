#!/usr/bin/env python3
"""Cofre externo. O destino obrigatório é um remoto rclone crypt da empresa.
A entrada é um conjunto consistente de objetos em volume de trabalho protegido
e um dump já produzido, obtidos por credenciais separadas. Não toca na produção.
"""
import argparse, datetime as dt, hashlib, json, os, pathlib as pl, subprocess as sp, tempfile, uuid
from collections import defaultdict

def rclone(*args, data=None, stdout=sp.PIPE):
    x=sp.run(['rclone',*args],input=data,stdout=stdout,stderr=sp.DEVNULL,check=False)
    if x.returncode: raise RuntimeError(f'Operação do cofre {args[0]} falhou ({x.returncode}).')
    return x.stdout

def remote(s):
    name, sep, suffix=s.partition(':')
    if not sep or not name.isidentifier() or any(c in suffix for c in '\r\n'):
        raise ValueError('Informe um remoto rclone dedicado.')
    # Examinar somente o tipo, sem imprimir o arquivo de configuração nem segredos.
    prov=rclone('listremotes','--long').decode().splitlines()
    if not any(x.split()[:2]==[name+':','crypt'] for x in prov):
        raise ValueError('O destino deve ser do tipo crypt.')
    return name+':'+suffix.strip('/')+('/' if suffix.strip('/') else '')

def digest(path):
    with path.open('rb') as v: return hashlib.file_digest(v,'sha256').hexdigest()

def save(src, dump, dest):
    root=src.resolve(strict=True)
    if not root.is_dir() or not dump.is_file() or dump.is_symlink() or dump.stat().st_size==0:
        raise ValueError('Ponto sem arquivos ou dump válido.')
    entries={'banco.dump':dump}
    for v in root.rglob('*'):
        if v.is_symlink(): raise ValueError('O inventário não aceita atalhos.')
        if v.is_file(): entries['storage/'+v.relative_to(root).as_posix()]=v
    if len(entries)<2: raise ValueError('Ponto sem objetos, não registrado.')
    objects=defaultdict(list)
    for k,v in sorted(entries.items()):
        e={'nome':k,'bytes':v.stat().st_size,'sha256':digest(v)}
        objects[e['sha256']].append((e,v))
    existentes=set(rclone('lsf',dest+'sha256','--files-only').decode().splitlines())
    n=0
    for h,vs in objects.items():
        if h in existentes:continue
        v=vs[0][1];rclone('copyto',str(v),dest+'sha256/'+h,'--immutable');n+=1
    momento=dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    tag=momento+'-'+uuid.uuid4().hex[:10]+'.json'
    manifest=[e for grupo in objects.values() for e,_ in grupo]
    rclone('rcat',dest+'pontos/'+tag,data=json.dumps({'versao':1,'ponto':tag,'arquivos':manifest},ensure_ascii=False).encode())
    return {'ponto':tag,'candidatos':len(entries),'novos':n,'bytes_logicos':sum(x['bytes'] for x in manifest)}

def restore(dest, ponto, out, only):
    import re
    if not re.fullmatch(r'\d{8}T\d{6}Z-[a-f0-9]{10}\.json',ponto):
        raise ValueError('Identificador de ponto inválido.')
    m=json.loads(rclone('cat',dest+'pontos/'+ponto))
    if m.get('versao')!=1 or m.get('ponto')!=ponto:raise ValueError('Manifesto inválido.')
    entries=m['arquivos']
    if only: entries=[e for e in entries if e['nome']==only]
    if not entries:raise ValueError('Arquivo não está no ponto.')
    out=out.resolve();out.mkdir(mode=0o700,parents=True,exist_ok=True)
    for e in entries:
        h=e['sha256']; name=pl.PurePosixPath(e['nome'])
        if name.is_absolute() or '..' in name.parts or not re.fullmatch(r'[0-9a-f]{64}',h):
            raise ValueError('Caminho ou hash inválido.')
        file=out.joinpath(*name.parts);file.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        if out not in file.parent.resolve().parents and file.parent.resolve()!=out:
            raise ValueError('O diretório de saída saiu da área de restauração.')
        # O destino é novo, sem sobrescrever o ambiente existente. Publicar o
        # restaurado somente após comparar tamanho e SHA-256 dos bytes claros.
        fd,tmp=tempfile.mkstemp(dir=file.parent,prefix='.parcial-')
        try:
            with os.fdopen(fd,'wb') as g:rclone('cat',dest+'sha256/'+h,stdout=g)
            if pl.Path(tmp).stat().st_size!=e['bytes'] or digest(pl.Path(tmp))!=h:
                raise RuntimeError('Hash ou tamanho do restaurado divergiu.')
            os.link(tmp,file)
        finally:pl.Path(tmp).unlink(missing_ok=True)
    return {'restaurados':len(entries)}

def main():
    p=argparse.ArgumentParser();p.add_argument('--destino',required=True)
    sub=p.add_subparsers(required=True,dest='acao')
    c=sub.add_parser('copiar');c.add_argument('--origem',type=pl.Path,required=True);c.add_argument('--dump',type=pl.Path,required=True)
    c=sub.add_parser('restaurar');c.add_argument('--ponto',required=True);c.add_argument('--saida',type=pl.Path,required=True);c.add_argument('--arquivo')
    a=p.parse_args(); d=remote(a.destino)
    if a.acao=='copiar':
        # O remoto inicial pode não ter prefixo sha256; cria somente estrutura.
        rclone('mkdir',d+'sha256');print(json.dumps(save(a.origem,a.dump,d)))
    else:print(json.dumps(restore(d,a.ponto,a.saida,a.arquivo)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,ValueError,OSError) as e:
        import sys
        print(str(e) if isinstance(e,(RuntimeError,ValueError)) else 'Falha local no conjunto de backup.', file=sys.stderr)
        raise SystemExit(1)

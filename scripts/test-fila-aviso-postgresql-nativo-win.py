#!/usr/bin/env python3
"""Concorrência de duas conexões libpq contra um PG descartável."""
import ctypes as C
from datetime import datetime, timezone
from pathlib import Path
import os, secrets, socket, subprocess, tempfile

base=Path(__file__).resolve().parent
mig=base.parent/'sql'/'bs_os010_fila_aviso_privada.sql'
binpath=Path(os.environ['BF_OS010_PG_BIN']).resolve()
holder=os.add_dll_directory(str(binpath))
pq=C.CDLL(str(binpath/'libpq.dll'))
for name,rest,args in [
 ('PQconnectdb',C.c_void_p,[C.c_char_p]),('PQstatus',C.c_int,[C.c_void_p]),
 ('PQerrorMessage',C.c_char_p,[C.c_void_p]),('PQfinish',None,[C.c_void_p]),
 ('PQexec',C.c_void_p,[C.c_void_p,C.c_char_p]),('PQresultStatus',C.c_int,[C.c_void_p]),
 ('PQntuples',C.c_int,[C.c_void_p]),('PQgetvalue',C.c_char_p,[C.c_void_p,C.c_int,C.c_int]),
 ('PQclear',None,[C.c_void_p]),
]:
 f=getattr(pq,name);f.restype=rest;f.argtypes=args
ENV={k:v for k,v in os.environ.items() if not k.startswith('PG')}
ENV['LC_ALL']='C'
popenflags=getattr(subprocess,'CREATE_NO_WINDOW',0)
U='bfqa_native_'+secrets.token_hex(4)
tmpsecret=secrets.token_urlsafe(32)
A='11111111-1111-4111-8111-111111111111'
Q='bf_os010_aviso_privado'
SUB='sub_ensaio_nativo'
def run(name,*args):
 io={'stdout':subprocess.DEVNULL,'stderr':subprocess.DEVNULL} if name=='pg_ctl' and args[-1]=='start' else {'capture_output':True}
 proc=subprocess.run([str(binpath/(name+'.exe')),*map(str,args)],env=ENV,timeout=25,
            text=True,errors='replace',creationflags=popenflags,stdin=subprocess.DEVNULL,**io)
 if proc.returncode: raise RuntimeError(f'{name}: '+(proc.stderr or proc.stdout or 'falha').strip())
 return proc.stdout
class Conn:
 def __init__(self,port):
  s=f'host=127.0.0.1 port={port} dbname=postgres user={U} password={tmpsecret} connect_timeout=4 sslmode=disable'
  self.c=pq.PQconnectdb(s.encode())
  if pq.PQstatus(self.c)!=0:
   e=pq.PQerrorMessage(self.c).decode(errors='replace');self.close();raise RuntimeError(e)
 def run(self,sql):
  r=pq.PQexec(self.c,sql.encode())
  try:
   if not r or pq.PQresultStatus(r) not in (1,2):
    raise RuntimeError(pq.PQerrorMessage(self.c).decode(errors='replace'))
   return [pq.PQgetvalue(r,i,0).decode(errors='replace') for i in range(pq.PQntuples(r))]
  finally:
   if r:pq.PQclear(r)
 def close(self): pq.PQfinish(self.c)
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
with tempfile.TemporaryDirectory(prefix='bf-os010-win-run-') as d:
 root=Path(d);data=root/'db'; log=root/'server.log';pw=root/'pwfile'
 pw.write_text(tmpsecret+'\n',encoding='ascii')
 conns=[]; started=False
 try:
  run('initdb','-D',data,'--auth=scram-sha-256','--no-locale','-E','UTF8','-U',U,'--pwfile',pw)
  pw.unlink()
  run('pg_ctl','-D',data,'-l',log,'-w','-t','15','-o',f'-h 127.0.0.1 -p {port}','start')
  started=True
  db=Conn(port);conns.append(db)
  assert db.run('show listen_addresses')==['127.0.0.1']
  assert Path(db.run('show data_directory')[0]).resolve()==data.resolve()
  db.run(f"""
   CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
   CREATE TABLE public.clinicas(id uuid PRIMARY KEY,ativa boolean NOT NULL,plano text NOT NULL,valido_ate date);
   CREATE TABLE public.bs_assinaturas(clinica_id uuid PRIMARY KEY,asaas_assinatura text,status text,cancelado_em timestamptz);
   INSERT INTO clinicas VALUES('{A}',true,'agenda','2035-01-15');
   INSERT INTO bs_assinaturas VALUES('{A}','{SUB}','PAGA',NULL);
  """)
  db.run(mig.read_text(encoding='utf-8-sig'))
  db.run('SET ROLE service_role')
  for i,inicio in ((1,60),(2,30)):
   row=db.run(f"""SELECT {Q}.enfileirar('{A}','{SUB}','pay_qa_nativa_00{i}','canal-qa',repeat('1',64),
             clock_timestamp()-interval '{inicio} seconds',clock_timestamp()+interval '10 minutes')""")
   assert len(row)==1 and row[0]
  db.run('RESET ROLE')
  a=Conn(port);conns.append(a)
  b=Conn(port);conns.append(b)
  a_pid=a.run('select pg_backend_pid()')[0];b_pid=b.run('select pg_backend_pid()')[0]
  assert a_pid!=b_pid
  a.run('BEGIN; SET LOCAL ROLE service_role')
  assert a.run(f"SELECT {Q}.reivindicar(60)->>'cobranca'")==['pay_qa_nativa_001']
  b.run('SET statement_timeout=2000; SET ROLE service_role')
  assert b.run(f"SELECT {Q}.reivindicar(60)->>'cobranca'")==['pay_qa_nativa_002']
  a.run('ROLLBACK')
  assert b.run(f"SELECT {Q}.reivindicar(60)->>'cobranca'")==['pay_qa_nativa_001']
  assert db.run(f"SELECT count(*) FROM {Q}.evento WHERE tipo='reclamado'")==['2']
  assert db.run(f"SELECT valido_ate::text FROM clinicas WHERE id='{A}'")==['2035-01-15']
  print(datetime.now(timezone.utc).isoformat(),'PASS PostgreSQL',db.run('show server_version')[0],
        ': A lock; B outra linha; rollback devolve a primeira; duas trilhas; vigencia intacta.')
 except Exception:
  if log.exists():
   for line in log.read_text(errors='replace').splitlines()[-7:]:print(line)
  raise
 finally:
  for c in reversed(conns):c.close()
  if started or (data/'postmaster.pid').exists():
   run('pg_ctl','-D',data,'-m','immediate','-w','-t','12','stop')
  if pw.exists():pw.unlink()
print('Cluster local encerrado e diretório do cluster removido.')

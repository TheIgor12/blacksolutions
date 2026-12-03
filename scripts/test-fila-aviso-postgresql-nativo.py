#!/usr/bin/env python3
"""Concorrência nativa OS010 #54. Somente cluster descartável local Linux."""
from datetime import datetime, timezone
from pathlib import Path
import os
import shutil
import subprocess
import tempfile
import time

BASE = Path(__file__).resolve().parent.parent
MIGRACAO = BASE / "sql" / "bs_os010_fila_aviso_privada.sql"
Q = "bf_os010_aviso_privado"
ENV = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
ENV["LC_ALL"] = "C"
BIN = ENV.get("BF_OS010_PG_BIN")
USER = "qa_os010_local"
PORT = "54541"
A = "11111111-1111-4111-8111-111111111111"
SUB = "sub_ensaio_nativo"

def binario(nome):
    path = (str(Path(BIN) / nome) if BIN else shutil.which(nome))
    if not path or not os.access(path, os.X_OK):
        raise SystemExit(f"Falta binário local {nome}; indique BF_OS010_PG_BIN.")
    return path

def run(args, **opts):
    return subprocess.run(args, check=True, env=ENV, timeout=20, text=True,
                          capture_output=True, **opts).stdout.strip()

def main():
    if os.name != "posix" or os.geteuid() == 0:
        raise SystemExit("Rode como usuário sem privilégios em um Unix de QA.")
    initdb, pg_ctl, psql = (binario(n) for n in ("initdb", "pg_ctl", "psql"))
    with tempfile.TemporaryDirectory(prefix="bf-os010-native-", dir="/tmp") as d:
        root = Path(d)
        data, sock, log = root / "cluster", root / "sock", root / "postgres.log"
        sock.mkdir(mode=0o700)
        run([initdb, "-D", str(data), "--auth=trust", "--no-locale", "-E", "UTF8", "-U", USER])
        try:
            run([pg_ctl, "-D", str(data), "-l", str(log), "-w", "-t", "12", "-o",
                 f"-p {PORT} -c listen_addresses='' -c unix_socket_directories={sock} -c unix_socket_permissions=0700",
                 "start"])
            base = [psql,"-XqAt","-v","ON_ERROR_STOP=1","-h",str(sock),"-p",PORT,"-U",USER,"-d","postgres"]
            sql = lambda s: run(base + ["-c", s])
            sql(f"""
              CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
              CREATE TABLE public.clinicas(id uuid PRIMARY KEY,ativa boolean NOT NULL,plano text NOT NULL,valido_ate date);
              CREATE TABLE public.bs_assinaturas(clinica_id uuid PRIMARY KEY,asaas_assinatura text,status text,cancelado_em timestamptz);
              INSERT INTO clinicas VALUES('{A}',true,'agenda','2035-01-15');
              INSERT INTO bs_assinaturas VALUES('{A}','{SUB}','PAGA',NULL);
            """)
            run(base + ["-f", str(MIGRACAO)])
            for i, inicio in ((1,60),(2,30)):
                enfileirado=sql(f"""SET ROLE service_role; SELECT {Q}.enfileirar(
                    '{A}','{SUB}','pay_qa_nativa_00{i}','canal-qa',repeat('1',64),
                    clock_timestamp()-interval '{inicio} seconds',clock_timestamp()+interval '10 minutes')""")
                assert enfileirado, "Fixture não enfileirada"
            sa = subprocess.Popen(base, env={**ENV,"PGAPPNAME":"os010-lock-a"}, text=True,
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            try:
                sa.stdin.write(f"""BEGIN; SET LOCAL ROLE service_role;
                   SELECT {Q}.reivindicar(60)->>'cobranca' AS claim_a;
                """)
                sa.stdin.flush()
                ate=time.monotonic()+10
                while time.monotonic()<ate:
                    holding=sql("""SELECT EXISTS(SELECT 1 FROM pg_stat_activity
                        WHERE application_name='os010-lock-a' AND state='idle in transaction'
                          AND query LIKE '%reivindicar%claim_a%')""")
                    if holding=="t":
                        break
                    if sa.poll() is not None:
                        raise RuntimeError("Sessão A encerrou sem segurar a transação.")
                    time.sleep(0.04)
                else:
                    raise TimeoutError("Sessão A não sinalizou transação aberta em 10 s.")

                # A segue aberta; B precisa ignorar a linha travada e reclamar a segunda.
                b=sql(f"""SET statement_timeout=2000; SET ROLE service_role;
                        SELECT {Q}.reivindicar(60)->>'cobranca'""")
                assert b=="pay_qa_nativa_002",("B não avançou para a segunda cobrança",b)
                out,err=sa.communicate("ROLLBACK;\n\\q\n",timeout=5)
                assert sa.returncode==0,(out,err)
                assert "pay_qa_nativa_001" in out.splitlines(),out
                c=sql(f"SET ROLE service_role; SELECT {Q}.reivindicar(60)->>'cobranca'")
                assert c=="pay_qa_nativa_001",("Rollback não devolveu a primeira",c)
                total=sql(f"SELECT count(*) FROM {Q}.evento WHERE tipo='reclamado'")
                assert total=="2",("Trilha duplicada ou vazou transação revertida",total)
                assert sql(f"SELECT valido_ate::text FROM clinicas WHERE id='{A}'")=="2035-01-15"
                print(datetime.now(timezone.utc).isoformat(),
                      "OS010 PostgreSQL nativo: A reteve a linha, B ignorou o lock, rollback devolveu a primeira; sem duplicação.")
            finally:
                if sa.poll() is None:
                    sa.kill()
                    sa.communicate(timeout=5)
        except subprocess.CalledProcessError as e:
            raise RuntimeError((e.stderr or e.stdout or str(e)).strip()) from e
        finally:
            if (data / "postmaster.pid").exists():
                run([pg_ctl,"-D",str(data),"-m","immediate","-w","-t","12","stop"])

if __name__=="__main__":
    main()

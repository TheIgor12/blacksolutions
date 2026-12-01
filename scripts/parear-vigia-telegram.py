"""Pareia o bot dedicado com o chat privado do responsável, sem salvar o token."""
import getpass
import json
import re
import secrets
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

def main():
    if not sys.stdin.isatty():
        print("Abra o script em um terminal interativo para ocultar o token.")
        return 1
    token = getpass.getpass("Token do bot dedicado (não será exibido): ").strip()
    if not re.fullmatch(r"\d{5,15}:[A-Za-z0-9_-]{20,80}", token):
        print("O formato do token é inválido.")
        return 1

    def call(method, body=None):
        req = Request("https://api.telegram.org/bot" + token + "/" + method,
                      data=json.dumps(body).encode() if body is not None else None,
                      headers={"Content-Type": "application/json"})
        with urlopen(req, timeout=10) as r:
            response = json.load(r)
        if not response.get("ok"):
            raise ValueError("API não confirmou a operação")
        return response["result"]

    try:
        username = call("getMe").get("username") or ""
        if not re.fullmatch(r"[A-Za-z0-9_]{5,64}", username):
            return 1
        if call("getWebhookInfo").get("url"):
            print("Esse bot já está ligado a outro serviço. Use um bot dedicado novo.")
            return 1
        nonce = secrets.token_hex(16)
        print(f"No Telegram, abra https://t.me/{username}?start={nonce} e toque em Iniciar.")
        input("Depois de enviar o comando no Telegram, pressione Enter aqui: ")
        # Não altera webhook nem confirma/apaga atualizações de outro consumidor.
        updates = call("getUpdates", {"limit": 100, "timeout": 0})
        matches = {str(message["chat"]["id"]) for item in updates
                   if (message := item.get("message")) and message.get("chat", {}).get("type") == "private"
                   and message.get("from", {}).get("is_bot") is False
                   and message.get("text") == "/start " + nonce
                   and isinstance(message["chat"].get("id"), int)}
        if len(matches) != 1:
            print("Não houve uma correspondência privada única. Nenhuma associação foi gravada.")
            return 1
        print("BF_VIGIA_TELEGRAM_CHAT_ID=" + matches.pop())
        print("Cadastre o ID e o token diretamente nos segredos da Edge Function no Supabase.")
        return 0
    except HTTPError as err:
        print("Telegram não confirmou o pareamento (HTTP", err.code, ").")
    except (URLError, ValueError, OSError, KeyError):
        print("Não foi possível validar o pareamento. Nenhum segredo foi gravado.")
    return 1

if __name__ == "__main__":
    raise SystemExit(main())

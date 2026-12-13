#!/usr/bin/env python3
"""Helper to run remote SSH commands without embedding secrets in the repo docs."""
from __future__ import annotations

import argparse
import os
import posixpath
import sys
import time
from pathlib import Path

import paramiko


def connect() -> paramiko.SSHClient:
    host = os.environ.get("PHONEFARM_SSH_HOST", "192.168.1.200")
    user = os.environ.get("PHONEFARM_SSH_USER", "zidane")
    password = os.environ.get("PHONEFARM_SSH_PASS") or os.environ.get("SSH_PASS")
    if not password:
        raise SystemExit("Set PHONEFARM_SSH_PASS or SSH_PASS")
    client = paramiko.SSHClient()
    # Lab helper only: prefer known_hosts in real ops; AutoAdd is intentional for local automation.
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        host,
        username=user,
        password=password,
        timeout=20,
        allow_agent=False,
        look_for_keys=False,
    )
    transport = client.get_transport()
    if transport:
        transport.set_keepalive(15)
    return client


def sudo_bash(client: paramiko.SSHClient, script: str, timeout: int = 120) -> int:
    password = os.environ.get("PHONEFARM_SSH_PASS") or os.environ.get("SSH_PASS")
    cmd = f"sudo -S -p '' bash -lc {repr(script)}"
    stdin, stdout, stderr = client.exec_command(cmd, get_pty=True, timeout=timeout)
    stdin.write(password + "\n")
    stdin.flush()
    out = stdout.read().decode("utf-8", "replace")
    for line in out.splitlines():
        if password and password in line:
            continue
        print(line)
    return stdout.channel.recv_exit_status()


def upload_tree(local: Path, remote: str) -> None:
    client = connect()
    sftp = client.open_sftp()

    def mkdir_p(path: str) -> None:
        parts = path.strip("/").split("/")
        cur = ""
        for part in parts:
            cur += "/" + part
            try:
                sftp.stat(cur)
            except FileNotFoundError:
                sftp.mkdir(cur)

    mkdir_p(remote)
    skip = {".git", "node_modules", ".venv", "__pycache__", "dist"}
    count = 0
    for dirpath, dirnames, filenames in os.walk(local):
        dirnames[:] = [d for d in dirnames if d not in skip]
        rel = os.path.relpath(dirpath, local)
        remote_dir = remote if rel == "." else posixpath.join(remote, rel.replace("\\", "/"))
        mkdir_p(remote_dir)
        for name in filenames:
            local_path = Path(dirpath) / name
            remote_path = posixpath.join(remote_dir, name)
            sftp.put(str(local_path), remote_path)
            count += 1
    sftp.close()
    client.exec_command(f"find {remote}/scripts -name '*.sh' -exec chmod +x {{}} + 2>/dev/null || true")
    print(f"uploaded {count} files to {remote}")
    client.close()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["cmd", "sudo", "upload", "tail"])
    parser.add_argument("arg", nargs="?", default="")
    parser.add_argument("--timeout", type=int, default=120)
    args = parser.parse_args()

    if args.action == "upload":
        local = Path(args.arg or r"C:\Users\Administrator\phone-farm-factory")
        remote = os.environ.get("PHONEFARM_REMOTE_ROOT", "/home/zidane/phone-farm-factory")
        upload_tree(local, remote)
        return

    client = connect()
    try:
        if args.action == "cmd":
            stdin, stdout, stderr = client.exec_command(args.arg, timeout=args.timeout)
            sys.stdout.write(stdout.read().decode("utf-8", "replace"))
            err = stderr.read().decode("utf-8", "replace")
            if err:
                sys.stderr.write(err)
            raise SystemExit(stdout.channel.recv_exit_status())
        if args.action == "sudo":
            code = sudo_bash(client, args.arg, timeout=args.timeout)
            raise SystemExit(code)
        if args.action == "tail":
            path = args.arg
            deadline = time.time() + args.timeout
            while time.time() < deadline:
                stdin, stdout, stderr = client.exec_command(
                    f"tail -n 40 {path}; echo ---; ps -p $(cat /tmp/cf-build.pid 2>/dev/null) -o pid,etime,cmd 2>/dev/null || echo DONE_OR_MISSING; grep -E 'CF_BUILD_EXIT|Host validation|Host system install' {path} || true"
                )
                print(stdout.read().decode("utf-8", "replace"))
                print("========")
                text = open(os.devnull, "w")
                check = client.exec_command(f"grep -E 'CF_BUILD_EXIT=' {path} || true")
                out = check[1].read().decode()
                if "CF_BUILD_EXIT=" in out:
                    print(out)
                    break
                time.sleep(20)
    finally:
        client.close()


if __name__ == "__main__":
    main()

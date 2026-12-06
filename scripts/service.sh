#!/usr/bin/env bash
# Kontrol service HapWed (single entry point).
# Pakai: ./scripts/service.sh {start|stop|restart|status|logs|dev}
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1

RUNTIME_DIR="$ROOT/.run"
PID_FILE="$RUNTIME_DIR/app.pid"
LOG_FILE="$RUNTIME_DIR/app.log"
PORT="${PORT:-$(grep -E '^PORT=' .env 2>/dev/null | cut -d= -f2 | tr -d '[:space:]')}"
PORT="${PORT:-8080}"

mkdir -p "$RUNTIME_DIR"

# --- Resolusi Node yang benar -------------------------------------------------
# Native module (better-sqlite3, sharp) dibuild untuk ABI Node sesuai .nvmrc.
# Node versi salah => "Segmentation fault". Jadi kita petakan .nvmrc -> nvm.
DESIRED_MAJOR="$(tr -dc '0-9.' < .nvmrc 2>/dev/null | cut -d. -f1)"
DESIRED_MAJOR="${DESIRED_MAJOR:-22}"

resolve_node() {
    local candidate
    # 1) versi nvm yang mayor-nya cocok dengan .nvmrc (ambil tertinggi)
    if [ -d "$HOME/.nvm/versions/node" ]; then
        candidate="$(ls -d "$HOME"/.nvm/versions/node/v"$DESIRED_MAJOR".* 2>/dev/null \
            | sort -V | tail -1)/bin"
        if [ -x "$candidate/node" ]; then
            echo "$candidate"
            return 0
        fi
    fi
    # 2) node aktif jika mayor-nya sudah cocok
    candidate="$(dirname "$(command -v node 2>/dev/null)")"
    if [ -x "$candidate/node" ] && [ "$("$candidate/node" -p 'process.versions.node.split(".")[0]')" = "$DESIRED_MAJOR" ]; then
        echo "$candidate"
        return 0
    fi
    return 1
}

NODE_BIN_DIR="$(resolve_node)" || {
    echo "ERROR: Node $DESIRED_MAJOR.x (sesuai .nvmrc) tidak ditemukan." >&2
    echo "Jalankan: nvm install $DESIRED_MAJOR && nvm use $DESIRED_MAJOR" >&2
    echo "Node aktif sekarang: $(node -v 2>/dev/null || echo 'tidak ada')" >&2
    exit 1
}
export PATH="$NODE_BIN_DIR:$PATH"
NODE="$(command -v node)"

pid_from_file() {
    [ -f "$PID_FILE" ] || return 1
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null)"
    [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null && echo "$pid"
}

# Fallback: proses apa pun yang mendengarkan di PORT (mis. dijalankan manual / sesi lama).
pid_from_port() {
    lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null | head -1
}

current_pid() {
    pid_from_file || pid_from_port
}

health() {
    curl -fsS --max-time 3 "http://localhost:$PORT/api/health" 2>/dev/null
}

is_healthy() {
    health | grep -q '"status":"ok"'
}

cmd_status() {
    local pid
    pid="$(current_pid)"
    if [ -z "$pid" ]; then
        echo "Status : MATI (tidak ada proses di port $PORT)"
        return 1
    fi
    echo "Status : JALAN"
    echo "PID    : $pid"
    echo "Port   : $PORT"
    echo "Uptime : $(ps -o etime= -p "$pid" | tr -d ' ')"
    echo "Node   : $(lsof -p "$pid" 2>/dev/null | awk '/txt.*\/bin\/node$/ {print $NF; exit}' | sed 's|.*/node/\(v[0-9.]*\)/bin/node|\1|')"
    local body
    if body="$(health)"; then
        echo "Health : $body"
    else
        echo "Health : TIDAK MERESPONS (proses hidup tapi HTTP gagal)"
        return 1
    fi
}

cmd_start() {
    local pid
    pid="$(current_pid)"
    if [ -n "$pid" ]; then
        echo "Service sudah jalan (PID $pid, port $PORT). Tidak perlu start ulang."
        cmd_status
        return 0
    fi

    echo "Menyalakan service (node server/index.js) dengan $("$NODE" -v)..."
    nohup "$NODE" server/index.js >>"$LOG_FILE" 2>&1 &
    local new_pid=$!
    echo "$new_pid" >"$PID_FILE"

    for _ in $(seq 1 30); do
        if is_healthy; then
            echo "OK — service jalan (PID $new_pid)."
            echo "URL    : http://localhost:$PORT"
            echo "Log    : $LOG_FILE"
            return 0
        fi
        kill -0 "$new_pid" 2>/dev/null || break
        sleep 0.5
    done

    echo "GAGAL — service tidak sehat. 20 baris log terakhir:"
    tail -n 20 "$LOG_FILE"
    return 1
}

cmd_stop() {
    local pid
    pid="$(current_pid)"
    if [ -z "$pid" ]; then
        echo "Service sudah mati (tidak ada proses di port $PORT)."
        rm -f "$PID_FILE"
        return 0
    fi

    echo "Mematikan service (PID $pid)..."
    kill "$pid" 2>/dev/null

    for _ in $(seq 1 20); do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.5
    done

    if kill -0 "$pid" 2>/dev/null; then
        echo "Tidak berhenti halus — kirim SIGKILL."
        kill -9 "$pid" 2>/dev/null
        sleep 1
    fi

    rm -f "$PID_FILE"
    if [ -n "$(pid_from_port)" ]; then
        echo "PERINGATAN: port $PORT masih dipakai. Cek: lsof -nP -iTCP:$PORT -sTCP:LISTEN"
        return 1
    fi
    echo "OK — service berhenti, port $PORT bebas."
}

cmd_restart() {
    cmd_stop || return 1
    cmd_start
}

cmd_logs() {
    [ -f "$LOG_FILE" ] || { echo "Belum ada log di $LOG_FILE"; return 0; }
    tail -n 50 -f "$LOG_FILE"
}

# Mode pengembangan: API (auto-reload) + bundler esbuild untuk js/ -> dist/.
cmd_dev() {
    exec npm run dev
}

case "${1:-}" in
    start)   cmd_start ;;
    stop)    cmd_stop ;;
    restart) cmd_restart ;;
    status)  cmd_status ;;
    logs)    cmd_logs ;;
    dev)     cmd_dev ;;
    *)
        echo "Pakai: $0 {start|stop|restart|status|logs|dev}"
        echo "  start   : jalankan API di background (log: .run/app.log)"
        echo "  stop    : hentikan service"
        echo "  restart : stop lalu start"
        echo "  status  : cek proses + /api/health"
        echo "  logs    : ikuti log (tail -f)"
        echo "  dev     : npm run dev (API watch + esbuild watch, foreground)"
        exit 2
        ;;
esac

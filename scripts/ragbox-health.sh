#!/bin/bash

# RAGBox Health Check Script
# Monitors all embedding services and workers

echo "╔═══════════════════════════════════════════════════════════╗"
echo "║           RAGBox System Health Check                     ║"
echo "╚═══════════════════════════════════════════════════════════╝"
echo ""

echo "=== CPU Server Services ==="
systemctl is-active embedding-service > /dev/null 2>&1 && echo "✅ CPU Embedding Service: Running" || echo "❌ CPU Embedding Service: Down"
systemctl is-active ragbox-worker-cpu > /dev/null 2>&1 && echo "✅ CPU Worker: Running" || echo "❌ CPU Worker: Down"

# Schalter GPU_ENABLED (Karte t_16ad561c, Default false): ohne GPU gibt es
# keinen GPU-Worker und keinen Controller. Die beiden "Down"-Zeilen waren
# Dauerrauschen im Report, obwohl der Zustand korrekt ist. Der Wert kommt aus
# der Umgebung oder aus der Runtime-Env der App (systemd-Unit liest sie nicht).
GPU_ENABLED_RAW="${GPU_ENABLED:-}"
if [ -z "$GPU_ENABLED_RAW" ] && [ -f /var/www/awrag.io/.env.production.local ]; then
    GPU_ENABLED_RAW=$(grep -E '^[[:space:]]*GPU_ENABLED[[:space:]]*=' /var/www/awrag.io/.env.production.local | tail -1 | cut -d= -f2- | sed -e 's/[[:space:]"]//g' -e "s/'//g")
fi
case "$(echo "$GPU_ENABLED_RAW" | tr '[:upper:]' '[:lower:]')" in
    1|true|yes|on) GPU_ENABLED=1 ;;
    *)             GPU_ENABLED=0 ;;
esac

if [ "$GPU_ENABLED" = "1" ]; then
    systemctl is-active ragbox-worker-gpu > /dev/null 2>&1 && echo "✅ GPU Worker: Running" || echo "❌ GPU Worker: Down"
    systemctl is-active ragbox-gpu-controller > /dev/null 2>&1 && echo "✅ GPU Controller: Running" || echo "❌ GPU Controller: Down"
else
    echo "⏸  GPU: disabled (GPU_ENABLED=false) - kein GPU-Worker, kein GPU-Controller erwartet"
fi

echo ""
echo "=== CPU Embedding Health ==="
CPU_HEALTH=$(curl -s -H "Authorization: Bearer $EMBEDDING_API_KEY" http://127.0.0.1:8000/health 2>/dev/null)
if [ $? -eq 0 ]; then
    echo "✅ CPU Embedding API: Responding"
    echo "   Response: $CPU_HEALTH"
else
    echo "❌ CPU Embedding API: Not responding"
fi

echo ""
echo "=== GPU Server Health ==="
if [ "$GPU_ENABLED" != "1" ]; then
    echo "⏸  GPU Embedding Service: not checked (GPU_ENABLED=false)"
else
    GPU_HEALTH=$(curl -s -m 10 -H "Authorization: Bearer $EMBEDDING_API_KEY" http://10.6.13.184:8000/health 2>/dev/null)
    if [ $? -eq 0 ]; then
        echo "✅ GPU Embedding Service: Responding"
        echo "   Response: $GPU_HEALTH"
    else
        echo "⚠️  GPU Embedding Service: Down (server may be stopped)"
    fi
fi

echo ""
echo "=== Recent Logs (Last 5 lines each) ==="
echo ""
echo "--- CPU Worker ---"
sudo journalctl -u ragbox-worker-cpu -n 5 --no-pager | tail -5

echo ""
if [ "$GPU_ENABLED" = "1" ]; then
    echo "--- GPU Controller ---"
    sudo journalctl -u ragbox-gpu-controller -n 5 --no-pager | tail -5
else
    echo "--- GPU Controller --- (skipped, GPU_ENABLED=false)"
fi

echo ""
echo "╔═══════════════════════════════════════════════════════════╗"
echo "║              Health Check Complete                        ║"
echo "╚═══════════════════════════════════════════════════════════╝"

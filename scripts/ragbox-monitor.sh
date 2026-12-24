#!/bin/bash

# RAGBox Live Monitoring Script
# Monitors all RAGBox services in split-screen tmux session

# Check if tmux is installed
if ! command -v tmux &> /dev/null; then
    echo "❌ tmux is not installed. Installing..."
    sudo apt-get update && sudo apt-get install -y tmux
fi

# Kill existing monitoring session if it exists
tmux kill-session -t ragbox-monitor 2>/dev/null

# Create new tmux session with split panes
tmux new-session -d -s ragbox-monitor -n "RAGBox Monitor"

# Split window into 4 panes
# Layout:
# ┌──────────────┬──────────────┐
# │              │              │
# │   Next.js    │  CPU Worker  │
# │     App      │              │
# ├──────────────┼──────────────┤
# │              │              │
# │ GPU Worker   │ GPU Control  │
# │              │              │
# └──────────────┴──────────────┘

# Split horizontally first (top/bottom)
tmux split-window -v -t ragbox-monitor

# Split each pane vertically (left/right)
tmux split-window -h -t ragbox-monitor:0.0
tmux split-window -h -t ragbox-monitor:0.2

# Send commands to each pane
# Pane 0 (top-left): Next.js App
tmux send-keys -t ragbox-monitor:0.0 'echo "=== Next.js App (PM2) ===" && pm2 logs awrag --lines 0 | grep -v "Primary Path] Chunk"' C-m

# Pane 1 (top-right): CPU Worker
tmux send-keys -t ragbox-monitor:0.1 'echo "=== CPU Worker ===" && sudo journalctl -u ragbox-worker-cpu -f' C-m

# Pane 2 (bottom-left): GPU Worker
tmux send-keys -t ragbox-monitor:0.2 'echo "=== GPU Worker ===" && sudo journalctl -u ragbox-worker-gpu -f' C-m

# Pane 3 (bottom-right): GPU Controller
tmux send-keys -t ragbox-monitor:0.3 'echo "=== GPU Controller ===" && sudo journalctl -u ragbox-gpu-controller -f' C-m

# Attach to the session
tmux attach-session -t ragbox-monitor

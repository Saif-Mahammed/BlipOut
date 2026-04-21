[Unit]
Description=BlipOut Backend API
After=network.target redis-server.service
Wants=redis-server.service

[Service]
Type=simple
User=__SERVICE_USER__
WorkingDirectory=__WORKDIR__
Environment=NODE_ENV=production
ExecStart=/usr/bin/node server/src/index.js
Restart=always
RestartSec=5
TimeoutStopSec=20
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target

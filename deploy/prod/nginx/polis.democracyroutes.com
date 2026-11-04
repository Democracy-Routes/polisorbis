# SPDX-FileCopyrightText: 2026 Philip <philip@decentsoftwa.re>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Host nginx site for polis.democracyroutes.com, copied to
# /etc/nginx/sites-available/ and linked from sites-enabled (docs/production.md).
# Same shape as the other sites on this host: 443 arrives through the stream
# demux on 127.0.0.1:8443 with proxy_protocol; the real client address is set
# globally (conf.d/00-realip-proxy-protocol.conf).

server {
    server_name polis.democracyroutes.com;

    # Team-only accounts: nobody signs up from the internet. Participants
    # never call this route; team accounts are created on 127.0.0.1:8192.
    location = /api/v3/auth/new {
        return 403;
    }
    location ~ ^/createuser(/.*)?$ {
        return 302 https://$host/signin;
    }
    # PolisOrbis's purge route (deletes conversations and users). The fork does
    # not register it unless PRUNE_ENABLED=true; blocked here as well.
    location = /api/v3/prune {
        return 403;
    }

    location / {
        proxy_pass http://127.0.0.1:8192;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300;
    }

    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    access_log /var/log/nginx/polis.democracyroutes.com.access.log;
    error_log /var/log/nginx/polis.democracyroutes.com.error.log;

    listen 127.0.0.1:8443 ssl proxy_protocol; # 443 owned by stream demux
    ssl_certificate /etc/letsencrypt/live/polis.democracyroutes.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/polis.democracyroutes.com/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
}

server {
    server_name polis.democracyroutes.com;
    listen 80;
    location / {
        return 301 https://$host$request_uri;
    }
}

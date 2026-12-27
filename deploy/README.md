# Putting Muninn online

Muninn is one Python process and one folder. It needs a place that is always reachable, has https and keeps that folder.
Many free plans throw the folder away on every restart, and the links go with it, so check for a "volume" or "persistent disk".

| You have | Use | Costs |
| --- | --- | --- |
| no server | [Fly.io](#flyio) | about US$2.40 a month if it never slept, less because it sleeps |
| a home server, a NAS or any Docker host | [Docker](#docker) | nothing more |
| a Linux server with Caddy | [a service](#a-server-of-your-own) | nothing more |

## Fly.io

Needs an account with a card, and [flyctl](https://fly.io/docs/flyctl/install/). The price is that of the
[smallest machine and 1 GB of storage](https://fly.io/docs/about/pricing/) in December 2026.

1. In `fly.toml`, change `my-muninn` to a name of your own, in both places.
2. In this folder:

       fly launch --copy-config --no-deploy
       fly secrets set MUNINN_EMAIL=you@example.com
       fly deploy --ha=false
       fly logs --no-tail

3. The log has a link for choosing the password. It works once. If there is more than one, use the last.

`--ha=false` keeps it to one machine. Two would each have a library of their own.
To update, get the new code and run `fly deploy --ha=false` again. If the password is lost, `fly ssh console -C "python3 /app/server.py setup"`
prints a new link. If that link starts with another address, put your own in its place and keep the part from `app#` on.

## Docker

    docker build -t muninn .
    docker run -d --name muninn --restart unless-stopped -p 127.0.0.1:7079:7079 -v muninn:/app/data \
      -e MUNINN_EMAIL=you@example.com -e MUNINN_URL=https://links.example.com/ -e MUNINN_IP_HEADER=X-Forwarded-For muninn
    docker logs muninn

The log has a link for choosing the password. Put a proxy with https in front of port 7079. Caddy and Traefik work as they are.
nginx needs `proxy_set_header X-Forwarded-For $remote_addr;`, or visitors could write any address there and guess passwords for longer.
With a Cloudflare Tunnel, `MUNINN_IP_HEADER` is `Cf-Connecting-Ip`. To only look at it on your own computer, leave the last two
settings out and add `-e MUNINN_INSECURE=1 -e MUNINN_URL=http://localhost:7079/`.

A copy of the links and notes, while it runs:

    docker exec muninn python3 server.py backup data/backup.db && docker cp muninn:/app/data/backup.db .

## A server of your own

It runs as its own user, `muninn`, which can write to `/var/lib/muninn` and cannot see anyone's home folder. The program in
`/opt/muninn` belongs to root, so the service cannot change itself.

### 1. Copy the app

    rsync -av --delete --exclude data --exclude __pycache__ --exclude node_modules --exclude .git ./ server:muninn-new/
    ssh server 'sudo mkdir -p /opt/muninn && sudo rsync -a --delete --chown=root:root --chmod=D755,F644 ~/muninn-new/ /opt/muninn/'

### 2. Run it as a service

    sudo useradd --system --user-group --no-create-home --home-dir /var/lib/muninn --shell /usr/sbin/nologin muninn
    sudo cp /opt/muninn/deploy/muninn.service /etc/systemd/system/
    sudo systemctl daemon-reload && sudo systemctl enable --now muninn
    curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:7079/muninn/    # expect 200

### 3. Put it on example.com/muninn

    sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak-$(date +%Y%m%d)
    sudoedit /etc/caddy/Caddyfile        # paste deploy/Caddyfile.snippet into the block of your site
    sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy

### 4. Choose the password (no password is typed in a terminal)

    sudo -u muninn env MUNINN_URL=https://example.com/muninn/ MUNINN_DATA=/var/lib/muninn python3 /opt/muninn/server.py setup you@example.com

Open the link it prints. It works once and lasts 7 days. The same command, with or without the email, makes a new link if the password is lost.
A new password signs every browser out. Keys keep working.

### 5. Nightly backup

    sudo mkdir -p /var/backups/muninn && sudo chown muninn:muninn /var/backups/muninn && sudo chmod 700 /var/backups/muninn
    echo '40 3 * * * muninn MUNINN_DATA=/var/lib/muninn python3 /opt/muninn/server.py backup /var/backups/muninn/$(date +\%a).db' | sudo tee /etc/cron.d/muninn

Seven rolling files, one per weekday. This holds the links and notes. The pictures are in `/var/lib/muninn/images`.

### Updating

Repeat step 1, then `sudo systemctl restart muninn`.

### Undo

Remove the Caddy lines and reload, then `sudo systemctl disable --now muninn`. The links stay in `/var/lib/muninn`.

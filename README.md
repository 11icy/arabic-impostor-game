# Arabic Impostor Online

Online room-code version of the Arabic impostor word game.

## Run

```bash
npm start
```

Open:

```text
http://127.0.0.1:4173/
```

## Play With Other Devices

For people on the same WiFi, open the site using the host computer IP address:

```text
http://YOUR-IP:4173/
```

For people outside your WiFi, deploy this folder to a Node.js host such as Render, Railway, Fly.io, or a VPS. The app uses WebSockets, so the host must support WebSocket connections.

## Deploy To Render

1. Create a GitHub repository and upload this folder.
2. Go to Render and create a new Web Service from that repository.
3. Use these settings:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/healthz`
4. Deploy the service.
5. Share the Render URL with players.

## Add A Domain

After the Render service works, open the service settings and add your custom domain.
Render will show DNS records to add where you bought the domain. When DNS verifies, everyone can use your domain instead of the Render URL.

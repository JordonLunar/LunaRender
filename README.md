# LunaRender

**LunaRender** is a self-hosted osu! replay video renderer. It automates rendering replays to video using [danser](https://github.com/Wieku/danser-go) and the [o!rdr client](https://github.com/MasterIO02/ordr-client).

This project is a Windows-friendly fork of the [o!rdr server](https://github.com/MasterIO02/ordr-server) with local development tooling (MongoDB replica set helper, file server, optional SFTP, direct local file storage).

## Features

- Queue and render osu!standard replays via HTTP API
- Real-time progress over WebSocket
- Local single-PC setup (server + client on one machine)
- GPU encoding via NVENC / QSV / CPU (client-side)
- Beatmap mirrors: beatconnect, kitsu, chimu

## Requirements

- **Node.js** 16+ (22+ recommended for the client)
- **MongoDB** with a replica set (single-node is fine)
- **osu! API v1 key** from [osu.ppy.sh/home/account/edit](https://osu.ppy.sh/home/account/edit)
- **[ordr-client](https://github.com/MasterIO02/ordr-client)** with danser (GPU + display required)
- Windows, Linux, or macOS for the server; client supports Windows and Linux

## Quick start (Windows)

1. Clone this repository and install dependencies:

   ```powershell
   git clone https://github.com/JordonLunar/LunaRender.git
   cd LunaRender
   npm install
   ```

2. Copy the example config and fill in your osu! API key:

   ```powershell
   copy config.example.json config.json
   ```

3. Install MongoDB and MongoDB Shell (optional helper):

   ```powershell
   winget install MongoDB.Server MongoDB.Shell
   ```

4. Start everything:

   ```powershell
   .\start-local.ps1
   ```

5. In a second terminal, set up and run the [ordr-client](https://github.com/MasterIO02/ordr-client) pointed at `http://127.0.0.1:3002` (see client `dev.server` config).

6. Submit a render:

   ```powershell
   curl.exe -X POST http://127.0.0.1:3002/renders `
     -F "replayFile=@C:\path\to\replay.osr" `
     -F "username=YourName" `
     -F "resolution=1280x720" `
     -F "skin=default"
   ```

Videos are saved to `data/videos/`.

## npm scripts

| Script | Description |
|--------|-------------|
| `npm start` | Start the LunaRender server |
| `npm run init:mongo` | Start local MongoDB (port 27018) and init replica set |
| `npm run start:files` | HTTP server for maps/replays (port 8080) |
| `npm run start:sftp` | Optional SFTP server (port 2222) |
| `npm run register:client` | Register a render client in MongoDB |

## API

Documentation matches the o!rdr open-source API: [ordr.issou.best/open-docs](https://ordr.issou.best/open-docs)

- **API:** `http://localhost:3002`
- **Progress WebSocket:** port `9500`
- **Client WebSocket:** port `8500`

## Configuration

See `config.example.json`. Required fields:

- `auth.osu_api_key` — osu! API v1 key
- `general.videos_path` — where finished videos are stored
- `general.external_*_download_link` — URLs the client uses to download maps/replays

On localhost, LunaRender copies uploads directly to `data/maps` and `data/replays` (no SFTP required).

## License

MIT — see [LICENSE](LICENSE). Based on [MasterIO02/ordr-server](https://github.com/MasterIO02/ordr-server).

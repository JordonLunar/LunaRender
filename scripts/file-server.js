"use strict"

const express = require("express")
const path = require("path")

const PORT = Number(process.env.ORDR_FILE_PORT || 8080)
const dataRoot = path.resolve(__dirname, "../data")

const app = express()

app.use("/maps", express.static(path.join(dataRoot, "maps"), { fallthrough: false }))
app.use("/replays", express.static(path.join(dataRoot, "replays"), { fallthrough: false }))

app.get("/health", (_req, res) => {
    res.json({ ok: true })
})

app.listen(PORT, "127.0.0.1", () => {
    console.log(`[file-server] Serving maps and replays at http://127.0.0.1:${PORT}/`)
})

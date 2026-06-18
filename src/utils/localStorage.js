"use strict"

const fs = require("fs")
const path = require("path")

const dataRoot = path.resolve(__dirname, "../data")

function isLocalFtp(config) {
    return config.auth.ftp_host === "127.0.0.1" || config.auth.ftp_host === "localhost"
}

function resolveLocalPath(remotePath) {
    const normalized = String(remotePath).replace(/\\/g, "/")
    if (normalized.startsWith("/replays/")) {
        return path.join(dataRoot, "replays", path.basename(normalized))
    }
    if (normalized.startsWith("/maps/")) {
        return path.join(dataRoot, "maps", path.basename(normalized))
    }
    return null
}

async function uploadLocalFile(localFile, remotePath) {
    const dest = resolveLocalPath(remotePath)
    if (!dest) {
        return false
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    if (typeof localFile === "string") {
        fs.copyFileSync(localFile, dest)
    } else {
        await fs.promises.copyFile(localFile.path || localFile, dest)
    }
    return true
}

async function existsLocal(remotePath) {
    const dest = resolveLocalPath(remotePath)
    return dest ? fs.existsSync(dest) : false
}

module.exports = { isLocalFtp, uploadLocalFile, existsLocal }

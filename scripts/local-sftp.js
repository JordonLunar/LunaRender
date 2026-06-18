"use strict"

const { generateKeyPairSync } = require("crypto")
const { existsSync, mkdirSync, writeFileSync, readFileSync, openSync, closeSync, writeSync, statSync, readdirSync, unlinkSync, constants } = require("fs")
const path = require("path")
const { timingSafeEqual } = require("crypto")
const {
    Server
} = require("ssh2")
const { OPEN_MODE, STATUS_CODE } = require("ssh2/lib/protocol/SFTP.js")

const ROOT = path.resolve(__dirname, "../data")
const MAPS = path.join(ROOT, "maps")
const REPLAYS = path.join(ROOT, "replays")
const KEY_DIR = path.join(ROOT, "sftp-keys")
const HOST_KEY = path.join(KEY_DIR, "host.key")
const USER = process.env.ORDR_SFTP_USER || "ordr"
const PASS = process.env.ORDR_SFTP_PASS || "ordrlocal"
const PORT = Number(process.env.ORDR_SFTP_PORT || 2222)

for (const dir of [MAPS, REPLAYS, KEY_DIR]) {
    mkdirSync(dir, { recursive: true })
}

if (!existsSync(HOST_KEY)) {
    const { privateKey } = generateKeyPairSync("rsa", {
        modulusLength: 2048,
        privateKeyEncoding: { type: "pkcs1", format: "pem" }
    })
    writeFileSync(HOST_KEY, privateKey)
    console.log("[sftp] Generated host key")
}

function checkValue(input, allowed) {
    const autoReject = input.length !== allowed.length
    if (autoReject) {
        allowed = input
    }
    return !autoReject && timingSafeEqual(input, allowed)
}

function resolvePath(inputPath) {
    const normalized = path.posix.normalize(String(inputPath).replace(/\\/g, "/"))
    if (normalized.startsWith("/maps")) {
        const rel = normalized.slice("/maps".length).replace(/^\//, "")
        return path.join(MAPS, rel)
    }
    if (normalized.startsWith("/replays")) {
        const rel = normalized.slice("/replays".length).replace(/^\//, "")
        return path.join(REPLAYS, rel)
    }
    return null
}

function fileAttrs(localPath) {
    try {
        const stats = statSync(localPath)
        let mode = stats.isDirectory() ? constants.S_IFDIR : constants.S_IFREG
        mode |= constants.S_IRWXU | constants.S_IRGRP | constants.S_IROTH
        return {
            mode,
            uid: 0,
            gid: 0,
            size: stats.size,
            atime: Math.floor(stats.atimeMs / 1000),
            mtime: Math.floor(stats.mtimeMs / 1000)
        }
    } catch {
        return null
    }
}

function ensureParentDir(localPath) {
    mkdirSync(path.dirname(localPath), { recursive: true })
}

new Server(
    {
        hostKeys: [readFileSync(HOST_KEY)]
    },
    client => {
        client.on("authentication", ctx => {
            if (ctx.method !== "password") {
                return ctx.reject()
            }
            if (!checkValue(Buffer.from(ctx.username), Buffer.from(USER)) || !checkValue(Buffer.from(ctx.password), Buffer.from(PASS))) {
                return ctx.reject()
            }
            ctx.accept()
        }).on("ready", () => {
            client.on("session", (accept, reject) => {
                const session = accept()
                session.on("sftp", (accept, reject) => {
                    const openFiles = new Map()
                    let handleCount = 0
                    const sftp = accept()

                    sftp.on("REALPATH", (reqid, reqPath) => {
                        const localPath = resolvePath(reqPath)
                        if (!localPath) {
                            return sftp.status(reqid, STATUS_CODE.NO_SUCH_FILE)
                        }
                        const shown = reqPath.startsWith("/") ? reqPath : `/${reqPath}`
                        sftp.name(reqid, [{ filename: shown, longname: shown, attrs: fileAttrs(localPath) || {} }])
                    })

                    sftp.on("STAT", onStat).on("LSTAT", onStat)

                    function onStat(reqid, reqPath) {
                        const localPath = resolvePath(reqPath)
                        if (!localPath) {
                            return sftp.status(reqid, STATUS_CODE.NO_SUCH_FILE)
                        }
                        const attrs = fileAttrs(localPath)
                        if (!attrs) {
                            return sftp.status(reqid, STATUS_CODE.NO_SUCH_FILE)
                        }
                        sftp.attrs(reqid, attrs)
                    }

                    sftp.on("OPEN", (reqid, reqPath, flags) => {
                        const localPath = resolvePath(reqPath)
                        if (!localPath) {
                            return sftp.status(reqid, STATUS_CODE.NO_SUCH_FILE)
                        }

                        try {
                            if (flags & OPEN_MODE.WRITE) {
                                ensureParentDir(localPath)
                            } else if (!existsSync(localPath)) {
                                return sftp.status(reqid, STATUS_CODE.NO_SUCH_FILE)
                            }

                            let fd
                            if (flags & OPEN_MODE.WRITE) {
                                fd = openSync(localPath, "w")
                            } else {
                                fd = openSync(localPath, "r")
                            }

                            const handle = Buffer.alloc(4)
                            openFiles.set(handleCount, { fd, write: !!(flags & OPEN_MODE.WRITE) })
                            handle.writeUInt32BE(handleCount++, 0)
                            sftp.handle(reqid, handle)
                        } catch {
                            sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                    })

                    sftp.on("READ", (reqid, handle, offset, length) => {
                        const entry = getHandle(handle)
                        if (!entry || entry.write) {
                            return sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                        try {
                            const buffer = Buffer.alloc(length)
                            const bytesRead = require("fs").readSync(entry.fd, buffer, 0, length, offset)
                            if (bytesRead === 0) {
                                return sftp.status(reqid, STATUS_CODE.EOF)
                            }
                            sftp.data(reqid, buffer.slice(0, bytesRead))
                        } catch {
                            sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                    })

                    sftp.on("WRITE", (reqid, handle, offset, data) => {
                        const entry = getHandle(handle)
                        if (!entry || !entry.write) {
                            return sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                        try {
                            writeSync(entry.fd, data, 0, data.length, offset)
                            sftp.status(reqid, STATUS_CODE.OK)
                        } catch {
                            sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                    })

                    sftp.on("CLOSE", (reqid, handle) => {
                        const entry = getHandle(handle)
                        if (!entry) {
                            return sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                        try {
                            closeSync(entry.fd)
                            openFiles.delete(handle.readUInt32BE(0))
                            sftp.status(reqid, STATUS_CODE.OK)
                        } catch {
                            sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                    })

                    sftp.on("OPENDIR", (reqid, reqPath) => {
                        const localPath = resolvePath(reqPath)
                        if (!localPath || !existsSync(localPath)) {
                            return sftp.status(reqid, STATUS_CODE.NO_SUCH_FILE)
                        }
                        const handle = Buffer.alloc(4)
                        openFiles.set(handleCount, { dir: localPath, entries: readdirSync(localPath), index: 0 })
                        handle.writeUInt32BE(handleCount++, 0)
                        sftp.handle(reqid, handle)
                    })

                    sftp.on("READDIR", (reqid, handle) => {
                        const entry = getHandle(handle)
                        if (!entry || !entry.dir) {
                            return sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                        if (entry.index >= entry.entries.length) {
                            return sftp.status(reqid, STATUS_CODE.EOF)
                        }
                        const name = entry.entries[entry.index++]
                        const full = path.join(entry.dir, name)
                        sftp.name(reqid, [{ filename: name, longname: name, attrs: fileAttrs(full) || {} }])
                    })

                    sftp.on("REMOVE", (reqid, reqPath) => {
                        const localPath = resolvePath(reqPath)
                        if (!localPath || !existsSync(localPath)) {
                            return sftp.status(reqid, STATUS_CODE.NO_SUCH_FILE)
                        }
                        try {
                            unlinkSync(localPath)
                            sftp.status(reqid, STATUS_CODE.OK)
                        } catch {
                            sftp.status(reqid, STATUS_CODE.FAILURE)
                        }
                    })

                    function getHandle(handle) {
                        if (handle.length !== 4) {
                            return null
                        }
                        return openFiles.get(handle.readUInt32BE(0))
                    }
                })
            })
        })
    }
).listen(PORT, "127.0.0.1", function () {
    console.log(`[sftp] Listening on 127.0.0.1:${PORT} as user "${USER}"`)
})

"use strict"

const { execSync, spawn } = require("child_process")
const { existsSync, mkdirSync } = require("fs")
const path = require("path")

const projectRoot = path.resolve(__dirname, "..")
const mongodCandidates = [
    "C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe",
    "C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe",
    "C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe"
]
const mongoshCandidates = [
    path.join(process.env.LOCALAPPDATA || "", "Programs", "mongosh", "mongosh.exe"),
    "C:\\Program Files\\mongosh\\mongosh.exe"
]

const mongoPort = 27018
const mongoCfg = path.join(__dirname, "mongod-local.cfg")
const mongoData = path.join(projectRoot, "data", "mongo")

mkdirSync(mongoData, { recursive: true })

function findFirst(candidates) {
    return candidates.find(existsSync)
}

const mongod = findFirst(mongodCandidates)
const mongosh = findFirst(mongoshCandidates)

if (!mongod) {
    console.error("[init-mongo] mongod.exe not found. Install MongoDB.Server via winget.")
    process.exit(1)
}

if (!mongosh) {
    console.error("[init-mongo] mongosh not found. Install MongoDB.Shell via winget.")
    process.exit(1)
}

function runMongoshEval(script) {
    execSync(`"${mongosh}" --quiet --port ${mongoPort} --eval ${JSON.stringify(script)}`, {
        stdio: "inherit"
    })
}

function isReplicaReady() {
    try {
        execSync(`"${mongosh}" --quiet --port ${mongoPort} --eval "rs.status().ok"`, { stdio: "pipe" })
        return true
    } catch {
        return false
    }
}

const alreadyRunning = (() => {
    try {
        execSync(`"${mongosh}" --quiet --port ${mongoPort} --eval "db.adminCommand({ ping: 1 }).ok"`, { stdio: "pipe" })
        return true
    } catch {
        return false
    }
})()

if (!alreadyRunning) {
    console.log("[init-mongo] Starting local mongod on port", mongoPort)
    const child = spawn(mongod, ["--config", mongoCfg], {
        detached: true,
        stdio: "ignore",
        windowsHide: true
    })
    child.unref()

    for (let i = 0; i < 45; i++) {
        try {
            execSync(`"${mongosh}" --quiet --port ${mongoPort} --eval "db.adminCommand({ ping: 1 }).ok"`, { stdio: "pipe" })
            break
        } catch {
            if (i === 44) {
                console.error("[init-mongo] MongoDB did not become ready in time.")
                process.exit(1)
            }
            execSync("powershell -Command Start-Sleep -Seconds 1", { stdio: "ignore" })
        }
    }
} else {
    console.log("[init-mongo] MongoDB already running on port", mongoPort)
}

if (!isReplicaReady()) {
    console.log("[init-mongo] Initializing replica set rs0")
    runMongoshEval("rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27018'}]})")
}

runMongoshEval("db.getSiblingDB('ordr').createCollection('renders')")
console.log("[init-mongo] Ready on mongodb://127.0.0.1:27018/ordr")

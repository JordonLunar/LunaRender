"use strict"

const mongoose = require("mongoose")
const config = require("../config.json")
const Server = require("../src/models/server")
const crypto = require("crypto")

const CLIENT_ID = "jordon-local-pc"
const CLIENT_NAME = "Jordon's PC"

async function main() {
    let mongoUrl
    if (config.auth.mongo_username && config.auth.mongo_pass) {
        mongoUrl = `mongodb://${config.auth.mongo_username}:${config.auth.mongo_pass}@${config.auth.mongo_url}/${config.auth.mongo_db_name}?authSource=${config.auth.mongo_auth_source}`
    } else {
        mongoUrl = `mongodb://${config.auth.mongo_url}/${config.auth.mongo_db_name}?directConnection=true`
    }

    await mongoose.connect(mongoUrl)
    console.log("[register-client] Connected to MongoDB")

    const existing = await Server.findOne({ id: CLIENT_ID })
    if (existing) {
        existing.enabled = true
        existing.name = CLIENT_NAME
        existing.power = "OFFLINE"
        existing.status = "Idle"
        await existing.save()
        console.log("[register-client] Updated existing client:", CLIENT_ID)
    } else {
        await new Server({
            id: CLIENT_ID,
            enabled: true,
            lastSeen: new Date(),
            rendering: "nothing",
            name: CLIENT_NAME,
            avgFPS: 240,
            power: "OFFLINE",
            status: "Idle",
            totalRendered: 0,
            renderingType: "gpu",
            cpu: "Local CPU",
            gpu: "NVIDIA GeForce RTX 4070 SUPER",
            motionBlurCapable: true,
            uhdCapable: false,
            usingOsuApi: false
        }).save()
        console.log("[register-client] Created client:", CLIENT_ID)
    }

    await mongoose.disconnect()
    console.log("[register-client] Client is enabled and ready.")
    console.log("[register-client] Use client_id:", CLIENT_ID)
}

main().catch(err => {
    console.error(err)
    process.exit(1)
})

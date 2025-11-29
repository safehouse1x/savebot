const { AttachmentBuilder } = require('discord.js');
const path = require('path');
const { AttachmentBuilder } = require('discord.js');
const path = require('path');
const fs = require('fs');
const processor = require('./processor');
const storage = require('./storage');

const MAX_UPLOAD_SIZE = 7.5 * 1024 * 1024; // 7.5MB safety limit

async function processChannel(sourceChannel, destChannel, limit = null, lastMessageId = null, options = { download: true }) {
    let messages = [];
    let lastId = lastMessageId;
    let fetchLimit = 100;
    let totalFetched = 0;

    // Fetch messages
    while (true) {
        const options = { limit: fetchLimit };
        if (lastId) options.after = lastId; // For incremental, we want AFTER the last ID. 
        // Wait, discord API 'after' fetches messages NEWER than the ID. 'before' fetches OLDER.
        // If we want history, we usually go backwards (before). 
        // But for incremental autosave, we want NEWER messages (after).

        // If limit is set (manual save), we usually want the LATEST messages, so we start from now and go back?
        // Or if it's autosave, we want from last checkpoint forward.

        // Let's handle two modes:
        // 1. Manual Scan (limit set): Fetch latest N messages.
        // 2. Autosave/Incremental (lastMessageId set): Fetch all messages AFTER lastMessageId.

        if (limit) {
            // Manual mode: Fetch latest messages (going backwards)
            // Actually, discord.js fetch({ limit }) gets latest. 
            // If we need more than 100, we use 'before'.
            // But for simplicity, let's assume manual save scans from newest to oldest.
            const fetchOptions = { limit: fetchLimit };
            if (messages.length > 0) fetchOptions.before = messages[messages.length - 1].id;

            const batch = await sourceChannel.messages.fetch(fetchOptions);
            if (batch.size === 0) break;

            messages = messages.concat(Array.from(batch.values()));
            if (messages.length >= limit) {
                messages = messages.slice(0, limit);
                break;
            }
        } else {
            // Incremental/Full Scan mode: Fetch from oldest to newest? 
            // Discord API is better at "before". "after" is supported too.
            // If lastMessageId is provided, use 'after'.
            // If not, we might want to start from the beginning? That's hard (billions of messages).
            // Let's assume "Full Scan" means "Latest 1000" or something reasonable if no ID?
            // Or maybe we just go backwards from now until we hit the ID?

            // Let's stick to "Latest" for simplicity unless 'after' is explicitly supported well.
            // Actually, 'after' is fine.

            const fetchOptions = { limit: fetchLimit };
            if (lastId) fetchOptions.after = lastId;

            const batch = await sourceChannel.messages.fetch(fetchOptions);
            if (batch.size === 0) break;

            // 'after' returns oldest to newest in the batch? No, usually newest first?
            // Discord API 'after' returns messages starting from the one right after the ID.
            // We need to verify order.

            const batchArray = Array.from(batch.values());
            messages = messages.concat(batchArray);
            lastId = batchArray[0].id; // Update pointer

            // Safety break
            if (messages.length > 5000) break;
        }
    }

    // Filter media
    const mediaItems = [];
    for (const msg of messages) {
        for (const attach of msg.attachments.values()) {
            const type = attach.contentType;
            if (!type) continue;

            let category = null;
            if (type.startsWith('image/gif')) category = 'gif';
            else if (type.startsWith('image/')) category = 'image';
            else if (type.startsWith('video/')) category = 'video';

            if (category) {
                mediaItems.push({
                    url: attach.url,
                    name: attach.name,
                    size: attach.size,
                    category,
                    userId: msg.author.id,
                    messageId: msg.id
                });
            }
        }
    }

    if (mediaItems.length === 0) return { count: 0, zips: 0, lastMessageId: lastId };

    // Process Media
    let currentZipFiles = [];
    let currentZipSize = 0;
    let zipCount = 0;
    const statsUpdates = {}; // userId -> score

    // Helper to flush zip
    const flushZip = async () => {
        if (currentZipFiles.length === 0) return;

        const zipName = `backup_${sourceChannel.name}_${Date.now()}_${zipCount + 1}.zip`;
        const zipPath = path.join(processor.TEMP_DIR, zipName);

        await processor.createZip(currentZipFiles, zipPath);

        // Upload
        if (destChannel) {
            await destChannel.send({
                content: `Backup part ${zipCount + 1} from ${sourceChannel.toString()}`,
                files: [new AttachmentBuilder(zipPath)]
            });
        }

        // Cleanup zip
        fs.unlinkSync(zipPath);
        // Cleanup temp files
        for (const f of currentZipFiles) {
            if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
        }

        currentZipFiles = [];
        currentZipSize = 0;
        zipCount++;
    };

    for (const item of mediaItems) {
        // Update Stats (Always do this)
        if (!statsUpdates[item.userId]) statsUpdates[item.userId] = 0;
        const rewards = storage.read(storage.TYPES.REWARDS);
        const mult = rewards.multipliers[item.category] || 1;
        statsUpdates[item.userId] += (1 * mult);

        // Download/Process (Only if download option is true)
        if (options.download) {
            try {
                const ext = path.extname(item.name);
                const basename = path.basename(item.name, ext);
                const tempInput = path.join(processor.TEMP_DIR, `input_${item.messageId}_${item.name}`);

                await processor.downloadFile(item.url, tempInput);

                let processedFiles = []; // Array of { path, name, size }

                if (item.category === 'image') {
                    const output = path.join(processor.TEMP_DIR, `${basename}.jpg`);
                    await processor.processImage(tempInput, output);
                    processedFiles.push({ path: output, name: `${basename}.jpg` });
                } else if (item.category === 'gif') {
                    // Keep as GIF
                    const output = path.join(processor.TEMP_DIR, `${basename}.gif`);
                    fs.copyFileSync(tempInput, output);
                    processedFiles.push({ path: output, name: `${basename}.gif` });
                } else if (item.category === 'video') {
                    const output = path.join(processor.TEMP_DIR, `${basename}.mp4`);
                    await processor.processVideo(tempInput, output);

                    // Check size
                    const stat = fs.statSync(output);
                    if (stat.size > MAX_UPLOAD_SIZE) {
                        // Split
                        const parts = await processor.splitVideo(output, path.join(processor.TEMP_DIR, basename));
                        parts.forEach(p => processedFiles.push({ path: p, name: path.basename(p) }));
                        fs.unlinkSync(output); // Remove original converted
                    } else {
                        processedFiles.push({ path: output, name: `${basename}.mp4` });
                    }
                }

                fs.unlinkSync(tempInput); // Remove input

                // Add to zip buffer
                for (const file of processedFiles) {
                    const stat = fs.statSync(file.path);
                    if (stat.size > MAX_UPLOAD_SIZE) {
                        // Still too big? Skip.
                        fs.unlinkSync(file.path);
                        continue;
                    }

                    if (currentZipSize + stat.size > MAX_UPLOAD_SIZE) {
                        await flushZip();
                    }

                    currentZipFiles.push({ path: file.path, name: file.name });
                    currentZipSize += stat.size;
                }
            } catch (e) {
                console.error(`Failed to process ${item.name}:`, e);
            }
        }
    }

    if (options.download) await flushZip();

    // Commit Stats
    const userStats = storage.read(storage.TYPES.USER_STATS);
    const channelId = sourceChannel.id;

    for (const [userId, score] of Object.entries(statsUpdates)) {
        if (!userStats[userId]) userStats[userId] = {};
        if (!userStats[userId][channelId]) userStats[userId][channelId] = 0;
        userStats[userId][channelId] += score;
    }
    storage.write(storage.TYPES.USER_STATS, userStats);

    // Check Rewards (TODO: Move to separate function or keep here?)
    // Let's keep it simple and do it here or in the command handler. 
    // Ideally, we should trigger a "checkRewards(userId)" function.

    return { count: mediaItems.length, zips: zipCount, lastMessageId: messages.length > 0 ? messages[messages.length - 1].id : lastMessageId };
}

module.exports = { processChannel };

const { Client, Collection, Events, GatewayIntentBits } = require('discord.js');
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const storage = require('./utils/storage');
const { processChannel } = require('./utils/channelProcessor');
const rewards = require('./utils/rewards');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ]
});

client.commands = new Collection();
const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);
    if ('data' in command && 'execute' in command) {
        client.commands.set(command.data.name, command);
    }
}

client.once(Events.ClientReady, c => {
    console.log(`Ready! Logged in as ${c.user.tag}`);

    // Start Autosave Interval (Time-based)
    setInterval(async () => {
        const autosave = storage.read(storage.TYPES.AUTOSAVE);
        const now = Date.now();

        for (const [sourceId, config] of Object.entries(autosave)) {
            if (config.type === 'time') {
                const intervalMs = config.value * 60 * 1000;
                if (now - config.lastRun >= intervalMs) {
                    try {
                        const source = await client.channels.fetch(sourceId);
                        const dest = await client.channels.fetch(config.destId);

                        console.log(`Running autosave (time) for ${source.name}`);
                        const result = await processChannel(source, dest, null, config.lastMessageId);

                        if (result.lastMessageId) {
                            config.lastMessageId = result.lastMessageId;
                            config.lastRun = now;
                            storage.write(storage.TYPES.AUTOSAVE, autosave);
                        }

                        if (result.count > 0) {
                            await rewards.updateLeaderboard(source.guild);
                        }

                    } catch (e) {
                        console.error(`Autosave failed for ${sourceId}:`, e);
                    }
                }
            }
        }
    }, 60 * 1000); // Check every minute
});

client.on(Events.InteractionCreate, async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const command = interaction.client.commands.get(interaction.commandName);

    if (!command) {
        console.error(`No command matching ${interaction.commandName} was found.`);
        return;
    }

    try {
        await command.execute(interaction);
    } catch (error) {
        console.error(error);
        if (interaction.replied || interaction.deferred) {
            await interaction.followUp({ content: 'There was an error while executing this command!', ephemeral: true });
        } else {
            await interaction.reply({ content: 'There was an error while executing this command!', ephemeral: true });
        }
    }
});

client.on(Events.MessageCreate, async message => {
    if (message.author.bot) return;

    // 1. Check Autosave (Count-based)
    const autosave = storage.read(storage.TYPES.AUTOSAVE);
    const config = autosave[message.channel.id];

    if (config && config.type === 'count') {
        // Check if message has media
        const hasMedia = message.attachments.some(a =>
            a.contentType && (a.contentType.startsWith('image/') || a.contentType.startsWith('video/'))
        );

        if (hasMedia) {
            config.currentCount = (config.currentCount || 0) + 1;
            storage.write(storage.TYPES.AUTOSAVE, autosave);

            if (config.currentCount >= config.value) {
                // Trigger
                try {
                    const source = message.channel;
                    const dest = await client.channels.fetch(config.destId);

                    console.log(`Running autosave (count) for ${source.name}`);
                    const result = await processChannel(source, dest, null, config.lastMessageId);

                    if (result.lastMessageId) {
                        config.lastMessageId = result.lastMessageId;
                        config.currentCount = 0; // Reset
                        config.lastRun = Date.now();
                        storage.write(storage.TYPES.AUTOSAVE, autosave);
                    }

                    if (result.count > 0) {
                        await rewards.updateLeaderboard(source.guild);
                    }
                } catch (e) {
                    console.error(`Autosave failed for ${message.channel.id}:`, e);
                }
            }
        }
    }

    // 2. Real-time Reward Tracking (If enabled)
    const rewardChannels = storage.read(storage.TYPES.REWARD_CHANNELS);
    if (rewardChannels.includes(message.channel.id)) {
        const hasMedia = message.attachments.some(a =>
            a.contentType && (a.contentType.startsWith('image/') || a.contentType.startsWith('video/'))
        );

        if (hasMedia) {
            // Update stats
            const userStats = storage.read(storage.TYPES.USER_STATS);
            const rewardsConfig = storage.read(storage.TYPES.REWARDS);

            let points = 0;
            for (const attach of message.attachments.values()) {
                const type = attach.contentType;
                if (!type) continue;

                let category = 'image';
                if (type.startsWith('image/gif')) category = 'gif';
                else if (type.startsWith('video/')) category = 'video';

                const mult = rewardsConfig.multipliers[category] || 1;
                points += (1 * mult);
            }

            if (points > 0) {
                if (!userStats[message.author.id]) userStats[message.author.id] = {};
                if (!userStats[message.author.id][message.channel.id]) userStats[message.author.id][message.channel.id] = 0;
                userStats[message.author.id][message.channel.id] += points;
                storage.write(storage.TYPES.USER_STATS, userStats);

                // Check Rewards
                await rewards.checkUserRewards(message.author.id, message.guild);

                // Update Leaderboard (Maybe debounce this? But for now, direct update)
                // To avoid rate limits, maybe only update every X messages or use a queue?
                // For now, let's just do it.
                await rewards.updateLeaderboard(message.guild);
            }
        }
    }
});

client.login(process.env.TOKEN);

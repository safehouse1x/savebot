const { SlashCommandBuilder } = require('discord.js');
const storage = require('../utils/storage');
const { processChannel } = require('../utils/channelProcessor');
const rewards = require('../utils/rewards');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('reward')
        .setDescription('Manage rewards system')
        .addSubcommand(sub =>
            sub.setName('setup')
                .setDescription('Enable tracking for a channel')
                .addChannelOption(opt => opt.setName('channel').setDescription('Channel to track').setRequired(true)))
        .addSubcommand(sub =>
            sub.setName('scan')
                .setDescription('Retroactively scan for points')
                .addChannelOption(opt => opt.setName('channel').setDescription('Specific channel (Optional)')))
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Set a reward role')
                .addRoleOption(opt => opt.setName('role').setDescription('Role to assign').setRequired(true))
                .addIntegerOption(opt => opt.setName('count').setDescription('Points required').setRequired(true))
                .addChannelOption(opt => opt.setName('channel').setDescription('Specific channel (Optional)')))
        .addSubcommand(sub =>
            sub.setName('multiplier')
                .setDescription('Set point multipliers')
                .addStringOption(opt => opt.setName('type').setDescription('Media type').setRequired(true).addChoices(
                    { name: 'Image', value: 'image' },
                    { name: 'Video', value: 'video' },
                    { name: 'GIF', value: 'gif' }
                ))
                .addNumberOption(opt => opt.setName('value').setDescription('Multiplier value').setRequired(true)))
        .addSubcommand(sub =>
            sub.setName('list')
                .setDescription('List active rewards')),
    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();
        const rewardConfig = storage.read(storage.TYPES.REWARDS);
        const rewardChannels = storage.read(storage.TYPES.REWARD_CHANNELS);

        if (subcommand === 'setup') {
            const channel = interaction.options.getChannel('channel');
            if (!rewardChannels.includes(channel.id)) {
                rewardChannels.push(channel.id);
                storage.write(storage.TYPES.REWARD_CHANNELS, rewardChannels);
                await interaction.reply(`✅ Tracking enabled for ${channel}`);
            } else {
                await interaction.reply(`ℹ️ Already tracking ${channel}`);
            }

        } else if (subcommand === 'scan') {
            await interaction.deferReply();
            const channel = interaction.options.getChannel('channel');

            const channelsToScan = channel ? [channel] : rewardChannels;

            let totalItems = 0;

            for (const chId of channelsToScan) {
                // If channel object not passed, fetch it
                let ch = channel;
                if (!ch) {
                    try {
                        ch = await interaction.guild.channels.fetch(chId);
                    } catch (e) { continue; }
                }

                if (ch) {
                    // Reset stats for this channel to avoid double counting?
                    // Yes, scan implies "Recalculate".
                    const userStats = storage.read(storage.TYPES.USER_STATS);
                    for (const uid in userStats) {
                        if (userStats[uid][ch.id]) delete userStats[uid][ch.id];
                    }
                    storage.write(storage.TYPES.USER_STATS, userStats);

                    // Process (No download)
                    const result = await processChannel(ch, null, null, null, { download: false });
                    totalItems += result.count;
                }
            }

            await rewards.updateLeaderboard(interaction.guild);
            await interaction.editReply(`✅ Scan complete. Processed ${totalItems} items.`);

        } else if (subcommand === 'set') {
            const role = interaction.options.getRole('role');
            const count = interaction.options.getInteger('count');
            const channel = interaction.options.getChannel('channel');

            rewardConfig.roles.push({
                roleId: role.id,
                count,
                channelId: channel ? channel.id : null
            });
            storage.write(storage.TYPES.REWARDS, rewardConfig);

            await interaction.reply(`✅ Reward set: ${role} at ${count} points ${channel ? `in ${channel}` : '(Global)'}`);

        } else if (subcommand === 'multiplier') {
            const type = interaction.options.getString('type');
            const value = interaction.options.getNumber('value');

            rewardConfig.multipliers[type] = value;
            storage.write(storage.TYPES.REWARDS, rewardConfig);

            await interaction.reply(`✅ Multiplier set: ${type} = ${value}x`);

        } else if (subcommand === 'list') {
            const embed = {
                title: '🏆 Active Rewards',
                fields: [
                    { name: 'Multipliers', value: Object.entries(rewardConfig.multipliers).map(([k, v]) => `${k}: ${v}x`).join('\n') || 'None' },
                    { name: 'Roles', value: rewardConfig.roles.map(r => `<@&${r.roleId}>: ${r.count} pts ${r.channelId ? `(<#${r.channelId}>)` : '(Global)'}`).join('\n') || 'None' },
                    { name: 'Tracked Channels', value: rewardChannels.map(id => `<#${id}>`).join(', ') || 'None' }
                ]
            };
            await interaction.reply({ embeds: [embed] });
        }
    },
};

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { processChannel } = require('../utils/channelProcessor');
const rewards = require('../utils/rewards');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('save')
        .setDescription('Manually backup a channel')
        .addChannelOption(option =>
            option.setName('source')
                .setDescription('Channel to scrape')
                .setRequired(true))
        .addChannelOption(option =>
            option.setName('destination')
                .setDescription('Channel to upload zips')
                .setRequired(true))
        .addIntegerOption(option =>
            option.setName('limit')
                .setDescription('Max messages to scan')),
    async execute(interaction) {
        await interaction.deferReply();

        const source = interaction.options.getChannel('source');
        const dest = interaction.options.getChannel('destination');
        const limit = interaction.options.getInteger('limit');

        if (!source.isTextBased() || !dest.isTextBased()) {
            return interaction.editReply('Both channels must be text-based.');
        }

        try {
            const result = await processChannel(source, dest, limit);

            await interaction.editReply(`✅ **Backup Complete!**\nProcessed: ${result.count} items\nZips Uploaded: ${result.zips}`);

            // Trigger updates
            // Since processChannel updates stats, we should check rewards for affected users?
            // That's expensive to check EVERY user. 
            // Ideally processChannel returns a list of affected userIds.
            // For now, let's just update the leaderboard.
            await rewards.updateLeaderboard(interaction.guild);

        } catch (error) {
            console.error(error);
            await interaction.editReply('❌ An error occurred during backup.');
        }
    },
};

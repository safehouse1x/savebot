const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const storage = require('../utils/storage');
const rewards = require('../utils/rewards');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('leaderboard')
        .setDescription('Manage leaderboards')
        .addSubcommand(sub =>
            sub.setName('deploy')
                .setDescription('Create a live leaderboard in this channel')
                .addChannelOption(opt => opt.setName('channel').setDescription('Channel to post leaderboard').setRequired(true))
                .addStringOption(opt => opt.setName('scope').setDescription('Leaderboard scope').addChoices(
                    { name: 'Global (Server-wide)', value: 'global' },
                    { name: 'Local (Channel-specific)', value: 'local' }
                ))
        ),
    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();

        if (subcommand === 'deploy') {
            const channel = interaction.options.getChannel('channel');
            const scope = interaction.options.getString('scope') || 'global';

            if (!channel.isTextBased()) return interaction.reply('❌ Channel must be text-based.');

            // Send placeholder message
            const message = await channel.send({ content: 'Initializing Leaderboard...' });

            // Save config
            const leaderboardConfig = storage.read(storage.TYPES.LEADERBOARD);
            leaderboardConfig[channel.id] = {
                messageId: message.id,
                scope
            };
            storage.write(storage.TYPES.LEADERBOARD, leaderboardConfig);

            await interaction.reply(`✅ Leaderboard deployed to ${channel} (Scope: ${scope})`);

            // Force update
            await rewards.updateLeaderboard(interaction.guild);
        }
    },
};

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('Show available commands'),
    async execute(interaction) {
        const embed = new EmbedBuilder()
            .setTitle('🤖 Image Saver Bot Help')
            .setColor(0x0099FF)
            .setDescription('Here are the available commands:')
            .addFields(
                {
                    name: '📂 Backup Commands', value:
                        `**/save** \`source\` \`destination\` \`[limit]\`\n` +
                        `Manually backup a channel.\n` +
                        `• \`source\`: Channel to scrape.\n` +
                        `• \`destination\`: Channel to upload zips.\n` +
                        `• \`limit\`: Max messages (Optional).\n\n` +

                        `**/autosave set time** \`source\` \`destination\` \`minutes\`\n` +
                        `Schedule automatic backups.\n` +
                        `• \`minutes\`: **5 - 1440** (24h).\n\n` +

                        `**/autosave set count** \`source\` \`destination\` \`count\`\n` +
                        `Backup after X uploads.\n` +
                        `• \`count\`: **10 - 1000** items.\n\n` +

                        `**/autosave off** \`source\`\n` +
                        `Disable autosave for a channel.`
                },
                {
                    name: '🏆 Reward System', value:
                        `**/reward setup** \`channel\`\n` +
                        `Enable point tracking for a channel.\n\n` +

                        `**/reward scan** \`[channel]\`\n` +
                        `Retroactively calculate points.\n` +
                        `• If \`channel\` omitted: Scans **ALL** channels.\n\n` +

                        `**/reward set** \`role\` \`count\` \`[channel]\`\n` +
                        `Set a reward role.\n` +
                        `• \`count\`: Points required.\n` +
                        `• \`channel\`: Optional. If set, points must be earned in that channel.\n\n` +

                        `**/reward multiplier** \`type\` \`value\`\n` +
                        `Set point values.\n` +
                        `• \`type\`: \`image\`, \`video\`, \`gif\`.\n` +
                        `• \`value\`: Multiplier (e.g., 2.0).\n\n` +

                        `**/reward list**\n` +
                        `Show active rewards and multipliers.`
                },
                {
                    name: '📊 Leaderboard', value:
                        `**/leaderboard deploy** \`channel\` \`[scope]\`\n` +
                        `Create a live leaderboard.\n` +
                        `• \`scope\`: \`global\` (Server) or \`local\` (Channel).`
                }
            )
            .setFooter({ text: 'Image Saver Bot' });

        await interaction.reply({ embeds: [embed] });
    },
};

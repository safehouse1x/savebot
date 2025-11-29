const { SlashCommandBuilder } = require('discord.js');
const storage = require('../utils/storage');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('autosave')
        .setDescription('Manage autosave configurations')
        .addSubcommand(sub =>
            sub.setName('set')
                .setDescription('Set autosave trigger')
                .addStringOption(opt =>
                    opt.setName('type')
                        .setDescription('Trigger type')
                        .setRequired(true)
                        .addChoices(
                            { name: 'Time (Minutes)', value: 'time' },
                            { name: 'Count (Items)', value: 'count' }
                        ))
                .addChannelOption(opt => opt.setName('source').setDescription('Source Channel').setRequired(true))
                .addChannelOption(opt => opt.setName('destination').setDescription('Destination Channel').setRequired(true))
                .addIntegerOption(opt => opt.setName('value').setDescription('Interval (min) or Count').setRequired(true))
        )
        .addSubcommand(sub =>
            sub.setName('off')
                .setDescription('Disable autosave for a channel')
                .addChannelOption(opt => opt.setName('source').setDescription('Source Channel').setRequired(true))
        ),
    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();
        const autosave = storage.read(storage.TYPES.AUTOSAVE);

        if (subcommand === 'set') {
            const type = interaction.options.getString('type');
            const source = interaction.options.getChannel('source');
            const dest = interaction.options.getChannel('destination');
            const value = interaction.options.getInteger('value');

            // Validation
            if (type === 'time') {
                if (value < 5 || value > 1440) return interaction.reply('❌ Time must be between 5 and 1440 minutes.');
            } else {
                if (value < 10 || value > 1000) return interaction.reply('❌ Count must be between 10 and 1000 items.');
            }

            autosave[source.id] = {
                type,
                value,
                destId: dest.id,
                lastMessageId: null, // Start fresh
                currentCount: 0,
                lastRun: Date.now()
            };

            storage.write(storage.TYPES.AUTOSAVE, autosave);
            await interaction.reply(`✅ Autosave set for ${source}: **${type} = ${value}** -> ${dest}`);

        } else if (subcommand === 'off') {
            const source = interaction.options.getChannel('source');
            if (autosave[source.id]) {
                delete autosave[source.id];
                storage.write(storage.TYPES.AUTOSAVE, autosave);
                await interaction.reply(`✅ Autosave disabled for ${source}`);
            } else {
                await interaction.reply(`ℹ️ No autosave config found for ${source}`);
            }
        }
    },
};

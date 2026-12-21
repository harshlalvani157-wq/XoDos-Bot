import { loadGuides } from '#lib/guides';
import { ApplyOptions } from '@sapphire/decorators';
import { Command } from '@sapphire/framework';
import { reply } from '@sapphire/plugin-editable-commands';
import {
    ActionRowBuilder,
    EmbedBuilder,
    StringSelectMenuBuilder,
    type ChatInputCommandInteraction,
    type Message
} from 'discord.js';

@ApplyOptions<Command.Options>({
    description: 'Open the interactive XoDos installation & help guide menu',
    aliases: ['guides', 'g']
})
export class GuideCommand extends Command {
    public override async messageRun(message: Message) {
        const payload = await this.buildGuideMenu();
        return reply(message, payload);
    }

    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        const payload = await this.buildGuideMenu();
        return interaction.reply(payload);
    }

    private async buildGuideMenu() {
        const guides = await loadGuides();
        if (!guides.length) {
            return { content: 'No guides are configured yet in `data/guides.json`.' };
        }

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('XoDos Guides')
            .setDescription('Pick an option from the dropdown menu below to view the guide.');

        const menu = new StringSelectMenuBuilder()
            .setCustomId('guide-select')
            .setPlaceholder('Choose a guide...')
            .addOptions(
                guides.map((guide) => ({
                    label: guide.label.slice(0, 100),
                    value: guide.id.slice(0, 100),
                    ...(guide.description ? { description: guide.description.slice(0, 100) } : {})
                }))
            );

        const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);
        return { embeds: [embed], components: [row] };
    }

    public override registerApplicationCommands(registry: Command.Registry) {
        registry.registerChatInputCommand((builder) =>
            builder
                .setName(this.name)
                .setDescription(this.description)
        );
    }
}

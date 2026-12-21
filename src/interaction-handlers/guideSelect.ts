import { formatGuideContent, loadGuides } from '#lib/guides';
import { ApplyOptions } from '@sapphire/decorators';
import { InteractionHandler, InteractionHandlerTypes } from '@sapphire/framework';
import { EmbedBuilder, MessageFlags, type StringSelectMenuInteraction } from 'discord.js';

@ApplyOptions<InteractionHandler.Options>({
    interactionHandlerType: InteractionHandlerTypes.SelectMenu
})
export class GuideSelectHandler extends InteractionHandler {
    public override parse(interaction: StringSelectMenuInteraction) {
        return interaction.customId === 'guide-select' ? this.some() : this.none();
    }

    public override async run(interaction: StringSelectMenuInteraction) {
        const selectedId = interaction.values[0];
        const guides = await loadGuides();
        const guide = guides.find((item) => item.id === selectedId);

        if (!guide) {
            await interaction.reply({
                content: 'That guide is no longer available.',
                flags: MessageFlags.Ephemeral
            });
            return;
        }

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle(guide.label)
            .setDescription(formatGuideContent(guide).slice(0, 4096));

        await interaction.update({ embeds: [embed] });
    }
}

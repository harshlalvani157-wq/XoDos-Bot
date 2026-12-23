import { formatGuideContent, loadGuides } from '#lib/guides';
import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import { reply } from '@sapphire/plugin-editable-commands';
import { EmbedBuilder, type ChatInputCommandInteraction, type Message } from 'discord.js';

const VERSION_TO_GUIDE_ID: Record<string, string> = {
    ark: 'install-xodos-ark',
    re: 'install-xodos-re',
    '6.0.0': 'install-xodos-6-0-0'
};

@ApplyOptions<Command.Options>({
    description: 'Show XoDos installation steps (defaults to XoDos-Ark)',
    aliases: ['i']
})
export class InstallCommand extends Command {
    public override async messageRun(message: Message, args: Args) {
        const versionArg = (await args.pick('string').catch(() => 'ark')).toLowerCase();
        const payload = await this.buildInstallReply(versionArg);
        return reply(message, payload);
    }

    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        const version = (interaction.options.getString('version') ?? 'ark').toLowerCase();
        const payload = await this.buildInstallReply(version);
        return interaction.reply(payload);
    }

    private async buildInstallReply(version: string) {
        const guideId = VERSION_TO_GUIDE_ID[version] ?? VERSION_TO_GUIDE_ID.ark;
        const guides = await loadGuides();
        const guide = guides.find((item) => item.id === guideId);

        if (!guide) {
            return { content: 'Installation guide not found in `data/guides.json`.' };
        }

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle(guide.label)
            .setDescription(formatGuideContent(guide).slice(0, 4096));

        return { embeds: [embed] };
    }

    public override registerApplicationCommands(registry: Command.Registry) {
        registry.registerChatInputCommand((builder) =>
            builder
                .setName(this.name)
                .setDescription(this.description)
                .addStringOption((option) =>
                    option
                        .setName('version')
                        .setDescription('Which XoDos version to install (defaults to Ark)')
                        .setRequired(false)
                        .addChoices(
                            { name: 'Ark (Default)', value: 'ark' },
                            { name: 'Re', value: 're' },
                            { name: '6.0.0', value: '6.0.0' }
                        )
                )
        );
    }
}

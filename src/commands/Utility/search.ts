import { Args, Command } from '@sapphire/framework';
import { ApplyOptions } from '@sapphire/decorators';
import { EmbedBuilder, type ChatInputCommandInteraction, type Message } from 'discord.js';
import { searchPackages } from '#lib/pkg';
import { reply } from '@sapphire/plugin-editable-commands';

@ApplyOptions<Command.Options>({
    description: 'Search for packages in the XoDos repositories',
    aliases: ['pkgsearch', 'apt-search']
})
export class SearchCommand extends Command {
    public override async messageRun(message: Message<true>, args: Args) {
        const query = await args.rest('string');
        const embed = await this.buildEmbed(query);
        return reply(message, { embeds: [embed] });
    }

    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        const query = interaction.options.getString('query', true);
        const repo = interaction.options.getString('repo') ?? undefined;

        const embed = await this.buildEmbed(query, repo);
        return interaction.reply({ embeds: [embed] });
    }

    private async buildEmbed(query: string, repo?: string) {
        const results = await searchPackages(query, repo, 15);

        if (!results.length) {
            throw `No packages found matching \`${query}\`${repo ? ` in \`${repo}\`` : ''}.`;
        }

        const lines = results.map((pkg) => {
            const firstLine = pkg.description.split('\n')[0] ?? '';
            const shortDesc = firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
            return `• **${pkg.name}** (\`${pkg.version}\`, *${pkg.repo}*) — ${shortDesc}`;
        });

        return new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle(`Package search for '${query}'`)
            .setDescription(lines.join('\n'))
            .setFooter({ text: `XoDos Packages • Showing ${results.length} result${results.length === 1 ? '' : 's'}` });
    }

    public override registerApplicationCommands(registry: Command.Registry) {
        registry.registerChatInputCommand((builder) =>
            builder
                .setName(this.name)
                .setDescription(this.description)
                .addStringOption((option) =>
                    option
                        .setName('query')
                        .setDescription('Package name or description keyword')
                        .setRequired(true)
                )
                .addStringOption((option) =>
                    option
                        .setName('repo')
                        .setDescription('Optional repository filter')
                        .setRequired(false)
                )
        );
    }
}

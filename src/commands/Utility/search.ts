import { Args, Command } from '@sapphire/framework';
import { ApplyOptions } from '@sapphire/decorators';
import { EmbedBuilder, type ChatInputCommandInteraction, type Message } from 'discord.js';
import { getRepoChoices, searchPackages } from '#lib/pkg';

const repoChoices = await getRepoChoices();
import { reply } from '@sapphire/plugin-editable-commands';

@ApplyOptions<Command.Options>({
    description: 'Search for packages in the XoDos repositories',
    aliases: ['pkgsearch', 'apt-search']
})
export class SearchCommand extends Command {
    public override async messageRun(message: Message<true>, args: Args) {
        const query = await args.rest('string');
        const payload = await this.buildReply(query);
        return reply(message, payload);
    }

    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        const query = interaction.options.getString('query', true);
        const repo = interaction.options.getString('repo') ?? undefined;

        await interaction.deferReply();
        const payload = await this.buildReply(query, repo);
        return interaction.editReply(payload);
    }

    private async buildReply(query: string, repo?: string) {
        const results = await searchPackages(query, repo, 15);

        if (!results.length) {
            return { content: `No packages found matching \`${query}\`${repo ? ` in \`${repo}\`` : ''}.` };
        }

        const lines = results.map((pkg) => {
            const firstLine = pkg.description.split('\n')[0] ?? '';
            const shortDesc = firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
            return `• **${pkg.name}** (\`${pkg.version}\`, *${pkg.repo}*) — ${shortDesc}`;
        });

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle(`Package search for '${query}'`)
            .setDescription(lines.join('\n').slice(0, 4096))
            .setFooter({ text: `XoDos Packages • Showing ${results.length} result${results.length === 1 ? '' : 's'}` });

        return { embeds: [embed] };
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
                        .addChoices(...repoChoices)
                )
        );
    }
}

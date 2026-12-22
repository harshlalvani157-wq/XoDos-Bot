# XoDos Bot — Complete Guide to Commands, Tags & Dropdown Menus

This guide explains every way to add new commands, tags, and interactive dropdown menus to your bot—from **zero-coding JSON edits** to **coding your own TypeScript commands manually**.

---

## Quick Map: Where Everything Lives

| What you want to change | File to edit | Coding needed? |
| :--- | :--- | :--- |
| Add extra `/commands` (text reply) | `data/slash-commands.json` | No |
| Add/edit options inside `/guide` menu | `data/guides.json` | No |
| Add/edit `!tag` & `/tag` entries | `data/tags.json` | No |
| Create a custom coded `!` or `/` command | `src/commands/General/<name>.ts` | Yes (TypeScript) |
| Create a new dropdown menu command like `/guide` | `src/commands/General/<name>.ts` + `src/interaction-handlers/<handler>.ts` | Yes (TypeScript) |

---

## 1. Easy No-Code Way: Custom `/` Slash Commands (`data/slash-commands.json`)

The file `src/commands/General/customSlash.ts` automatically reads `data/slash-commands.json` and registers every entry as a real `/` command on Discord.

### Steps:
1. Open `data/slash-commands.json`.
2. Add your commands inside `[ ... ]` (if it's `[]`, replace `[]` with your list):

```json
[
  {
    "name": "discord",
    "description": "Get our Discord invite link",
    "reply": "Join our server: https://discord.gg/your-invite"
  },
  {
    "name": "download",
    "description": "Get the latest XoDos download steps",
    "reply": [
      "**Download XoDos**",
      "1. Go to our GitHub releases page.",
      "2. Install the APK and run `apt update`."
    ],
    "ephemeral": true
  }
]
```

### Rules for `data/slash-commands.json`:
- **`name`**: lowercase letters, numbers, `-`, or `_` only (no spaces, max 32 chars).
- **`description`**: short description shown in Discord's `/` menu (max 100 chars).
- **`reply`**: a single string `"..."` or an array of lines `["line 1", "line 2"]`.
- **`ephemeral`** *(optional)*: set `true` if only the person who ran `/command` should see the reply.
- Push to GitHub → Wispbyte pulls, builds, and restarts → reopen Discord if `/` doesn't show the new command right away.

---

## 2. Easy No-Code Way: Add Options to the `/guide` Dropdown Menu (`data/guides.json`)

`/guide` (`src/commands/General/guide.ts` + `src/interaction-handlers/guideSelect.ts`) reads `data/guides.json` **live** every time someone uses `/guide`.

### Steps:
1. Open `data/guides.json`.
2. Add a new object inside `[ ... ]` (remember a comma `,` after the previous `}`):

```json
  {
    "id": "wine-setup",
    "label": "Wine Setup",
    "description": "How to set up Wine in XoDos",
    "content": [
      "**Wine Setup**",
      "1. First step...",
      "2. Second step..."
    ]
  }
```

### Rules for `data/guides.json`:
- **`id`**: unique short ID (no spaces, max 100 chars).
- **`label`**: title shown in the dropdown menu (Discord allows up to **25** options per dropdown).
- **`description`**: small subtitle under the title.
- **`content`**: message shown when a user picks this option (string or array of lines).

---

## 3. Adding Tags (`data/tags.json`)

Tags are used with `!tag <name>` (or `!t <name>`) and `/tag`.

### Steps:
1. Open `data/tags.json`.
2. Add a new tag block inside `[ ... ]` (put a comma `,` after the previous `}`):

```json
  {
    "name": "wine",
    "aliases": ["box64", "windows"],
    "content": [
      "**Wine & Box64 Guide**",
      "1. Install the required packages...",
      "2. Launch from X11."
    ]
  }
```

3. Save/push the file, then run **`!reloadtags`** (or **`!rt`**) in Discord (requires your User ID in `ADMINS=` in `.env`). Tags reload **instantly** without restarting the bot!

---

## 4. Traditional / Hardcoded Way: Writing Your Own Command in `src/commands/`

Use this when you want full control in TypeScript (custom logic, embeds, arguments, API calls, etc.). Sapphire automatically loads any `.ts` file inside `src/commands/`.

### Step 1: Real Example — Creating `/download` (`src/commands/General/download.ts`)
*(Notice how the **filename** `download.ts` automatically becomes the command name `/download` and `!download`!)*

```ts
import { ApplyOptions } from '@sapphire/decorators';
import { Command } from '@sapphire/framework';
import { reply } from '@sapphire/plugin-editable-commands';
import type { ChatInputCommandInteraction, Message } from 'discord.js';

const MESSAGE = [
    '**Download XoDos**',
    '• Latest APK: https://github.com/xodiosx/XoDos-Ark/releases/latest',
    '• After installing, run `apt update` inside the app.'
].join('\n');

@ApplyOptions<Command.Options>({
    description: 'Get XoDos download links', // Shown in / menu and !help
    aliases: ['dl', 'apk']                  // Short forms: !dl or !apk
})
export class DownloadCommand extends Command {
    // Runs when someone types !download (or !dl / !apk)
    public override async messageRun(message: Message) {
        return reply(message, MESSAGE);
    }

    // Runs when someone uses /download
    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        return interaction.reply(MESSAGE);
    }

    // Registers /download with Discord
    public override registerApplicationCommands(registry: Command.Registry) {
        registry.registerChatInputCommand((builder) =>
            builder
                .setName(this.name)
                .setDescription(this.description)
        );
    }
}
```

### What to change when you make your own command:
For example, if you want **`/rules-info`** instead of `/download`:
1. **File name:** `src/commands/General/download.ts` → `src/commands/General/rules-info.ts` *(Sapphire uses the file name as the command name—keep it lowercase with no spaces)*.
2. **Class name:** `DownloadCommand` → `RulesInfoCommand` *(must be unique across your project)*.
3. **`description`:** Change `'Get XoDos download links'` to your command's short description.
4. **`aliases`:** Change `['dl', 'apk']` to your `!` short forms (or remove the line if you don't want aliases).
5. **`MESSAGE`:** Change the text inside `MESSAGE` to whatever you want the bot to reply.
*(Tip: if you ONLY want a `/command` and don't want `!command`, simply delete `messageRun` and `aliases`!)*

### Step 2: Build, Test & Push
```bash
pnpm run build
pnpm test
```
Then commit and push to GitHub—Wispbyte will pull, compile (`tsc`), and restart!

---

## 5. Coding Your Own Interactive Dropdown Menu Command Manually (Like `/guide`)

If you want to build a brand-new menu command (for example `/tools`) from scratch in TypeScript, you need **2 files**:
1. **Command file** (`src/commands/General/tools.ts`) — sends the embed + dropdown menu with a unique `customId`.
2. **Interaction handler** (`src/interaction-handlers/toolsSelect.ts`) — listens for that `customId` when a user picks an item.

### Step 1: Create the Command (`src/commands/General/tools.ts`)

```ts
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
    description: 'Open the XoDos tools menu'
})
export class ToolsCommand extends Command {
    public override async messageRun(message: Message) {
        return reply(message, this.buildMenu());
    }

    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        return interaction.reply(this.buildMenu());
    }

    private buildMenu() {
        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('XoDos Tools')
            .setDescription('Pick a tool from the menu below.');

        const menu = new StringSelectMenuBuilder()
            .setCustomId('tools-select') // MUST match the handler below!
            .setPlaceholder('Choose a tool...')
            .addOptions(
                {
                    label: 'Box64',
                    description: 'Run x86_64 Linux apps on Android',
                    value: 'box64'
                },
                {
                    label: 'Wine',
                    description: 'Run Windows apps & games',
                    value: 'wine'
                },
                {
                    label: 'Turnip Driver',
                    description: 'Vulkan GPU driver for Adreno',
                    value: 'turnip'
                }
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
```

### Step 2: Create the Dropdown Handler (`src/interaction-handlers/toolsSelect.ts`)

```ts
import { ApplyOptions } from '@sapphire/decorators';
import { InteractionHandler, InteractionHandlerTypes } from '@sapphire/framework';
import { EmbedBuilder, type StringSelectMenuInteraction } from 'discord.js';

const RESPONSES: Record<string, { title: string; text: string }> = {
    box64: {
        title: 'Box64',
        text: 'Install with `pkg install box64` to run x86_64 Linux binaries.'
    },
    wine: {
        title: 'Wine',
        text: 'Install Wine inside XoDos to run Windows `.exe` apps and games.'
    },
    turnip: {
        title: 'Turnip Driver',
        text: 'Use Turnip + Zink for hardware-accelerated Vulkan on Snapdragon Adreno GPUs.'
    }
};

@ApplyOptions<InteractionHandler.Options>({
    interactionHandlerType: InteractionHandlerTypes.SelectMenu
})
export class ToolsSelectHandler extends InteractionHandler {
    public override parse(interaction: StringSelectMenuInteraction) {
        // Must match setCustomId('tools-select') from tools.ts
        return interaction.customId === 'tools-select' ? this.some() : this.none();
    }

    public override async run(interaction: StringSelectMenuInteraction) {
        const picked = RESPONSES[interaction.values[0] ?? ''];
        if (!picked) return;

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle(picked.title)
            .setDescription(picked.text);

        // Updates the existing message with the chosen option
        await interaction.update({ embeds: [embed] });
    }
}
```

### Step 3: How to Add, Edit, or Remove Options in Your Coded Menu
Whenever you want to change or add a new option to a hardcoded menu like `/tools`:

1. **In `src/commands/General/tools.ts`** — add or edit the item inside `.addOptions(...)`:
   ```ts
   {
       label: 'VirGL',
       description: 'OpenGL acceleration for non-Adreno GPUs',
       value: 'virgl' // MUST match the key in toolsSelect.ts!
   }
   ```
2. **In `src/interaction-handlers/toolsSelect.ts`** — add or edit the matching entry in `RESPONSES` using the exact same `value` (`'virgl'`):
   ```ts
   virgl: {
       title: 'VirGL',
       text: 'Start VirGL server in XoDos X11 settings for OpenGL acceleration.'
   }
   ```
3. *(To **remove** an option, delete it from both `addOptions(...)` and `RESPONSES`.)*

### What to change if you want a brand-new menu command (e.g. `/support` instead of `/tools`):
1. **Command file:** Name it `src/commands/General/support.ts` and rename `ToolsCommand` → `SupportCommand`.
2. **Handler file:** Name it `src/interaction-handlers/supportSelect.ts` and rename `ToolsSelectHandler` → `SupportSelectHandler`.
3. **Unique `customId`:** Change `'tools-select'` to `'support-select'` in **both** files (`setCustomId('support-select')` in `support.ts` AND `interaction.customId === 'support-select'` in `supportSelect.ts`). *(Never reuse the same `customId` across two different menus!)*
4. **Menu items:** Replace the items in `addOptions(...)` and `RESPONSES` with your new options.

### Step 4: Build, Test & Push
Run `pnpm run build && pnpm test`, then commit and push to GitHub so Wispbyte deploys your updated menu command!

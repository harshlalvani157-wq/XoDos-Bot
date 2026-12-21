import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

export interface GuideItem {
    id: string;
    label: string;
    description?: string;
    content: string | string[];
}

export async function loadGuides(): Promise<GuideItem[]> {
    if (!existsSync('data/guides.json')) {
        return [];
    }

    const raw = await readFile('data/guides.json', 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed
        .filter((entry): entry is GuideItem => {
            if (!entry || typeof entry !== 'object') return false;
            const item = entry as Partial<GuideItem>;
            return (
                typeof item.id === 'string' &&
                item.id.length > 0 &&
                typeof item.label === 'string' &&
                item.label.length > 0 &&
                (typeof item.content === 'string' || Array.isArray(item.content))
            );
        })
        .slice(0, 25);
}

export function formatGuideContent(guide: GuideItem): string {
    return Array.isArray(guide.content) ? guide.content.join('\n') : guide.content;
}

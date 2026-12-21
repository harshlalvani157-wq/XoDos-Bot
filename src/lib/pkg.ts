import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

export interface RepoDefinition {
    name: string;
    folder: string;
    suite: string;
    components: string[];
}

export interface ReposConfig {
    baseUrl: string;
    arch: string;
    cacheTtlMinutes?: number;
    repos: RepoDefinition[];
}

export interface PackageInfo {
    name: string;
    version: string;
    description: string;
    size: number;
    installedSize: number;
    depends: string | undefined;
    homepage: string | undefined;
    maintainer: string | undefined;
    filename: string;
    repo: string;
    folder: string;
    component: string;
    downloadUrl: string;
}

interface CacheState {
    byName: Map<string, PackageInfo[]>;
    allNames: string[];
    repoNames: string[];
    lastUpdated: number;
}

const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
let cache: CacheState | null = null;
let refreshInFlight: Promise<CacheState> | null = null;

export async function loadReposConfig(): Promise<ReposConfig> {
    const raw = await readFile('data/repos.json', 'utf8');
    return JSON.parse(raw) as ReposConfig;
}

/**
 * Return Discord slash-command choice objects for all configured repositories.
 */
export async function getRepoChoices(): Promise<Array<{ name: string; value: string }>> {
    const config = await loadReposConfig();
    return config.repos.slice(0, 25).map((repo) => ({
        name: repo.name,
        value: repo.name
    }));
}

/**
 * Parse a Debian control `Packages` file into a list of raw field maps.
 * Fields are `Key: value`; lines starting with a space or tab continue the previous field;
 * entries are separated by blank lines.
 */
export function parseDebianControl(index: string): Map<string, string>[] {
    const entries: Map<string, string>[] = [];
    const normalized = index.replace(/\r\n/g, '\n').trim();
    if (!normalized) return entries;

    for (const paragraph of normalized.split(/\n\s*\n/)) {
        const fields = new Map<string, string>();
        let currentKey: string | null = null;

        for (const line of paragraph.split('\n')) {
            if (!line) continue;

            if ((line.startsWith(' ') || line.startsWith('\t')) && currentKey) {
                const prev = fields.get(currentKey) ?? '';
                const continuation = line.slice(1);
                const text = continuation === '.' ? '' : continuation;
                fields.set(currentKey, prev ? `${prev}\n${text}` : text);
                continue;
            }

            const separator = line.indexOf(':');
            if (separator === -1) {
                currentKey = null;
                continue;
            }

            const key = line.slice(0, separator).trim();
            const value = line.slice(separator + 1).trim();
            currentKey = key;
            fields.set(key, value);
        }

        if (fields.size > 0) {
            entries.push(fields);
        }
    }

    return entries;
}

export function parsePackagesIndex(
    index: string,
    meta: { baseUrl: string; repoName: string; folder: string; component: string }
): PackageInfo[] {
    const parsed: PackageInfo[] = [];

    for (const fields of parseDebianControl(index)) {
        const name = fields.get('Package');
        const filename = fields.get('Filename');
        if (!name || !filename) continue;

        const base = meta.baseUrl.replace(/\/+$/, '');
        const cleanFile = filename.replace(/^\/+/, '');
        const repoLabel = meta.component && meta.component !== 'main' && meta.component !== 'stable'
            ? `${meta.repoName}/${meta.component}`
            : meta.repoName;

        parsed.push({
            name,
            version: fields.get('Version') ?? 'unknown',
            description: fields.get('Description') ?? 'No description provided.',
            size: Number(fields.get('Size')) || 0,
            installedSize: Number(fields.get('Installed-Size')) || 0,
            depends: fields.get('Depends'),
            homepage: fields.get('Homepage'),
            maintainer: fields.get('Maintainer'),
            filename: cleanFile,
            repo: repoLabel,
            folder: meta.folder,
            component: meta.component,
            downloadUrl: `${base}/${meta.folder}/${cleanFile}`
        });
    }

    return parsed;
}

async function fetchIndexText(url: string): Promise<string> {
    const response = await fetch(url, { redirect: 'follow' });
    if (response.ok) {
        return response.text();
    }

    if (response.status === 404) {
        const gzResponse = await fetch(`${url}.gz`, { redirect: 'follow' });
        if (gzResponse.ok) {
            const buf = Buffer.from(await gzResponse.arrayBuffer());
            return gunzipSync(buf).toString('utf8');
        }
    }

    throw new Error(`HTTP ${response.status} ${response.statusText} for ${url}`);
}

async function refreshPackages(): Promise<CacheState> {
    const config = await loadReposConfig();
    const baseUrl = config.baseUrl.replace(/\/+$/, '');
    const arch = config.arch || 'aarch64';

    const tasks: Array<{
        repo: RepoDefinition;
        component: string;
        url: string;
    }> = [];

    for (const repo of config.repos) {
        for (const component of repo.components) {
            const url = `${baseUrl}/${repo.folder}/dists/${repo.suite}/${component}/binary-${arch}/Packages`;
            tasks.push({ repo, component, url });
        }
    }

    const results = await Promise.allSettled(
        tasks.map(async (task) => {
            const text = await fetchIndexText(task.url);
            return parsePackagesIndex(text, {
                baseUrl,
                repoName: task.repo.name,
                folder: task.repo.folder,
                component: task.component
            });
        })
    );

    const byName = new Map<string, PackageInfo[]>();
    const repoNamesSet = new Set<string>(config.repos.map((r) => r.name));
    let successCount = 0;

    for (let i = 0; i < results.length; i++) {
        const result = results[i]!;
        const task = tasks[i]!;
        if (result.status === 'rejected') {
            console.warn(`[packages] Failed to fetch ${task.repo.name}/${task.component}: ${String(result.reason)}`);
            continue;
        }

        successCount++;
        for (const pkg of result.value) {
            repoNamesSet.add(pkg.repo);
            const key = pkg.name.toLowerCase();
            const list = byName.get(key) ?? [];
            list.push(pkg);
            byName.set(key, list);
        }
    }

    if (successCount === 0 && cache) {
        console.warn('[packages] All repository refreshes failed; keeping cached package data.');
        return cache;
    }

    if (successCount === 0 && !cache) {
        throw new Error('Failed to fetch any package repository indexes.');
    }

    const allNames = Array.from(byName.values()).map((list) => list[0]!.name);
    allNames.sort((a, b) => a.localeCompare(b));

    cache = {
        byName,
        allNames,
        repoNames: Array.from(repoNamesSet),
        lastUpdated: Date.now()
    };

    return cache;
}

export async function getPackageIndex(): Promise<CacheState> {
    const config = await loadReposConfig().catch(() => null);
    const ttlMs = (config?.cacheTtlMinutes ?? 10) * 60 * 1000 || DEFAULT_CACHE_TTL_MS;

    if (cache && Date.now() - cache.lastUpdated < ttlMs) {
        return cache;
    }

    if (!refreshInFlight) {
        refreshInFlight = refreshPackages().finally(() => {
            refreshInFlight = null;
        });
    }

    try {
        return await refreshInFlight;
    } catch (error) {
        if (cache) {
            console.warn('[packages] Refresh failed; returning stale cache:', error);
            return cache;
        }
        throw error;
    }
}

export async function findPackage(name: string, repoFilter?: string): Promise<PackageInfo[]> {
    const index = await getPackageIndex();
    const matches = index.byName.get(name.toLowerCase()) ?? [];
    if (!repoFilter) return matches;

    const filterLower = repoFilter.toLowerCase();
    return matches.filter(
        (pkg) => pkg.repo.toLowerCase() === filterLower || pkg.folder.toLowerCase() === filterLower
    );
}

export async function searchPackages(query: string, repoFilter?: string, limit = 15): Promise<PackageInfo[]> {
    const index = await getPackageIndex();
    const q = query.toLowerCase().trim();
    if (!q) return [];

    const scored: Array<{ pkg: PackageInfo; score: number }> = [];
    const filterLower = repoFilter?.toLowerCase();

    for (const entries of index.byName.values()) {
        for (const pkg of entries) {
            if (filterLower && pkg.repo.toLowerCase() !== filterLower && pkg.folder.toLowerCase() !== filterLower) {
                continue;
            }

            const nameLower = pkg.name.toLowerCase();
            const descLower = pkg.description.toLowerCase();

            let score = 0;
            if (nameLower === q) score = 100;
            else if (nameLower.startsWith(q)) score = 75;
            else if (nameLower.includes(q)) score = 50;
            else if (descLower.includes(q)) score = 20;

            if (score > 0) {
                scored.push({ pkg, score });
                break; // include first matching repo per package name
            }
        }
    }

    scored.sort((a, b) => b.score - a.score || a.pkg.name.localeCompare(b.pkg.name));
    return scored.slice(0, limit).map((item) => item.pkg);
}

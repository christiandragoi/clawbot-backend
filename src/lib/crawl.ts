import axios from 'axios';
import * as cheerio from 'cheerio';
import type { RawRoleData } from '../types';

/** Regex keyword sets for rail/locomotive relevance scoring */
const RAIL_KEYWORDS = [
    'lokomotive', 'schienenfahrzeug', 'triebfahrzeug', 'instandhaltung',
    'mechatroniker', 'schlosser', 'rail', 'bahn', 'tram', 'fahrzeugtechnik',
    'fahrzeugführer', 'elektriker', 'wartung', 'reparatur', 'werkstatt',
    'triebwagen', 'oberleitungsbus', 'u-bahn', 's-bahn', 'fernverkehr',
    'locomotive', 'maintenance', 'railway', 'rolling stock'
];

const LOCATION_BY = ['münchen', 'munich', 'augsburg', 'nürnberg', 'regensburg', 'ingolstadt', 'bavari', 'bayern'];
const LOCATION_BW = ['stuttgart', 'karlsruhe', 'mannheim', 'freiburg', 'ulm', 'baden', 'württemberg'];

export function scoreRole(title: string, location: string = ''): number {
    const text = (title + ' ' + location).toLowerCase();
    let score = 0;
    for (const kw of RAIL_KEYWORDS) {
        if (text.includes(kw)) score += 15;
    }
    return Math.min(score, 100);
}

export function detectRegion(location: string = ''): 'BY' | 'BW' | 'OTHER' {
    const l = location.toLowerCase();
    if (LOCATION_BY.some((x) => l.includes(x))) return 'BY';
    if (LOCATION_BW.some((x) => l.includes(x))) return 'BW';
    return 'OTHER';
}

export function extractTags(title: string): string[] {
    const text = title.toLowerCase();
    return RAIL_KEYWORDS.filter((k) => text.includes(k));
}

/** Scrape a career page HTML and extract job listings */
export async function scrapeCareerPage(url: string): Promise<RawRoleData[]> {
    try {
        const response = await axios.get(url, {
            timeout: 20000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; ClawbotCrawler/1.0; +https://clawbot.io)',
                'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
            },
        });

        const $ = cheerio.load(response.data as string);
        const domain = new URL(url).hostname;
        const roles: RawRoleData[] = [];

        // Common job listing selectors across career pages
        const selectors = [
            'a[href*="/job"]',
            'a[href*="/stelle"]',
            'a[href*="/career"]',
            'a[href*="/jobs/"]',
            'a[href*="/stellen"]',
            'li.job-item',
            '.job-title',
            '.position-title',
            '[data-job-title]',
            'h2.job',
            'h3.job',
        ];

        const seen = new Set<string>();

        for (const sel of selectors) {
            $(sel).each((_i, el) => {
                const $el = $(el);
                const titleRaw = $el.text().trim() || $el.attr('data-job-title') || '';
                const href = $el.attr('href') || '';

                if (!titleRaw || titleRaw.length < 5 || titleRaw.length > 200) return;
                if (seen.has(titleRaw)) return;
                seen.add(titleRaw);

                let applyUrl = href;
                if (href && !href.startsWith('http')) {
                    try {
                        applyUrl = new URL(href, url).toString();
                    } catch { return; }
                }

                // Try to grab location from nearby elements
                const parent = $el.parent();
                const locationRaw = parent.find('.location, .ort, .standort, [class*="loca"]').first().text().trim() || '';

                roles.push({
                    company_name: domain.replace(/^www\./, '').split('.')[0],
                    company_domain: domain,
                    title: titleRaw,
                    location: locationRaw || undefined,
                    apply_url: applyUrl || url,
                    source_url: url,
                    tags: extractTags(titleRaw),
                });
            });

            if (roles.length > 0) break; // stop trying selectors once we have results
        }

        return roles;
    } catch (err: any) {
        console.warn(`[crawl] Failed to scrape ${url}: ${err.message}`);
        return [];
    }
}

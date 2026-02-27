import axios from 'axios';
import * as cheerio from 'cheerio';
import type { RawRoleData } from '../types';
import { extractTags, detectRegion, scoreRole } from './crawl';

const SERPAPI_KEY = process.env.SERPAPI_KEY;

/** Run a SERP query and extract job postings from results */
export async function searchJobs(query: string, region: string = 'DE'): Promise<RawRoleData[]> {
    if (SERPAPI_KEY) {
        return searchViaSerpApi(query, region);
    } else {
        return searchViaBing(query);
    }
}

async function searchViaSerpApi(q: string, region: string): Promise<RawRoleData[]> {
    try {
        const response = await axios.get('https://serpapi.com/search', {
            params: {
                api_key: SERPAPI_KEY,
                q,
                engine: 'google_jobs',
                gl: 'de',
                hl: 'de',
                location: region === 'BY' ? 'Bavaria, Germany' : region === 'BW' ? 'Baden-Württemberg, Germany' : 'Germany',
            },
            timeout: 15000,
        });

        const jobs = response.data.jobs_results || [];
        return jobs.map((job: any) => ({
            company_name: job.company_name || 'Unknown',
            title: job.title,
            location: job.location,
            apply_url: job.related_links?.[0]?.link || '',
            source_url: `serp://${encodeURIComponent(q)}`,
            source_type: 'serp',
            posted_at: job.detected_extensions?.posted_at,
            tags: extractTags(job.title),
        })) as RawRoleData[];
    } catch (err: any) {
        console.warn(`[serp] SerpAPI error: ${err.message}`);
        return [];
    }
}

/** Fallback: Bing scraping when no API key is configured */
async function searchViaBing(q: string): Promise<RawRoleData[]> {
    try {
        const url = `https://www.bing.com/search?q=${encodeURIComponent(q + ' Stellenangebot')}&setlang=de`;
        const response = await axios.get(url, {
            timeout: 15000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept-Language': 'de-DE,de;q=0.9',
            },
        });

        const $ = cheerio.load(response.data as string);
        const roles: RawRoleData[] = [];

        // Bing job widget results
        $('li.b_algo').each((_i, el) => {
            const $el = $(el);
            const title = $el.find('h2 a').text().trim();
            const href = $el.find('h2 a').attr('href') || '';
            const snippet = $el.find('.b_caption p').text().trim();

            if (!title || title.length < 5) return;

            const score = scoreRole(title, snippet);
            if (score < 10) return; // filter out irrelevant

            roles.push({
                company_name: 'Via Bing SERP',
                title,
                apply_url: href,
                source_url: `serp://${encodeURIComponent(q)}`,
                source_type: 'serp',
                tags: extractTags(title),
            } as RawRoleData);
        });

        return roles;
    } catch (err: any) {
        console.warn(`[serp] Bing scrape error: ${err.message}`);
        return [];
    }
}

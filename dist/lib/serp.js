"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchJobs = searchJobs;
const axios_1 = __importDefault(require("axios"));
const cheerio = __importStar(require("cheerio"));
const crawl_1 = require("./crawl");
const SERPAPI_KEY = process.env.SERPAPI_KEY;
/** Run a SERP query and extract job postings from results */
async function searchJobs(query, region = 'DE') {
    if (SERPAPI_KEY) {
        return searchViaSerpApi(query, region);
    }
    else {
        return searchViaBing(query);
    }
}
async function searchViaSerpApi(q, region) {
    try {
        const response = await axios_1.default.get('https://serpapi.com/search', {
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
        return jobs.map((job) => ({
            company_name: job.company_name || 'Unknown',
            title: job.title,
            location: job.location,
            apply_url: job.related_links?.[0]?.link || '',
            source_url: `serp://${encodeURIComponent(q)}`,
            source_type: 'serp',
            posted_at: job.detected_extensions?.posted_at,
            tags: (0, crawl_1.extractTags)(job.title),
        }));
    }
    catch (err) {
        console.warn(`[serp] SerpAPI error: ${err.message}`);
        return [];
    }
}
/** Fallback: Bing scraping when no API key is configured */
async function searchViaBing(q) {
    try {
        const url = `https://www.bing.com/search?q=${encodeURIComponent(q + ' Stellenangebot')}&setlang=de`;
        const response = await axios_1.default.get(url, {
            timeout: 15000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept-Language': 'de-DE,de;q=0.9',
            },
        });
        const $ = cheerio.load(response.data);
        const roles = [];
        // Bing job widget results
        $('li.b_algo').each((_i, el) => {
            const $el = $(el);
            const title = $el.find('h2 a').text().trim();
            const href = $el.find('h2 a').attr('href') || '';
            const snippet = $el.find('.b_caption p').text().trim();
            if (!title || title.length < 5)
                return;
            const score = (0, crawl_1.scoreRole)(title, snippet);
            if (score < 10)
                return; // filter out irrelevant
            roles.push({
                company_name: 'Via Bing SERP',
                title,
                apply_url: href,
                source_url: `serp://${encodeURIComponent(q)}`,
                source_type: 'serp',
                tags: (0, crawl_1.extractTags)(title),
            });
        });
        return roles;
    }
    catch (err) {
        console.warn(`[serp] Bing scrape error: ${err.message}`);
        return [];
    }
}
//# sourceMappingURL=serp.js.map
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
exports.scoreRole = scoreRole;
exports.detectRegion = detectRegion;
exports.extractTags = extractTags;
exports.scrapeCareerPage = scrapeCareerPage;
const axios_1 = __importDefault(require("axios"));
const cheerio = __importStar(require("cheerio"));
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
function scoreRole(title, location = '') {
    const text = (title + ' ' + location).toLowerCase();
    let score = 0;
    for (const kw of RAIL_KEYWORDS) {
        if (text.includes(kw))
            score += 15;
    }
    return Math.min(score, 100);
}
function detectRegion(location = '') {
    const l = location.toLowerCase();
    if (LOCATION_BY.some((x) => l.includes(x)))
        return 'BY';
    if (LOCATION_BW.some((x) => l.includes(x)))
        return 'BW';
    return 'OTHER';
}
function extractTags(title) {
    const text = title.toLowerCase();
    return RAIL_KEYWORDS.filter((k) => text.includes(k));
}
/** Scrape a career page HTML and extract job listings */
async function scrapeCareerPage(url) {
    try {
        const response = await axios_1.default.get(url, {
            timeout: 20000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; ClawbotCrawler/1.0; +https://clawbot.io)',
                'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
            },
        });
        const $ = cheerio.load(response.data);
        const domain = new URL(url).hostname;
        const roles = [];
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
        const seen = new Set();
        for (const sel of selectors) {
            $(sel).each((_i, el) => {
                const $el = $(el);
                const titleRaw = $el.text().trim() || $el.attr('data-job-title') || '';
                const href = $el.attr('href') || '';
                if (!titleRaw || titleRaw.length < 5 || titleRaw.length > 200)
                    return;
                if (seen.has(titleRaw))
                    return;
                seen.add(titleRaw);
                let applyUrl = href;
                if (href && !href.startsWith('http')) {
                    try {
                        applyUrl = new URL(href, url).toString();
                    }
                    catch {
                        return;
                    }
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
            if (roles.length > 0)
                break; // stop trying selectors once we have results
        }
        return roles;
    }
    catch (err) {
        console.warn(`[crawl] Failed to scrape ${url}: ${err.message}`);
        return [];
    }
}
//# sourceMappingURL=crawl.js.map
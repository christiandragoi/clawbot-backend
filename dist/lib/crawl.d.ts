import type { RawRoleData } from '../types';
export declare function scoreRole(title: string, location?: string): number;
export declare function detectRegion(location?: string): 'BY' | 'BW' | 'OTHER';
export declare function extractTags(title: string): string[];
/** Scrape a career page HTML and extract job listings */
export declare function scrapeCareerPage(url: string): Promise<RawRoleData[]>;
//# sourceMappingURL=crawl.d.ts.map
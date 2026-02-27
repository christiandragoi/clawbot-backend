/** Template renderer — replaces {variable} placeholders */
export declare function renderTemplate(tpl: string, vars: Record<string, string>): string;
/** German email templates for client acquisition */
export declare const clientTemplates: {
    step1: {
        subject: string;
        body: string;
    };
    step2: {
        subject: string;
        body: string;
    };
    step3: {
        subject: string;
        body: string;
    };
};
/** German email templates for candidate outreach */
export declare const candidateTemplates: {
    step1: {
        subject: string;
        body: string;
    };
    step2: {
        subject: string;
        body: string;
    };
};
//# sourceMappingURL=templates.d.ts.map
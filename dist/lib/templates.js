"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.candidateTemplates = exports.clientTemplates = void 0;
exports.renderTemplate = renderTemplate;
/** Template renderer — replaces {variable} placeholders */
function renderTemplate(tpl, vars) {
    return tpl.replace(/\{(\w+)\}/g, (_match, key) => vars[key] ?? '');
}
/** German email templates for client acquisition */
exports.clientTemplates = {
    step1: {
        subject: 'Lokführer & Fahrzeugtechniker für {company} — kurzfristig verfügbar',
        body: `Guten Tag,

ich kontaktiere Sie, weil wir derzeit qualifizierte Lokomotive-Techniker und Mechatroniker für Schienenfahrzeuge für Unternehmen in {region} vermitteln.

Wir können kurzfristig folgende Profile liefern:
• Mechatroniker für Schienenfahrzeuge (ICE, Lok, Triebwagen)
• Schlosser / Instandhalter für Schienenfahrzeuge
• Triebfahrzeugführer (TFzF) mit gültiger Fahrberechtigung

Haben Sie aktuell Bedarf? Ein kurzes Feedback würde mir sehr helfen.

Mit freundlichen Grüßen`,
    },
    step2: {
        subject: 'RE: Lokführer für {company} — kurze Nachfrage',
        body: `Guten Tag,

ich hatte Ihnen vor einigen Tagen geschrieben bezüglich Personal für die Schienenfahrzeugwartung.

Falls Sie derzeit keinen aktuten Bedarf haben, würde ich gerne für die Zukunft in Kontakt bleiben. Darf ich Sie bei konkretem Bedarf erneut kontaktieren?

Besten Dank für Ihr kurzes Feedback.

Mit freundlichen Grüßen`,
    },
    step3: {
        subject: 'Letzte Nachfrage: Schienenfahrzeug-Techniker für {company}',
        body: `Guten Tag,

dies ist meine letzte Nachricht zu diesem Thema. Wenn aktuell kein Bedarf besteht, verstehe ich das selbstverständlich.

Sollte sich in Zukunft Bedarf ergeben, freue ich mich über Ihre Kontaktaufnahme.

Mit freundlichen Grüßen`,
    },
};
/** German email templates for candidate outreach */
exports.candidateTemplates = {
    step1: {
        subject: 'Kurze Frage: Interesse an Position als {title} in {location}?',
        body: `Hallo {name},

ich bin auf Ihr Profil aufmerksam geworden und glaube, dass eine Position als {title} bei einem unserer Kunden in {location} gut zu Ihren Kenntnissen passen könnte.

Haben Sie Interesse an einem kurzen Austausch? Ich erkläre Ihnen gerne in 5 Minuten, worum es geht.

Mit freundlichen Grüßen`,
    },
    step2: {
        subject: 'RE: Interesse an {title}?',
        body: `Hallo {name},

ich hatte mich letzte Woche bei Ihnen gemeldet. Falls es zeitlich unpassend war, kein Problem — ich frage einfach kurz nach.

Die Position wäre in {location} und bietet interessante Perspektiven im Schienenfahrzeugbereich.

Haben Sie 5 Minuten für ein kurzes Gespräch?

Mit freundlichen Grüßen`,
    },
};
//# sourceMappingURL=templates.js.map
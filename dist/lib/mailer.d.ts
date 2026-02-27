export interface SendMailOptions {
    to: string;
    subject: string;
    text: string;
    html?: string;
    inReplyTo?: string;
    references?: string;
    messageId?: string;
}
export declare function sendMail(opts: SendMailOptions): Promise<{
    messageId: string;
}>;
//# sourceMappingURL=mailer.d.ts.map
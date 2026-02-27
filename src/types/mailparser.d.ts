// src/types/mailparser.d.ts
declare module 'mailparser' {
  import { Readable } from 'stream';

  export interface AddressObject {
    name: string;
    address: string;
    text?: string;
  }

  export interface ParsedMail {
    messageId: string | null;
    inReplyTo: string | null;
    from?: AddressObject | AddressObject[];
    to?: AddressObject | AddressObject[];
    cc?: AddressObject | AddressObject[];
    bcc?: AddressObject | AddressObject[];
    subject: string;
    text: string;
    html: string;
    date: Date | null;
    attachments: any[];
  }

  export function simpleParser(
    source: Buffer | string | Readable,
    options?: any
  ): Promise<ParsedMail>;
}
import { plainAssistantReply } from './assistant-replies';

/** Everything the demo chat says in its own voice. English is the key; the language files carry the rest. */
export const DEMO_CHAT_COPY = {
  name: 'Groundwork Agent',
  label: 'This is a simulation using sample data. It is not connected to WhatsApp.',
  who: 'A client writes on WhatsApp. The Agent answers for your company.',
  online: 'Online',
  typing: 'Typing',
  placeholder: 'Type a message',
  send: 'Send message',
  starters: 'Try one of these',
  yes: 'Yes, go ahead',
  no: 'Not now',
  seeRequest: 'See it in To approve',
  errorTitle: 'That message did not go through.',
  retry: 'Try again',
  demoOnly: 'This chat is only available in the demo.',
  demoOnlyLink: 'Try the demo',
  delivered: 'Delivered',
  read: 'Read',
  windowLabel: 'Chat with Groundwork Agent',
} as const;

/** Messages a client might send. The Agent asks for anything they leave out. */
export const DEMO_CHAT_STARTERS = [
  'Book a visit for Al Barsha villa',
  'The AC is not cooling at Warehouse 9',
] as const;

/** What the Agent says to the client in the WhatsApp preview (lib/services/whatsapp-preview.ts). */
export const PREVIEW_WORDS = {
  askSite: 'Which place is this for? Send the building or villa and the area.',
  askProblem: 'What is the problem?',
  askTime: 'When is a good time for the visit?',
  askSend: 'Shall I send this request to the team?',
  sent: 'Sent. Your request is with the team, and they will confirm the visit.',
  notSent: 'No problem. Nothing was sent.',
  site: 'Site',
  problem: 'Problem',
  time: 'Best time for the visit',
} as const;

/** Every English sentence the screen can show, in one list for the language files and the tests. */
export const DEMO_CHAT_WORDS: string[] = [...Object.values(DEMO_CHAT_COPY), ...DEMO_CHAT_STARTERS, ...Object.values(PREVIEW_WORDS)];

const CANDIDATE = /\+?\(?\d[\d\s()\-–.]{6,}\d/g;
const DATE_LIKE = /^\d{1,4}[.\-–]\d{1,2}[.\-–]\d{1,4}$/;
/** The demo never shows a phone number, whoever typed it or whatever the reply contained. */
export function hidePhoneNumbers(text: string): string {
  return text.replace(CANDIDATE, found => {
    const digits = found.replace(/\D/g, '').length;
    if (digits < 8 || DATE_LIKE.test(found.trim())) return found;
    return '(number hidden)';
  });
}

/** A reply as it appears in a chat bubble: plain words, no dashes, no phone numbers. */
export function chatText(text: string, client = false): string {
  return plainAssistantReply(hidePhoneNumbers(text), client).replace(/[–—]/g, ',').trim();
}

export function chatTime(date: Date, language: string): string {
  try { return new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(date); }
  catch { return new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' }).format(date); }
}

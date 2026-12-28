export type CommentVisibility='internal'|'client';
export function storedCommentVisibility(storage:Pick<Storage,'getItem'>,user:string):CommentVisibility {
 try{return storage.getItem(`comment-visibility:${user}`)==='client'?'client':'internal';}catch{return 'internal';}
}
export function saveCommentVisibility(storage:Pick<Storage,'setItem'>,user:string,value:CommentVisibility){try{storage.setItem(`comment-visibility:${user}`,value);}catch{}}
export function explicitClientComment(text:string){
 // Quoted comment bodies are content, not visibility instructions.
 const instruction=text.replace(/(?:^|\s)(['"`])[\s\S]*?\1(?=\s|$|[.,])/g,' ').replace(/[“‘][\s\S]*?[”’]/g,' ');
 return /(?:client[ -]visible|visible to (?:the )?client|(?:share|send|post)[\s\S]{0,100}(?:with|to|for) (?:the )?client)/i.test(instruction)&&!/(?:not|don’t|don't|never|shouldn’t|shouldn't)[\s\S]{0,30}(?:client[ -]visible|share|send|visible to)/i.test(instruction);
}
const NOTE_REQUEST=/\b(?:add|save|log|record|put|leave|store|attach)\b[^.?!\n]{0,80}\b(?:notes?|comments?)\b|\b(?:write|make) (?:me )?(?:a |an |the |this )?(?:\w+ )?(?:notes?|comments?)\b|\b(?:internal|team|private|job) (?:notes?|comments?)\b|\bas a (?:note|comment)\b|\bwrite (?:this |that |it )?down\b|\b(?:add|save|log|record|store) (?:it|this|that|the (?:draft|message|reply|text))\b|(?:أضف|اضف|سجل|سجّل|احفظ|دوّن|اكتب|أكتب|ضع)[^.؟?!\n]{0,80}(?:ملاحظ|تعليق)|(?:احفظ|سجل|سجّل|دوّن)(?:ه|ها)(?!\p{L})/iu;
const NOTE_REFUSED=/\b(?:do not|don[’']?t|without|never|no need to)\b[^.,;?!\n]*|(?:^|[\s،,])(?:و?لا|بدون|من دون)\s[^.،,؛؟?!\n]*/gi;
const DRAFT_REQUEST=/\b(?:draft|write|compose|prepare|reword|rewrite|word|suggest|give me|help me)\b[^.?!\n]{0,80}\b(?:messages?|reply|response|apology|e?mail|text|sms|letter|answer|note to (?:the |my |our )?(?:client|customer|tenant))\b|\b(?:apologi[sz]e|draft)\b|\b(?:reply|respond|write|say sorry) (?:back )?to (?:the |my |our |this )?(?:client|customer|tenant)\b|(?<!\p{L})(?:اكتب|أكتب|صغ|جهز|جهّز|حضّر|اقترح|أعد صياغة|أعطني|اعطني)(?:\s+لي)?(?!\p{L})[^.؟?!\n]{0,80}(?<!\p{L})(?:ال)?(?:رسال\p{L}*|رد[ً-ْ]*ا?|اعتذار\p{L}*|إيميل|ايميل|بريد\p{L}*|نص[ً-ْ]*ا?|مسود\p{L}*)[ً-ْ]*(?!\p{L})|(?<!\p{L})(?:رد على (?:العميل|الزبون|المستأجر)|اعتذر)(?!\p{L})/iu;
const NOTE_TO_CLIENT=/\b(?:apology|sorry|thank you|thanks) note\b|\bnote to (?:the |my |our )?(?:client|customer|tenant)\b/gi;
const wantsNote=(text:string)=>NOTE_REQUEST.test(text.replace(NOTE_REFUSED,' ').replace(NOTE_TO_CLIENT,' '));
const PICKED_JOB=/^\s*(?:WO|job|(?:ال)?مهمة)\s*#?\s*[\d٠-٩]/iu;
/** The words that asked for a draft, or null when the person did not ask for one or asked to save it as a note.
 * After a question such as which job, these are the words of the earlier request, never the tapped choice. */
export function draftRequest(messages:{role:string;content:string}[]):string|null{
 const last=messages.at(-1),before=messages.at(-2),first=messages.at(-3);
 if(last?.role!=='user'||wantsNote(last.content))return null;
 const asksNow=DRAFT_REQUEST.test(last.content.replace(NOTE_REFUSED,' '));
 if(asksNow&&!PICKED_JOB.test(last.content))return last.content;
 // A short answer to the Agent's own question, such as which job, still belongs to the draft asked for just before.
 if(before?.role==='assistant'&&/[?؟]\s*$/u.test(before.content)&&!/\b(?:note|comment|save)\b|ملاحظ|تعليق|حفظ/i.test(before.content)&&first?.role==='user'&&!wantsNote(first.content)&&DRAFT_REQUEST.test(first.content))return first.content;
 return asksNow?last.content:null;
}
/** The person asked for words to send, and did not ask to save them. The Agent then returns the draft and writes no note on the job. */
export const draftOnly=(messages:{role:string;content:string}[])=>draftRequest(messages)!==null;

import { plainAssistantReply } from './assistant-replies';
import { formatDate } from '../dates';
import { formatInLang } from '../date-lang';
import { formatPhone } from '../countries/rules';

/**
 * The Agent's change card in Modern Standard Arabic. Arabic readers see every line of the card, its bullet notes and
 * its "Why" text in Arabic, built here from fixed words, never by the model. Names and the person's own words stay
 * as written. Same branches as actionSummary in assistant-replies.ts.
 */
type Order = { id: string; order_number: number; title: string; status: string; priority: string; timezone?: string; due_on?: string | null; scheduled_for?: string | null; quote_amount?: number | null };
type Args = Record<string, any>;
const jobHref = (id: string) => `/work-orders/${id}`;

const STATUS: Record<string, string> = { open: 'مفتوحة', scheduled: 'مجدولة', in_progress: 'قيد التنفيذ', waiting_on_parts: 'بانتظار القطع', done: 'تمت', cancelled: 'ملغاة' };
const PRIORITY: Record<string, string> = { low: 'منخفضة', normal: 'عادية', high: 'عالية', urgent: 'عاجلة' };
const OUTCOME: Record<string, string> = { fixed: 'تم الإصلاح', temporary: 'إصلاح مؤقت', needs_part: 'تحتاج إلى قطعة', cant_fix: 'لا يمكن إصلاحها' };
const TRADE: Record<string, string> = { electrical: 'كهرباء', plumbing: 'سباكة', ac: 'تكييف', carpentry: 'نجارة', painting: 'دهان', cleaning: 'تنظيف', general: 'أعمال عامة' };
const EQUIPMENT: Record<string, string> = { ac: 'وحدة تكييف', water_heater: 'سخان ماء', panel: 'لوحة كهرباء', pump: 'مضخة', lift: 'مصعد', generator: 'مولد', other: 'معدات أخرى' };
const ROLE: Record<string, string> = { owner: 'المالك', manager: 'المدير', office: 'موظف المكتب', admin: 'المسؤول', staff: 'المشرف', technician: 'الفني', client: 'مدير المرافق' };
const PAYMENT: Record<string, string> = { to_bill: 'بانتظار الفوترة', contract: 'مشمولة بالعقد', paid: 'مدفوعة' };
const OFF: Record<string, string> = { off: 'يوم إجازة', leave: 'إجازة', sick: 'إجازة مرضية' };
const FIELD: Record<string, string> = { name: 'الاسم', contact_name: 'جهة الاتصال الرئيسية', phone: 'الهاتف', email: 'البريد الإلكتروني', billing_building: 'المبنى', billing_street: 'الشارع', billing_area: 'المنطقة', billing_city: 'المدينة', notes: 'ملاحظات', address: 'العنوان', building: 'اسم المبنى أو رقمه', area: 'المنطقة', access_notes: 'ملاحظات الدخول', contact_phone: 'هاتف جهة الاتصال في الموقع', billing_region: 'الإمارة أو المنطقة', region: 'الإمارة أو المنطقة', country: 'الدولة' };
/** The bullet notes and the Why text for memory changes, matching MEMORY_EFFECT in services/assistant.ts. */
export const MEMORY_EFFECT_AR: Record<string, string> = {
  correct_company_memory: 'الحفظ يزيل الدرس القديم. ينتظر التصحيح الموافقة قبل استخدامه.',
  delete_company_memory: 'لن تستخدم خطة المساعد التالية هذا الدرس.',
  remember_about_me: 'تظهر في صفحة الذاكرة ولا تُستخدم إلا لمساعدتك.',
  forget_about_me: 'تُحذف من صفحة الذاكرة ولن تُستخدم مرة أخرى.',
  set_call_me: 'يناديك المساعد بهذا الاسم من الآن.',
};

const plain = (value: unknown) => plainAssistantReply(String(value ?? ''));
const list = (items: string[]) => items.join('، ');
const date = (value: string, timezone?: string) => formatDate(value, timezone, false, 'ar-AE');
const amount = (value: unknown) => Number(value).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (d: string) => formatInLang(new Date(`${d}T00:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }, 'ar-AE');
export const offSpanAr = (kind: string, from: string, to?: string) => `${OFF[kind] ?? 'إجازة'}، ${!to || to === from ? day(from) : `من ${day(from)} إلى ${day(to)}`}`;
const country = (code: unknown) => { try { return code ? new Intl.DisplayNames(['ar'], { type: 'region' }).of(String(code)) ?? String(code) : 'مثل مساحة العمل'; } catch { return String(code); } };
function fieldValue(key: string, value: unknown) {
  if (key === 'country') return country(value);
  if (value === null || value === undefined || value === '') return 'لا شيء';
  if (key === 'phone' || key === 'contact_phone') return formatPhone(String(value));
  return plain(value);
}

/** Card text for client, site and equipment writes, in Arabic. */
export function recordSummaryAr(tool: string, args: Args, target?: { label: string; record?: Record<string, any> | null }) {
  if (tool === 'add_asset') return `إضافة ${EQUIPMENT[args.kind] ?? 'معدات'} «${plain(args.name)}» في ${plain(target?.label ?? 'هذا الموقع')}`;
  const previous = tool.startsWith('update') ? target?.record : null;
  const lines = Object.entries(args).filter(([key, value]) => !['id', 'client_id'].includes(key) && value !== undefined && !(tool.startsWith('create') && (key === 'name' || value === null)))
    .map(([key, value]) => `${tool.endsWith('site') && key === 'contact_name' ? 'جهة الاتصال في الموقع' : FIELD[key] ?? key}: ${previous ? `من ${fieldValue(key, previous[key])} إلى ${fieldValue(key, value)}` : fieldValue(key, value)}`).join('\n');
  const name = plain(target?.label ?? 'السجل المحدد');
  if (tool === 'create_client') return `إضافة العميل «${plain(args.name)}»${lines ? `\n${lines}` : ''}`;
  if (tool === 'create_site') return `إضافة الموقع «${plain(args.name)}» إلى ${name}${lines ? `\n${lines}` : ''}`;
  return `تحديث ${tool === 'update_site' ? 'الموقع' : 'العميل'} ${name}:\n${lines || 'لا توجد تغييرات'}`;
}

/** Confirmation card text in Arabic. shownTitle gives the job title readers see on the dashboard (sample jobs in Arabic). */
export function actionSummaryAr(tool: string, args: Args, order?: Order | null, target?: string, timezone?: string, shownTitle: (title: string) => string = t => t) {
  const title = (o?: Order | null) => plain(shownTitle(String(o?.title ?? '')));
  const job = (o?: Order | null) => `مهمة #${o?.order_number} ${title(o)}`;
  if (tool === 'add_asset') return recordSummaryAr(tool, args, { label: target ?? 'هذا الموقع' });
  if (tool === 'cancel_visit') return `إلغاء ${job(order)}؟`;
  if (tool === 'reschedule_visit') return `نقل ${job(order)} إلى ${date(args.scheduled_for, order?.timezone)}؟`;
  if (tool === 'fill_onboarding') return 'حفظ إجابات الإعداد هذه؟\n' + Object.entries(args.answers ?? {}).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n');
  if (tool === 'suggest_contact_name') return `حفظ ${target ?? 'جهة الاتصال هذه'} باسم ${args.nickname}؟`;
  if (tool === 'remember_word') return `تذكر هذه الكلمة؟\n${args.phrase} تعني ${target ?? args.means_text ?? args.means_kind}.\n${args.scope === 'company' ? 'كلمات الشركة' : 'كلماتك'}`;
  if (tool === 'forget_word') return `حذف هذه الكلمة؟${target ? '\n' + target : ''}`;
  if (tool === 'correct_company_memory') return `تغيير هذا السطر\n${plain(target ?? '')}\n${plain(args.body)}\n${MEMORY_EFFECT_AR.correct_company_memory}`;
  if (tool === 'delete_company_memory') return `حذف درس الشركة هذا؟\n${plain(target ?? '')}\n${MEMORY_EFFECT_AR.delete_company_memory}`;
  if (tool === 'remember_about_me') return `تذكر هذا عنك؟\n${args.note}`;
  if (tool === 'forget_about_me') return 'نسيان هذه الملاحظة عنك؟';
  if (tool === 'set_call_me') return `مناداتك ${args.name} من الآن؟`;
  if (tool === 'ask_supervisor') return `سؤال مشرفك؟\n${args.question}${args.proposed ? `\nاقتراحي: ${args.proposed}` : ''}`;
  if (tool === 'send_team_message') return `إرسال في مساحة الفريق.\n${plain(args.body)}`;
  if (tool === 'send_message') return `إرسال رسالة إلى ${plain(target ?? 'هذه المحادثة')}.\n${plain(args.body)}${args.photo_ids?.length ? `\nالصور: ${args.photo_ids.length}` : ''}${args.work_order_id ? `\nمن يستطيع قراءتها: ${args.visibility === 'internal' ? 'الفريق فقط' : 'العميل والفريق'}` : ''}`;
  if (tool === 'suggest_job') return `اقتراح ${plain(args.title)} لمراجعة المشرف.\n${plain(args.problem)}`;
  if (tool === 'approve_suggestion') return `الموافقة على ${plain(target ?? 'هذا الاقتراح')} وإنشاء مهمة.${args.overrides ? '\n' + Object.entries(args.overrides).map(([k, v]) => `${FIELD[k] ?? k}: ${plain(v)}`).join('\n') : ''}`;
  if (tool === 'withdraw_request') return `سحب طلبك ${plain(target ?? '')}. لن يراه المكتب بعد الآن.`;
  if (tool === 'decline_suggestion') return `رفض ${plain(target ?? 'هذا الاقتراح')}.\nالسبب: ${plain(args.reason)}`;
  const name = order ? job(order) : plain(target ?? 'الصف المحدد');
  if (tool === 'report_price_change') return `تغيّر السعر: ${name}\n${plain(args.words)}\nيتوقف العمل حتى يوافق العميل على السعر.`;
  if (tool === 'report_client_refused') return `رفض العميل: ${name}\n${plain(args.words)}\nستُغلق الزيارة. يقرر المالك أي رسوم للزيارة.`;
  if (tool === 'send_quote') return `إرسال سعر قدره ${amount(args.amount)} إلى العميل عن ${name}${args.note ? `\n${plain(args.note)}` : ''}\nيوافق العميل عليه أو يرفضه.`;
  if (tool === 'answer_quote') return `${args.decision === 'approved' ? 'الموافقة على' : 'رفض'} سعر ${name}${order?.quote_amount != null ? `: ${amount(order.quote_amount)}` : ''}`;
  if (tool === 'confirm_visit') return `تأكيد موعد الزيارة لـ ${name}${order?.scheduled_for ? `: ${date(order.scheduled_for, order.timezone)}` : ''}`;
  if (tool === 'request_time_off') return `طلب إجازة من مشرفك\n${offSpanAr(args.kind ?? 'off', args.starts_on, args.ends_on)}\nينتظر الطلب حتى يوافق المشرف.`;
  if (tool === 'decide_time_off') return `${args.decision === 'approved' ? 'الموافقة على' : 'رفض'} إجازة ${plain(target ?? 'هذا الشخص')}`;
  if (tool === 'tick_job_step') return `قائمة الخطوات: ${name}\n${plain(args.step)}: ${args.done ? 'تمت' : 'لم تتم'}`;
  if (tool === 'add_job_material') return `المواد المستخدمة: ${name}\nاسم المادة: ${plain(args.name)}\nالكمية: ${args.quantity}${args.note ? `\nملاحظات: ${plain(args.note)}` : ''}`;
  if (tool === 'save_job_report') return `حفظ تقرير العمل لـ ${name}\nكيف انتهت: ${OUTCOME[args.outcome] ?? ''}${args.problem ? `\nالمشكلة: ${plain(args.problem)}` : ''}${args.work ? `\nما قمت به: ${plain(args.work)}` : ''}\n${args.outcome === 'needs_part' ? 'تنتظر المهمة القطعة.' : args.outcome === 'cant_fix' ? 'تبقى المهمة مفتوحة لمشرفك.' : 'تُسجَّل المهمة على أنها تمت.'}`;
  if (tool === 'add_comment') return `إضافة ${args.visibility === 'internal' ? 'ملاحظة داخلية للفريق فقط' : 'تعليق يراه العميل'} إلى ${name}:\n\n${plain(args.body)}`;
  if (tool === 'update_work_order_status') return `نقل ${name}: من ${STATUS[order!.status] ?? order!.status} إلى ${STATUS[args.status] ?? args.status}`;
  if (tool === 'assign_work_order') return `إسناد ${name} إلى ${plain(target ?? 'لا أحد')}${args.scheduled_for ? `\nالزيارة: ${date(args.scheduled_for, order?.timezone ?? timezone)} ${new Intl.DateTimeFormat('en-GB', { timeZone: order?.timezone ?? timezone ?? 'Asia/Dubai', hour: '2-digit', minute: '2-digit' }).format(new Date(args.scheduled_for))}` : ''}`;
  if (tool === 'set_job_payment') return `تسجيل ${name} على أنها ${PAYMENT[args.payment_status] ?? ''}${target ? `\n${plain(target)}` : ''}`;
  if (tool === 'set_job_trade') return `تحديد نوع العمل لـ ${name}: ${args.trade ? TRADE[args.trade] ?? args.trade : 'أي'}`;
  if (tool === 'set_worker_skills') return `تحديد ما يقوم به ${plain(target ?? 'هذا الشخص')}:\nالتخصص: ${list((args.trades ?? []).map((t: string) => TRADE[t] ?? t)) || 'لا شيء'}\nالمنطقة: ${list((args.areas ?? []).map((a: string) => plain(a))) || 'لا شيء'}`;
  if (tool === 'set_approval_mode') return args.approval_mode === 'every' ? 'السؤال قبل كل تغيير، حتى الملاحظات' : 'السؤال قبل التغييرات المهمة فقط. تُحفظ ملاحظات الفريق البسيطة فورًا';
  if (tool === 'set_member_roles') return `منح ${plain(target ?? 'هذا الشخص')} هذه الأدوار: ${list((args.roles ?? []).map((r: string) => ROLE[r] ?? r))}`;
  if (tool === 'rename_role') return args.name ? `تسمية دور ${ROLE[args.role] ?? args.role} باسم ${plain(args.name)}` : `إعادة الاسم الأصلي لدور ${ROLE[args.role] ?? args.role}`;
  if (tool === 'add_worker') return `إضافة ${plain(args.name)} إلى الفريق ${args.role === 'staff' ? 'مشرفًا' : 'فنيًا'}${args.phone ? `\nالهاتف: ${plain(args.phone)}` : ''}`;
  if (tool === 'set_priority') return `تغيير أولوية ${name}: من ${PRIORITY[order!.priority] ?? order!.priority} إلى ${PRIORITY[args.priority] ?? args.priority}`;
  if (tool === 'update_work_order_dates') return `تغيير تواريخ ${name}:\n${(['due_on', 'scheduled_for'] as const).filter(key => key in args).map(key => `${key === 'due_on' ? 'تاريخ الاستحقاق' : 'الزيارة'}: من ${order?.[key] ? date(order[key]!, order.timezone) : 'لا شيء'} إلى ${args[key] ? date(args[key], order?.timezone) : 'لا شيء'}`).join('\n')}`;
  if (tool === 'create_request') return `إنشاء طلب «${plain(args.title)}» في ${plain(target ?? 'الموقع المحدد')}\nالأولوية: ${PRIORITY[args.priority ?? 'normal'] ?? args.priority}${args.same_technician ? '\nطلب الفني نفسه الذي جاء في المرة السابقة.' : ''}${args.preferred_window ? `\nأفضل وقت للزيارة: ${plain(args.preferred_window)}` : ''}${args.description ? `\n\n${plain(args.description)}` : ''}${args.due_on ? `\nالاستحقاق: ${date(args.due_on, timezone)}` : ''}${args.scheduled_for ? `\nالزيارة: ${date(args.scheduled_for, timezone)}` : ''}`;
  if (tool === 'approve_queue_row') return `الموافقة على ${name}${args.edits ? ` مع هذه التصحيحات:\n${Object.entries(args.edits).map(([k, v]) => `${FIELD[k] ?? k}: ${plain(v)}`).join('\n')}` : ''}`;
  return `رفض ${name}:\n\n${plain(args.reason)}`;
}

/** The bullet notes under a payment card, in Arabic. */
export function paymentNotesAr(status: string, contract: { used: number; allowed: number | null; ended: boolean; ends_on?: string } | null) {
  const note = !contract ? '' : contract.ended ? `انتهى العقد في ${contract.ends_on}. تحقق قبل التأكيد.`
    : contract.allowed === null ? `ستكون هذه زيارة العقد رقم ${contract.used + 1}.`
    : contract.used + 1 > contract.allowed ? `يسمح العقد بعدد ${contract.allowed} زيارات، وستكون هذه الزيارة رقم ${contract.used + 1}. تحقق قبل التأكيد.`
    : `ستكون هذه زيارة العقد رقم ${contract.used + 1} من ${contract.allowed}.`;
  return status === 'contract' ? ['تخرج من قائمة الفوترة، فلا تصدر فاتورة.', 'تظهر في السجل على أنها مشمولة بالعقد.', note].filter(Boolean)
    : status === 'paid' ? ['تخرج من قائمة الفوترة.', 'تظهر في السجل على أنها مدفوعة.'] : ['تعود إلى قائمة الفوترة.'];
}

/** The Why line in Arabic: only the person's own words, as they wrote them. */
export function whyNoteAr(ask: string, _effects?: string[]) {
  const said = ask.replace(/\s+/g, ' ').trim().replace(/[.!?؟]+$/, '');
  return said.length > 140 ? `${said.slice(0, 137).trim()}...` : said;
}

/** The Agent's reply after Yes, in Arabic. Same branches as actionResult in assistant-replies.ts, built from fixed words. */
export function actionResultAr(tool: string, args: Args, order?: Order | null, target?: string, shownTitle: (title: string) => string = t => t) {
  if (tool === 'cancel_visit') return 'أُلغيت مهمتك. أُبلغ الفني والمشرفون.';
  if (tool === 'reschedule_visit') return 'نُقل موعد زيارتك. أُبلغ الفني والمشرفون.';
  if (tool === 'suggest_contact_name') return `حُفظت جهة الاتصال هذه باسم ${plain(args.nickname)} لك وحدك.`;
  if (tool === 'fill_onboarding') return 'حُفظت إجابات الإعداد. راجعها في شاشة الإعداد.';
  if (tool === 'send_team_message') return 'أُرسلت رسالتك في مساحة الفريق.';
  if (tool === 'send_message') return 'أُرسلت رسالتك. يصل إلى القارئ إشعار.';
  if (tool === 'suggest_job') return 'أُرسلت المهمة التي اقترحتها للمراجعة.';
  if (tool === 'approve_suggestion') return 'قُبل الاقتراح وأُنشئت مهمته. تصل إلى المرسل رسالة.';
  if (tool === 'withdraw_request') return 'سُحب طلبك.';
  if (tool === 'decline_suggestion') return `لم يُقبل الطلب. يصل إلى المرسل هذا السبب: ${plain(args.reason)}`;
  if (tool === 'create_request' && order && !order.order_number) return 'وصل الطلب. ستراجعه شركة الصيانة.';
  if (tool === 'set_worker_skills') return `حُفظ ما يقوم به ${plain(target ?? 'هذا الشخص')}.`;
  if (tool === 'set_approval_mode') return args.approval_mode === 'every' ? 'سأسأل قبل كل تغيير من الآن.' : 'سأسأل قبل التغييرات المهمة وأحفظ الملاحظات البسيطة فورًا.';
  if (tool === 'set_member_roles') return `حُفظت أدوار ${plain(target ?? 'هذا الشخص')}.`;
  if (tool === 'rename_role') return args.name ? `أصبح اسم دور ${ROLE[args.role] ?? args.role} الآن ${plain(args.name)}.` : `عاد دور ${ROLE[args.role] ?? args.role} إلى اسمه الأصلي.`;
  if (tool === 'add_worker') return `أُضيف ${plain(args.name)}. افتح صفحة الفريق واضغط تسجيل دخول جديد لإنشاء رمز.`;
  if (tool === 'request_time_off') return `أُرسل طلب إجازتك: ${offSpanAr(args.kind ?? 'off', args.starts_on, args.ends_on)}. سأخبرك عندما يرد مشرفك.`;
  if (tool === 'decide_time_off') return args.decision === 'approved' ? 'تمت الموافقة. تظهر في الجدول الآن.' : 'رُفض الطلب. تصله رسالة.';
  if (tool === 'remember_word') return 'حُفظت الكلمة. تجدها في صفحة الذاكرة.';
  if (tool === 'forget_word') return 'حُذفت الكلمة.';
  if (tool === 'correct_company_memory') return 'التصحيح ينتظر الموافقة. لم يعد الدرس القديم مستخدمًا.';
  if (tool === 'delete_company_memory') return 'حُذف الدرس. لن تستخدمه خطة المساعد التالية.';
  if (tool === 'remember_about_me') return 'حُفظت. تجدها في صفحة الذاكرة.';
  if (tool === 'forget_about_me') return 'نُسيت. لن أستخدمها مرة أخرى.';
  if (tool === 'set_call_me') return 'سأناديك بهذا الاسم من الآن.';
  if (tool === 'ask_supervisor') return 'أُرسل السؤال إلى مشرفك. لا يتغير شيء حتى يرد. سأخبرك عندما يرد.';
  if (!order) return tool === 'reject_queue_row' ? `رُفض ${plain(target ?? 'الصف المحدد')}: ${plain(args.reason)}` : `حُدّث ${plain(target ?? 'الصف المحدد')}.`;
  const link = `[مهمة #${order.order_number} ${plain(shownTitle(String(order.title ?? ''))).replace(/[[\]\r\n]/g, ' ')}](/work-orders/${order.id})`;
  if (tool === 'update_work_order_status') return `نُقلت ${link} إلى ${STATUS[args.status] ?? args.status}.`;
  if (tool === 'assign_work_order') return `أُسندت ${link} إلى ${plain(target && target !== 'nobody' ? target : 'لا أحد')}.`;
  if (tool === 'set_job_payment') return `سُجلت ${link} على أنها ${PAYMENT[args.payment_status] ?? ''}.`;
  if (tool === 'set_job_trade') return `حُدد نوع العمل لـ ${link}: ${args.trade ? TRADE[args.trade] ?? args.trade : 'أي'}.`;
  if (tool === 'set_priority') return `تغيرت أولوية ${link} إلى ${PRIORITY[args.priority] ?? args.priority}.`;
  if (tool === 'report_price_change') return `تغيّر السعر. يتوقف العمل حتى يوافق العميل على السعر. ${link}`;
  if (tool === 'report_client_refused') return `رفض العميل. أُغلقت الزيارة. ${link}`;
  if (tool === 'send_quote') return `أُرسل سعر ${link}. سأخبرك عندما يرد العميل.`;
  if (tool === 'answer_quote') return args.decision === 'approved' ? `تمت الموافقة على سعر ${link}. يمكن للفريق المتابعة.` : `رُفض سعر ${link}. سيتواصل معك الفريق.`;
  if (tool === 'confirm_visit') return `تأكد موعد الزيارة لـ ${link}.`;
  if (tool === 'tick_job_step' || tool === 'add_job_material') return `حُفظت قائمة الخطوات والمواد. ${link}`;
  if (tool === 'save_job_report') return args.outcome === 'needs_part' ? `حُفظ التقرير في ${link}. تنتظر المهمة القطعة الآن.` : args.outcome === 'cant_fix' ? `حُفظ التقرير في ${link}. سيطّلع عليه مشرفك.` : `حُفظ التقرير في ${link}. انتهت المهمة، أحسنت.`;
  if (tool === 'add_comment') return `أُضيفت ${args.visibility === 'internal' ? 'ملاحظة داخلية' : 'تعليق يراه العميل'} إلى ${link}.\n\n${plain(args.body)}`;
  if (tool === 'update_work_order_dates') return `حُدّثت تواريخ ${link}.`;
  return `أُنشئت ${link}.`;
}

/** Arabic reply after Yes for client, site and equipment writes. */
export function recordResultAr(tool: string, args: Args, target?: { label: string }) {
  const name = plain(target?.label ?? 'السجل المحدد');
  if (tool === 'add_asset') return `أُضيف ${plain(args.name)} في ${name}.`;
  if (tool === 'create_client') return `أُضيف العميل ${plain(args.name)}.`;
  if (tool === 'create_site') return `أُضيف الموقع ${plain(args.name)} إلى ${name}.`;
  return `حُدّث ${tool === 'update_site' ? 'الموقع' : 'العميل'} ${name}.`;
}

/** "Done, Imran." in Arabic, before the result. */
export const doneAr = (first: string, text: string) => `تم${first ? ` يا ${plain(first)}` : ''}. ${text}`;
export const savedNoteAr = (name: string, order: { id: string; order_number: number; title: string }, shownTitle: (title: string) => string = t => t) =>
  doneAr(name, `حفظت ملاحظتك في مهمة #${order.order_number} ${plain(shownTitle(order.title))}. [افتح المهمة](${jobHref(order.id)})`);

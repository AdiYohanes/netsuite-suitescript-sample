/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 *
 * SuiteScript 2.1 conversion of samples/ss1.0/sc_ar_aging_digest_v1.js.
 *
 * Behaviour is preserved where the 1.0 API has a direct equivalent. Three
 * decisions are deliberately different from a mechanical conversion, and each
 * one is explained in docs/case-study-ss1-to-2.1.md:
 *
 *   1. search results are consumed with run().each() and an explicit column
 *      list, instead of the 1.0 array return;
 *   2. sublist lines are read 0-based, not 1-based;
 *   3. running out of governance returns early and logs, instead of yielding
 *      and resuming, because nlapiYieldScript has no 2.1 equivalent.
 */
define([
    'N/search',
    'N/record',
    'N/email',
    'N/runtime',
    'N/log',
    'N/error'
], (search, record, email, runtime, log, error) => {

    const PARAM_DAYS = 'custscript_ar_aging_days';
    const PARAM_SENDER = 'custscript_ar_sender';
    const NOTICE_FIELD = 'custentity_ar_last_notice';
    const MAX_RESULTS = 400;
    const MIN_GOVERNANCE = 200;

    const toIsoDate = (date) => {
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${date.getFullYear()}-${month}-${day}`;
    };

    /** Group search hits per customer, preserving the 1.0 totals. */
    const collectOverdueInvoices = (results, cutoff) => {
        const buckets = {};
        let count = 0;

        (results || []).forEach((result) => {
            const entityId = result.getValue({ name: 'entity' });
            if (!entityId) {
                return;
            }
            if (!buckets[entityId]) {
                buckets[entityId] = { total: 0, invoices: [] };
            }
            buckets[entityId].total += Number(result.getValue({ name: 'amountremaining' }) || 0);
            buckets[entityId].invoices.push({
                id: result.id,
                dueDate: result.getValue({ name: 'duedate' })
            });
            count += 1;
        });

        return { buckets, count, cutoff };
    };

    /** 0-based sublist read. This is the index shift 1.0 conversions get wrong. */
    const buildInvoiceLines = (invoiceId) => {
        const invoice = record.load({
            type: record.Type.INVOICE,
            id: invoiceId,
            isDynamic: false
        });
        const lineCount = invoice.getLineCount({ sublistId: 'item' });
        const lines = [];

        for (let i = 0; i < lineCount; i += 1) {
            const itemName = invoice.getSublistValue({ sublistId: 'item', fieldId: 'item', line: i });
            if (!itemName) {
                continue;
            }
            lines.push({
                item: itemName,
                amount: invoice.getSublistValue({ sublistId: 'item', fieldId: 'amount', line: i })
            });
        }

        return lines;
    };

    const buildBody = (days, invoiceLines, total) => {
        const rows = invoiceLines
            .map((line) => `<li>${line.item}: ${line.amount}</li>`)
            .join('');
        return `<h3>Invoices overdue more than ${days} days</h3><ul>${rows}</ul>` +
            `<p>Total outstanding: ${total.toFixed(2)}</p>`;
    };

    const execute = () => {
        const script = runtime.getCurrentScript();
        const days = parseInt(script.getParameter({ name: PARAM_DAYS }) || '30', 10);
        const sender = script.getParameter({ name: PARAM_SENDER });
        const today = new Date();
        const cutoff = new Date(today.getTime() - (days * 24 * 60 * 60 * 1000));

        const hits = [];
        search.create({
            type: search.Type.INVOICE,
            filters: [
                ['status', 'anyof', ['CustInvc:A']],
                'AND',
                ['mainline', 'is', 'T'],
                'AND',
                ['duedate', 'onorbefore', cutoff]
            ],
            columns: ['entity', 'duedate', 'amountremaining']
        }).run().each((result) => {
            hits.push(result);
            return hits.length < MAX_RESULTS + 1;
        });

        if (hits.length === 0) {
            log.audit({ title: 'AR aging digest', details: `No invoices overdue by ${days} days.` });
            return;
        }

        if (hits.length > MAX_RESULTS) {
            throw error.create({
                name: 'TOO_MANY_INVOICES',
                message: `Overdue invoice count exceeds ${MAX_RESULTS}. Narrow the date range.`,
                notifyOff: true
            });
        }

        const { buckets } = collectOverdueInvoices(hits, cutoff);

        Object.keys(buckets).forEach((entityId) => {
            if (script.getRemainingUsage() < MIN_GOVERNANCE) {
                // 1.0 called nlapiYieldScript here and resumed. 2.1 has no such
                // call, so the run stops deliberately. See case study, finding 5.
                log.error({
                    title: 'AR aging digest',
                    details: `Out of governance at customer ${entityId}. Re-run, or move to Map/Reduce.`
                });
                return;
            }

            const bucket = buckets[entityId];
            const lookup = search.lookupFields({
                type: search.Type.CUSTOMER,
                id: entityId,
                columns: ['email']
            });
            const recipients = lookup && lookup.email ? lookup.email : [];
            if (!recipients || recipients.length === 0) {
                log.debug({ title: 'AR aging digest', details: `Customer ${entityId} has no e-mail, skipped.` });
                return;
            }

            const invoiceLines = bucket.invoices.reduce(
                (all, inv) => all.concat(buildInvoiceLines(inv.id)),
                []
            );
            if (invoiceLines.length === 0) {
                log.debug({ title: 'AR aging digest', details: `Customer ${entityId} has no billable lines.` });
                return;
            }

            email.send({
                author: runtime.getCurrentUser().id,
                recipients,
                subject: `Overdue invoices: ${bucket.total.toFixed(2)}`,
                body: buildBody(days, invoiceLines, bucket.total)
            });

            record.submitFields({
                type: record.Type.CUSTOMER,
                id: entityId,
                values: { [NOTICE_FIELD]: toIsoDate(today) },
                options: { enableSourcing: true, ignoreMandatoryFields: true }
            });

            log.audit({
                title: 'AR aging digest',
                details: `Notified customer ${entityId} (${invoiceLines.length} lines).`
            });
        });
    };

    return { execute };
});

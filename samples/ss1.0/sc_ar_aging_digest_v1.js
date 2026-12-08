/**
 * @NScriptType ScheduledScript
 *
 * Sample legacy SuiteScript 1.0 scheduled script, modelled on the 1.0 API
 * patterns still found in live NetSuite accounts (global nlapi* functions,
 * 1-based sublist indexes, nlapiYieldScript for governance).
 *
 * It is a representative sample written for this repository. It is not
 * copied from a customer account and contains no client data.
 *
 * Purpose: e-mail each customer a digest of invoices overdue by N days, and
 * stamp the customer record with the notice date.
 */

function execute(type, name, record) {
    var ctx = nlapiGetContext();
    var days = parseInt(ctx.getSetting('SCRIPT', 'custscript_ar_aging_days') || '30', 10);
    var sender = ctx.getSetting('SCRIPT', 'custscript_ar_sender');
    var today = new Date();
    var cutoff = nlapiAddDays(today, -days);

    var filters = [
        new nlobjSearchFilter('status', null, 'anyof', ['CustInvc:A']),
        new nlobjSearchFilter('mainline', null, 'is', 'T'),
        new nlobjSearchFilter('duedate', null, 'onorbefore', cutoff)
    ];
    var columns = [
        new nlobjSearchColumn('entity'),
        new nlobjSearchColumn('duedate'),
        new nlobjSearchColumn('amountremaining')
    ];

    var results = nlapiSearchRecord('invoice', null, filters, columns);

    if (results == null) {
        nlapiLogExecution('AUDIT', 'AR aging digest', 'No invoices overdue by ' + days + ' days.');
        return;
    }

    if (results.length > 400) {
        throw nlapiCreateError(
            'TOO_MANY_INVOICES',
            'Overdue invoice count is ' + results.length + ', limit is 400. Narrow the date range.',
            true
        );
    }

    var buckets = {};
    for (var i = 0; i < results.length; i++) {
        var entityId = results[i].getValue('entity');
        if (!entityId) {
            continue;
        }
        if (!buckets[entityId]) {
            buckets[entityId] = { total: 0, invoices: [] };
        }
        buckets[entityId].total += parseFloat(results[i].getValue('amountremaining'));
        buckets[entityId].invoices.push({
            id: results[i].getId(),
            dueDate: results[i].getValue('duedate')
        });
    }

    for (var entityId in buckets) {
        if (ctx.getRemainingUsage() < 200) {
            nlapiLogExecution('ERROR', 'AR aging digest', 'Out of governance at customer ' + entityId + '.');
            nlapiYieldScript();
        }

        var bucket = buckets[entityId];
        var email = nlapiLookupField('customer', entityId, 'email');
        if (!email) {
            nlapiLogExecution('DEBUG', 'AR aging digest', 'Customer ' + entityId + ' has no e-mail, skipped.');
            continue;
        }

        var body = '<h3>Invoices overdue more than ' + days + ' days</h3><ul>';
        var lines = 0;

        for (var j = 0; j < bucket.invoices.length; j++) {
            var inv = nlapiLoadRecord('invoice', bucket.invoices[j].id);
            var lineCount = nlapiGetLineItemCount('item');

            for (var k = 1; k <= lineCount; k++) {
                var itemName = nlapiGetLineItemValue('item', 'item', k);
                var amount = nlapiGetLineItemValue('item', 'amount', k);
                if (!itemName) {
                    continue;
                }
                body += '<li>' + itemName + ': ' + amount + '</li>';
                lines++;
            }
        }

        body += '</ul><p>Total outstanding: ' + bucket.total.toFixed(2) + '</p>';

        if (lines === 0) {
            nlapiLogExecution('DEBUG', 'AR aging digest', 'Customer ' + entityId + ' has no billable lines.');
            continue;
        }

        nlapiSendEmail(sender, email, 'Overdue invoices: ' + bucket.total.toFixed(2), body);

        var customer = nlapiLoadRecord('customer', entityId);
        customer.setFieldValue('custentity_ar_last_notice', nlapiDateToString(today));
        nlapiSubmitRecord(customer, true);

        nlapiLogExecution('AUDIT', 'AR aging digest', 'Notified customer ' + entityId + ' (' + lines + ' lines).');
    }
}

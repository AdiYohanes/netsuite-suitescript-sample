/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 */
define(["N/error", "N/log", "N/record"], (error, log, record) => {
  const SCRIPT_NAME = "ue_customerCreditGuard";

  /**
   * Sample custom fields. Replace with the field IDs in the target account.
   * Kept as custom fields so this demo does not depend on account-specific setup.
   */
  const FIELD = {
    HOLD: "custentity_cr_hold",
    LIMIT: "custentity_cr_credit_limit",
    BALANCE: "custentity_cr_balance"
  };

  const getNumber = (rec, fieldId) => {
    const raw = rec.getValue({ fieldId });
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
  };

  const getAvailableCredit = (customer) => {
    const limit = getNumber(customer, FIELD.LIMIT);
    const balance = getNumber(customer, FIELD.BALANCE);
    return limit - balance;
  };

  /**
   * Blocks a sales order when the customer is on credit hold, or when the order
   * total is higher than the customer's available credit.
   *
   * @param {Object} context
   * @param {string} context.type
   * @param {Record} context.newRecord
   * @param {Object} context.UserEventType
   */
  const beforeSubmit = (context) => {
    const isWritable =
      context.type === context.UserEventType.CREATE ||
      context.type === context.UserEventType.EDIT;

    if (!isWritable) {
      return;
    }

    const salesOrder = context.newRecord;
    const customerId = salesOrder.getValue({ fieldId: "entity" });

    if (!customerId) {
      return;
    }

    const customer = record.load({
      type: record.Type.CUSTOMER,
      id: customerId,
      isDynamic: false
    });

    if (customer.getValue({ fieldId: FIELD.HOLD })) {
      throw error.create({
        name: "CREDIT_HOLD",
        message: "Customer is on credit hold. Release the hold before saving this order.",
        notifyOff: true
      });
    }

    const orderTotal = getNumber(salesOrder, "total");
    const availableCredit = getAvailableCredit(customer);

    if (orderTotal > availableCredit) {
      throw error.create({
        name: "CREDIT_LIMIT_EXCEEDED",
        message: `Order total ${orderTotal} exceeds available credit ${availableCredit}.`,
        notifyOff: true
      });
    }

    log.debug({
      title: SCRIPT_NAME,
      details: `Customer ${customerId} passed the credit guard. Available credit: ${availableCredit}`
    });
  };

  return { beforeSubmit };
});

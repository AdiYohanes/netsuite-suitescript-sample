import ue from "SuiteScripts/ue_customerCreditGuard";
import record from "N/record";

jest.mock("N/record", () => ({
  Type: { CUSTOMER: "customer" },
  load: jest.fn()
}));

jest.mock("N/error", () => ({
  create: jest.fn((options) => {
    const err = new Error(options.message);
    err.name = options.name;
    return err;
  })
}));

jest.mock("N/log", () => ({
  debug: jest.fn(),
  audit: jest.fn(),
  error: jest.fn()
}));

const CUSTOMER_ID = 101;

const makeContext = ({ type = "create", customerId = CUSTOMER_ID, total = 1000 } = {}) => ({
  type,
  UserEventType: { CREATE: "create", EDIT: "edit", DELETE: "delete" },
  newRecord: {
    getValue: jest.fn(({ fieldId }) => {
      if (fieldId === "entity") return customerId;
      if (fieldId === "total") return total;
      return null;
    })
  }
});

const makeCustomer = ({ hold = false, limit = 5000, balance = 1000 } = {}) => ({
  getValue: jest.fn(({ fieldId }) => {
    if (fieldId === "custentity_cr_hold") return hold;
    if (fieldId === "custentity_cr_credit_limit") return limit;
    if (fieldId === "custentity_cr_balance") return balance;
    return null;
  })
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("ue_customerCreditGuard.beforeSubmit", () => {
  it("blocks a customer on credit hold", () => {
    record.load.mockReturnValue(makeCustomer({ hold: true }));

    expect(() => ue.beforeSubmit(makeContext())).toThrow(/credit hold/i);
  });

  it("blocks an order above available credit", () => {
    record.load.mockReturnValue(makeCustomer({ limit: 5000, balance: 1000 }));

    expect(() =>
      ue.beforeSubmit(makeContext({ total: 4500 }))
    ).toThrow(/exceeds available credit/i);
  });

  it("allows an order within available credit", () => {
    const customer = makeCustomer({ limit: 5000, balance: 1000 });
    record.load.mockReturnValue(customer);

    expect(() => ue.beforeSubmit(makeContext({ total: 1200 }))).not.toThrow();
    expect(record.load).toHaveBeenCalledWith({
      type: "customer",
      id: CUSTOMER_ID,
      isDynamic: false
    });
  });

  it("skips non-writable events without loading the customer", () => {
    expect(() => ue.beforeSubmit(makeContext({ type: "delete" }))).not.toThrow();
    expect(record.load).not.toHaveBeenCalled();
  });

  it("treats a missing order total as zero", () => {
    record.load.mockReturnValue(makeCustomer({ limit: 1000, balance: 1000 }));

    expect(() =>
      ue.beforeSubmit(makeContext({ total: null }))
    ).not.toThrow();
  });
});

import digest from "SuiteScripts/sc_ar_aging_digest";
import search from "N/search";
import record from "N/record";
import email from "N/email";
import log from "N/log";

jest.mock("N/search", () => ({
  Type: { INVOICE: "invoice", CUSTOMER: "customer" },
  create: jest.fn(),
  lookupFields: jest.fn()
}));

jest.mock("N/record", () => ({
  Type: { INVOICE: "invoice", CUSTOMER: "customer" },
  load: jest.fn(),
  submitFields: jest.fn()
}));

jest.mock("N/email", () => ({ send: jest.fn() }));

jest.mock("N/log", () => ({
  debug: jest.fn(),
  audit: jest.fn(),
  error: jest.fn()
}));

jest.mock("N/error", () => ({
  create: jest.fn((options) => {
    const err = new Error(options.message);
    err.name = options.name;
    throw err;
  })
}));

const mockScriptStub = {
  getParameter: jest.fn(({ name }) => {
    if (name === "custscript_ar_aging_days") return "7";
    if (name === "custscript_ar_sender") return "ar@example.com";
    return null;
  }),
  getRemainingUsage: jest.fn(() => 1000)
};

jest.mock("N/runtime", () => ({
  getCurrentScript: () => mockScriptStub,
  getCurrentUser: () => ({ id: 42 })
}));

const makeResult = (id, entity, amount = 100) => ({
  id,
  getValue: jest.fn(({ name }) => {
    if (name === "entity") return entity;
    if (name === "amountremaining") return amount;
    if (name === "duedate") return "2026-01-15";
    return null;
  })
});

const makeInvoice = (lines) => ({
  getLineCount: jest.fn(() => lines.length),
  getSublistValue: jest.fn(({ fieldId, line }) =>
    fieldId === "item" ? lines[line].item : lines[line].amount
  )
});

const stubSearch = (results) => {
  search.create.mockReturnValue({
    run: () => ({
      each: (cb) => {
        for (const result of results) {
          if (cb(result) === false) return;
        }
      }
    })
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockScriptStub.getRemainingUsage.mockReturnValue(1000);
  stubSearch([]);
});

test("logs and stops when nothing is overdue", () => {
  digest.execute();

  expect(email.send).not.toHaveBeenCalled();
  expect(log.audit).toHaveBeenCalledWith(
    expect.objectContaining({ details: expect.stringContaining("No invoices overdue by 7 days") })
  );
});

test("groups invoices per customer and reads sublist lines from index 0", () => {
  stubSearch([makeResult("1001", "501", 250), makeResult("1002", "501", 150)]);
  search.lookupFields.mockReturnValue({ email: ["ap@customer.example"] });
  record.load.mockImplementation(() =>
    makeInvoice([{ item: "Widget", amount: 250 }, { item: "Support", amount: 150 }])
  );
  record.submitFields.mockReturnValue("501");

  digest.execute();

  expect(record.load).toHaveBeenCalledWith({ type: "invoice", id: "1001", isDynamic: false });
  const lineIndexes = [
    ...new Set(record.load.mock.results[0].value.getSublistValue.mock.calls.map((c) => c[0].line))
  ];
  expect(lineIndexes).toEqual([0, 1]);

  expect(email.send).toHaveBeenCalledTimes(1);
  const sent = email.send.mock.calls[0][0];
  expect(sent.recipients).toEqual(["ap@customer.example"]);
  expect(sent.subject).toBe("Overdue invoices: 400.00");
  expect(sent.body).toContain("Widget: 250");
  expect(sent.body).toContain("Support: 150");
});

test("skips customers without an e-mail address", () => {
  stubSearch([makeResult("1001", "501")]);
  search.lookupFields.mockReturnValue({ email: [] });

  digest.execute();

  expect(email.send).not.toHaveBeenCalled();
  expect(log.debug).toHaveBeenCalledWith(
    expect.objectContaining({ details: expect.stringContaining("no e-mail") })
  );
});

test("stamps the notice date on the customer record", () => {
  stubSearch([makeResult("1001", "501")]);
  search.lookupFields.mockReturnValue({ email: ["ap@customer.example"] });
  record.load.mockReturnValue(makeInvoice([{ item: "Widget", amount: 100 }]));

  digest.execute();

  expect(record.submitFields).toHaveBeenCalledWith(
    expect.objectContaining({
      type: "customer",
      id: "501",
      values: { custentity_ar_last_notice: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }
    })
  );
});

test("stops before sending when governance runs low", () => {
  stubSearch([makeResult("1001", "501")]);
  mockScriptStub.getRemainingUsage.mockReturnValue(50);

  digest.execute();

  expect(email.send).not.toHaveBeenCalled();
  expect(log.error).toHaveBeenCalledWith(
    expect.objectContaining({ details: expect.stringContaining("Out of governance") })
  );
});

test("refuses to run on more than 400 overdue invoices", () => {
  const many = Array.from({ length: 401 }, (_, i) => makeResult(String(2000 + i), "501"));
  stubSearch(many);

  expect(() => digest.execute()).toThrow(/exceeds 400/);
  expect(email.send).not.toHaveBeenCalled();
});

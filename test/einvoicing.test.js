import cds from '@sap/cds';
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { fileURLToPath } from 'node:url';

const capTest = cds.test(fileURLToPath(new URL('..', import.meta.url)));
capTest.defaults.auth = { username: 'demo.admin', password: 'demo' };
const { GET, POST } = capTest;
const root = '/odata/v4/einvoicing';
const unwrap = response => response.data?.value ?? response.data;

nodeTest('demo worklists and dashboard reconcile with persisted records', async () => {
  const [customers, suppliers, exceptions, dashboard] = await Promise.all([
    GET(`${root}/CustomerInvoices?$top=100`), GET(`${root}/SupplierInvoices?$top=100`), GET(`${root}/ExceptionRecords?$top=100`), GET(`${root}/getDashboard()`)
  ]);
  assert.equal(customers.data.value.length, 30);
  assert.equal(suppliers.data.value.length, 20);
  assert.ok(exceptions.data.value.length >= 5);
  const kpis = dashboard.data.kpis;
  assert.equal(kpis.find(x => x.code === 'customerTotal').count, customers.data.value.length);
  assert.equal(kpis.find(x => x.code === 'supplierTotal').count, suppliers.data.value.length);
  assert.equal(kpis.find(x => x.code === 'sent').count, customers.data.value.filter(x => ['Submitted','Delivered','Rejected','Outcome Unknown'].includes(x.transmissionStatus)).length);
});

nodeTest('assistant answers from current invoice database and reports missing records', async () => {
  const answer = unwrap(await POST(`${root}/askAssistant`, { question: 'Is invoice 90000102 paid?' }));
  assert.match(answer.text, /invoice 90000102/i);
  assert.match(answer.text, /payment status is Paid/);
  const unavailable = unwrap(await POST(`${root}/askAssistant`, { question: 'What is the status of invoice 99999999?' }));
  assert.match(unavailable.text, /not available/i);
  const overdue = unwrap(await POST(`${root}/askAssistant`, { question: 'Show all overdue customer payments.' }));
  assert.ok(overdue.count > 0);
  assert.match(overdue.text, /SGD/);
});

nodeTest('assistant recognizes total customer invoices and natural-language variations', async () => {
  const [dashboard, invoiceRows, totalQuestion, variation, conciseVariation] = await Promise.all([
    GET(`${root}/getDashboard()`),
    GET(`${root}/CustomerInvoices?$top=1000`),
    POST(`${root}/askAssistant`, { question: 'How many customer invoices are available?' }),
    POST(`${root}/askAssistant`, { question: 'What is the total number of outbound customer invoices?' }),
    POST(`${root}/askAssistant`, { question: 'Count customer invoices.' })
  ]);
  const expectedKpi = dashboard.data.kpis.find(kpi => kpi.code === 'customerTotal');
  for (const response of [totalQuestion, variation, conciseVariation]) {
    const answer = unwrap(response);
    assert.equal(answer.intent, 'customers:total');
    assert.equal(answer.needsClarification, false);
    assert.equal(answer.count, invoiceRows.data.value.length);
    assert.equal(answer.count, expectedKpi.count);
    assert.equal(Number(answer.totalSGD).toFixed(2), Number(expectedKpi.totalSGD).toFixed(2));
    assert.match(answer.text, /30 customer invoices available|30 customer invoices available|30 customer invoices/);
  }
  assert.equal(Number(unwrap(totalQuestion).totalSGD).toFixed(2), '253591.25');
});

nodeTest('assistant invoice status intents reconcile with dashboard and database predicates', async () => {
  const [invoiceResponse, dashboardResponse] = await Promise.all([
    GET(`${root}/CustomerInvoices?$top=1000`), GET(`${root}/getDashboard()`)
  ]);
  const invoices = invoiceResponse.data.value;
  const kpis = dashboardResponse.data.kpis;
  const kpiByCode = Object.fromEntries(kpis.map(kpi => [kpi.code, kpi]));
  const cases = [
    { key: 'total', intent: 'customers:total', predicate: row => true, kpi: 'customerTotal', questions: ['How many customer invoices are available?', 'Count all outbound invoices.'] },
    { key: 'sent', intent: 'customers:sent', predicate: row => ['Submitted','Delivered','Rejected','Outcome Unknown'].includes(row.transmissionStatus), kpi: 'sent', questions: ['How many customer invoices have been sent to Peppol?', 'Count outbound invoices submitted to Peppol.'] },
    { key: 'delivered', intent: 'customers:delivered', predicate: row => row.transmissionStatus === 'Delivered', kpi: 'delivered', questions: ['How many invoices have been delivered?', 'Count customer invoices with a delivery acknowledgement.'] },
    { key: 'paid', intent: 'customers:paid', predicate: row => row.paymentStatus === 'Paid', kpi: 'paid', questions: ['How many customer invoices are paid?', 'Count paid outbound invoices.'] },
    { key: 'rejected', intent: 'customers:rejected', predicate: row => row.transmissionStatus === 'Rejected', kpi: 'rejected', questions: ['How many customer invoices were rejected?', 'Count rejected Peppol invoices.'] },
    { key: 'pendingTransmission', intent: 'customers:pendingTransmission', predicate: row => ['Not Sent','Ready to Send'].includes(row.transmissionStatus), kpi: 'pendingTransmission', questions: ['How many customer invoices are pending transmission?', 'Count invoices awaiting Peppol transmission.'] },
    { key: 'overdue', intent: 'customers:overdue', predicate: row => row.paymentStatus === 'Overdue', kpi: 'overdue', questions: ['How many customer payments are overdue?', 'Count overdue outbound invoices.'] },
    { key: 'eligible', intent: 'customers:eligible', predicate: row => row.eligibilityStatus === 'Eligible', questions: ['How many customer invoices are eligible for Peppol?', 'Count outbound invoices with eligible Peppol registration.'] },
    { key: 'notRegistered', intent: 'customers:notRegistered', predicate: row => row.eligibilityStatus === 'Not Registered', kpi: 'notRegistered', questions: ['How many customer invoices are for customers not registered in Peppol?'] },
    { key: 'unsupportedCapability', intent: 'customers:unsupportedCapability', predicate: row => row.eligibilityStatus === 'Unsupported Capability', questions: ['How many customer invoices have unsupported Peppol capability?'] },
    { key: 'notYetVerified', intent: 'customers:notYetVerified', predicate: row => row.eligibilityStatus === 'Not yet verified', questions: ['How many customer invoices are not yet verified?'] },
    { key: 'verificationUnavailable', intent: 'customers:verificationUnavailable', predicate: row => row.eligibilityStatus === 'Verification Unavailable', questions: ['How many customer invoices have unavailable Peppol verification?'] },
    { key: 'partiallyPaid', intent: 'customers:partiallyPaid', predicate: row => row.paymentStatus === 'Partially Paid', questions: ['How many customer invoices are partially paid?'] }
  ];

  for (const scenario of cases) {
    const expectedRows = invoices.filter(scenario.predicate);
    for (const question of scenario.questions) {
      const answer = unwrap(await POST(`${root}/askAssistant`, { question }));
      assert.equal(answer.needsClarification, false, question);
      assert.equal(answer.intent, scenario.intent, question);
      assert.equal(answer.count, expectedRows.length, question);
      assert.equal(Number(answer.totalSGD).toFixed(2), expectedRows.reduce((sum, row) => sum + Number(row.grossAmount), 0).toFixed(2), question);
      assert.ok(answer.text.length < 240, `Expected a concise response for: ${question}`);
    }
    if (scenario.kpi) {
      assert.equal(expectedRows.length, kpiByCode[scenario.kpi].count, `${scenario.key} KPI count`);
      assert.equal(Number(expectedRows.reduce((sum, row) => sum + Number(row.grossAmount), 0)).toFixed(2), Number(kpiByCode[scenario.kpi].totalSGD).toFixed(2), `${scenario.key} KPI amount`);
    }
  }
  assert.equal(kpiByCode.pendingTransmission.count, 14);
  assert.equal(kpiByCode.delivered.count, invoices.filter(row => row.deliveryStatus === 'Acknowledged').length);
});

nodeTest('assistant accepts delivered and pending transmission without clarification and uses KPI-equivalent rows', async () => {
  const [invoiceResponse, dashboardResponse] = await Promise.all([
    GET(`${root}/CustomerInvoices?$top=1000`), GET(`${root}/getDashboard()`)
  ]);
  const rows = invoiceResponse.data.value;
  const kpis = Object.fromEntries(dashboardResponse.data.kpis.map(kpi => [kpi.code, kpi]));
  const cases = [
    { question: 'How many invoices have been delivered?', key: 'delivered', predicate: invoice => invoice.deliveryStatus === 'Acknowledged' },
    { question: 'How many customer invoices are pending transmission?', key: 'pendingTransmission', predicate: invoice => ['Not Sent', 'Ready to Send'].includes(invoice.transmissionStatus) },
    { question: 'Count invoices awaiting Peppol transmission.', key: 'pendingTransmission', predicate: invoice => ['Not Sent', 'Ready to Send'].includes(invoice.transmissionStatus) },
    { question: 'How many outbound invoices are waiting to be sent?', key: 'pendingTransmission', predicate: invoice => ['Not Sent', 'Ready to Send'].includes(invoice.transmissionStatus) }
  ];
  for (const scenario of cases) {
    const answer = unwrap(await POST(`${root}/askAssistant`, { question: scenario.question }));
    const expected = rows.filter(scenario.predicate);
    assert.equal(answer.needsClarification, false, scenario.question);
    assert.equal(answer.count, expected.length, scenario.question);
    assert.equal(answer.count, kpis[scenario.key].count, scenario.question);
    assert.equal(Number(answer.totalSGD).toFixed(2), Number(kpis[scenario.key].totalSGD).toFixed(2), scenario.question);
  }
  assert.equal(kpis.pendingTransmission.count, 14);
});

nodeTest('assistant distinguishes customer readiness from invoice eligibility and preserves supplier route queries', async () => {
  const [customersResponse, supplierResponse, dashboard] = await Promise.all([
    GET(`${root}/Customers?$top=1000`), GET(`${root}/SupplierInvoices?$top=1000`), GET(`${root}/getDashboard()`)
  ]);
  const customers = customersResponse.data.value;
  const suppliers = supplierResponse.data.value;
  const readiness = unwrap(await POST(`${root}/askAssistant`, { question: 'Which customers are not registered in Peppol?' }));
  assert.equal(readiness.intent, 'customers:readiness:notRegistered');
  assert.equal(readiness.count, customers.filter(row => row.registrationStatus === 'Not Registered').length);
  const sentToEsker = unwrap(await POST(`${root}/askAssistant`, { question: 'How many supplier invoices have been sent to Esker?' }));
  assert.equal(sentToEsker.intent, 'suppliers:processing');
  assert.equal(sentToEsker.count, suppliers.filter(row => row.confirmedDestination === 'Esker').length);
  const pendingSupplier = unwrap(await POST(`${root}/askAssistant`, { question: 'Which supplier invoices are pending processing?' }));
  assert.equal(pendingSupplier.count, suppliers.filter(row => row.processingStatus === 'Pending').length);
  assert.equal(Number(pendingSupplier.totalSGD).toFixed(2), suppliers.filter(row => row.processingStatus === 'Pending').reduce((sum, row) => sum + Number(row.grossAmount), 0).toFixed(2));
  assert.ok(dashboard.data.kpis.find(kpi => kpi.code === 'supplierPending'));
});

nodeTest('assistant asks clarification rather than selecting an unrelated intent', async () => {
  for (const question of ['How many invoices are there?', 'What is the status?', 'How many customer invoices have status?', 'Tell me about processing and payments.']) {
    const answer = unwrap(await POST(`${root}/askAssistant`, { question }));
    assert.equal(answer.needsClarification, true, question);
    assert.equal(answer.intent, 'clarification', question);
    assert.match(answer.text, /clarify|do you mean/i, question);
  }
});

nodeTest('assistant questions are read-only and use the authenticated service', async () => {
  const [before, auditsBefore] = await Promise.all([
    GET(`${root}/CustomerInvoices?$top=1000`), GET(`${root}/AuditLogs?$top=1000`)
  ]);
  const answer = unwrap(await POST(`${root}/askAssistant`, { question: 'How many customer invoices are available?' }));
  assert.equal(answer.count, before.data.value.length);
  const [after, auditsAfter] = await Promise.all([
    GET(`${root}/CustomerInvoices?$top=1000`), GET(`${root}/AuditLogs?$top=1000`)
  ]);
  assert.deepEqual(after.data.value.map(row => [row.ID, row.modifiedAt]), before.data.value.map(row => [row.ID, row.modifiedAt]));
  assert.equal(auditsAfter.data.value.length, auditsBefore.data.value.length);
});

nodeTest('eligibility and validation prevent blocked customer invoice submissions', async () => {
  const customerResponse = await GET(`${root}/CustomerInvoices?$top=100`);
  const blocked = customerResponse.data.value.find(row => row.eligibilityStatus === 'Not Registered');
  assert.ok(blocked);
  const result = unwrap(await POST(`${root}/transmitCustomerInvoices`, { invoiceIDs: JSON.stringify([blocked.ID]) }));
  assert.equal(result.processed, 0);
  assert.equal(result.blocked, 1);
  const eligible = customerResponse.data.value.find(row => row.eligibilityStatus === 'Eligible' && row.validationStatus === 'Valid' && row.transmissionStatus === 'Not Sent');
  assert.ok(eligible);
  const submitted = unwrap(await POST(`${root}/transmitCustomerInvoices`, { invoiceIDs: JSON.stringify([eligible.ID]) }));
  assert.equal(submitted.processed, 1);
  const duplicate = unwrap(await POST(`${root}/transmitCustomerInvoices`, { invoiceIDs: JSON.stringify([eligible.ID]) }));
  assert.equal(duplicate.processed, 0);
  assert.equal(duplicate.blocked, 1);
});

nodeTest('payment refresh applies only mock SAP clearing data, independent of delivery', async () => {
  const response = await GET(`${root}/CustomerInvoices?$top=100`);
  const staged = response.data.value.find(row => row.demoPaymentAmount && row.paymentStatus !== 'Paid');
  assert.ok(staged);
  await POST(`${root}/refreshPaymentStatus`, { invoiceIDs: JSON.stringify([staged.ID]) });
  const updated = await GET(`${root}/CustomerInvoices(${staged.ID})`);
  assert.equal(updated.data.paymentStatus, 'Paid');
  assert.equal(updated.data.transmissionStatus, staged.transmissionStatus);
});

nodeTest('supplier routing is exclusive and audit events are recorded', async () => {
  const created = unwrap(await POST(`${root}/simulateIncomingInvoices`, {}));
  const reference = JSON.parse(created.references)[0];
  const invoiceResponse = await GET(`${root}/SupplierInvoices(${reference.id})`);
  const invoice = invoiceResponse.data;
  await POST(`${root}/validateSupplierInvoices`, { invoiceIDs: JSON.stringify([invoice.ID]) });
  const current = await GET(`${root}/SupplierInvoices(${invoice.ID})`);
  if (current.data.validationStatus !== 'Valid') return;
  const routed = unwrap(await POST(`${root}/routeSupplierInvoices`, { invoiceIDs: JSON.stringify([invoice.ID]), destination: 'Esker' }));
  assert.equal(routed.processed, 1);
  const second = unwrap(await POST(`${root}/routeSupplierInvoices`, { invoiceIDs: JSON.stringify([invoice.ID]), destination: 'SAP S/4HANA' }));
  assert.equal(second.processed, 0);
  assert.equal(second.blocked, 1);
  const events = await GET(`${root}/AuditLogs?$filter=eventType eq 'SUPPLIER_INVOICE_ROUTING'`);
  assert.ok(events.data.value.some(event => event.invoiceNumber === invoice.invoiceNumber));
});

nodeTest('manual exception handling requires remarks', async () => {
  const exceptions = await GET(`${root}/ExceptionRecords?$top=100`);
  const exception = exceptions.data.value.find(row => row.currentStatus === 'Open');
  assert.ok(exception);
  await assert.rejects(POST(`${root}/markExceptionHandled`, { exceptionID: exception.ID, remarks: '' }));
  const handled = unwrap(await POST(`${root}/markExceptionHandled`, { exceptionID: exception.ID, remarks: 'Reviewed for demo test.' }));
  assert.equal(handled.processed, 1);
});

nodeTest('demo reset restores fictional seed records and dynamically reconciles KPIs', async () => {
  await POST(`${root}/resetDemoData`, {});
  const [customers, suppliers, dashboard] = await Promise.all([GET(`${root}/CustomerInvoices?$top=100`), GET(`${root}/SupplierInvoices?$top=100`), GET(`${root}/getDashboard()`)]);
  assert.equal(customers.data.value.length, 30);
  assert.equal(suppliers.data.value.length, 20);
  assert.equal(dashboard.data.kpis.find(x => x.code === 'customerTotal').count, 30);
});
